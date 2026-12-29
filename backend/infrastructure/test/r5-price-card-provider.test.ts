import { createHash, randomUUID } from 'node:crypto';
import { cp, mkdtemp, readFile, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { JsonValue, ModelRequest, ModelTurn, ToolResult } from '@codryn/shared';
import { createR2Project } from '@codryn/test-support';
import { expect, it } from 'vitest';
import { createR3Provider } from '../src/model/r3-provider-factory.js';
import { isPriceCardDemo, priceCardDemoModel } from '../src/model/price-card-demo-scenario.js';
import { ModelTurnFreshness } from '../src/context/model-turn-freshness.js';
import { ContextPathPolicy } from '../src/filesystem/context-path-policy.js';
import { FileWorkspaceObserver } from '../src/filesystem/workspace-observer.js';
import { ProjectFilesystem } from '../src/filesystem/project-filesystem.js';

it('selects the frozen price-card demo without reading a provider secret', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'codryn-r5-provider-')));
  try {
    const fixture = resolve('tests/support/fixtures/r5-price-card');
    await cp(join(fixture, 'initial'), join(root, 'project'), { recursive: true });
    await cp(join(fixture, 'standalone', 'package-lock.json'), join(root, 'project', 'package-lock.json'));
    const secrets = { read: async () => { throw new Error('unexpected secret read'); }, state: async () => 'missing' as const,
      save: async () => undefined, remove: async () => undefined };
    const provider = await createR3Provider({ mode: 'demo', secrets, ids: { next: () => randomUUID() }, projectRoot: join(root, 'project') });
    try {
      const request: ModelRequest = { runId: randomUUID(), task: 'Přidej možnost zapnout slevu 10 %, zobraz výslednou cenu a doplň deterministické testy.',
        project: { id: randomUUID() }, context: [], tools: [], previousToolResults: [], history: [], stepProgress: { currentStep: 1, maxSteps: 16 } };
      const events = [];
      for await (const event of provider.model.stream(request, AbortSignal.timeout(10000))) events.push(event);
      expect(events).toMatchObject([{ type: 'tool_call', call: { toolId: 'file.read', arguments: { path: 'src/PriceCard.tsx' } } }, { type: 'completed' }]);
    } finally { provider.dispose(); }
    const project = join(root, 'project');
    await rename(join(project, 'src'), join(project, 'src-original'));
    let linked = false;
    try { await symlink(join(project, 'src-original'), join(project, 'src'), 'junction'); linked = true; }
    catch (error) {
      if (!['EPERM', 'EACCES', 'ENOTSUP'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
    }
    if (linked) {
      expect(await isPriceCardDemo(project)).toBe(false);
      await rm(join(project, 'src'), { recursive: true });
    }
    await rename(join(project, 'src-original'), join(project, 'src'));
    await writeFile(join(project, 'src', 'price.ts'), 'x'.repeat(128 * 1024 + 1));
    expect(await isPriceCardDemo(project)).toBe(false);
    await writeFile(join(root, 'project', 'src', 'price.ts'), 'export const unsupported = true;');
    await expect(createR3Provider({ mode: 'demo', secrets, ids: { next: () => randomUUID() }, projectRoot: join(root, 'project') }))
      .rejects.toThrow('R3_DEMO_UNSUPPORTED');
  } finally { await rm(root, { recursive: true, force: true }); }
});

it('retains the original sum demo', async () => {
  const fixture = await createR2Project('non-git');
  try {
    const secrets = { read: async () => { throw new Error('unexpected secret'); }, state: async () => 'missing' as const,
      save: async () => undefined, remove: async () => undefined };
    const provider = await createR3Provider({ mode: 'demo', secrets, ids: { next: () => randomUUID() }, projectRoot: fixture.root });
    try {
      const request: ModelRequest = { runId: randomUUID(), task: 'Oprav součet.', project: { id: randomUUID() },
        context: [], tools: [], previousToolResults: [], history: [] };
      const events = [];
      for await (const event of provider.model.stream(request, AbortSignal.timeout(10000))) events.push(event);
      expect(events).toMatchObject([{ type: 'tool_call', call: { toolId: 'text.search' } }, { type: 'completed' }]);
    } finally { provider.dispose(); }
  } finally { await fixture.close(); }
});

const priceHash = '3df5c00ad912589b1219af794aafab32c7d6af2c585a0e800a00f3cd280aca2a';
const cardHash = '8349acb9c4bb6d8a6939215549581961c975f08758432d000e9da172712a3637';
const definitionItem = { path: 'src/price.ts', name: 'calculatePrice', line: 1, column: 17, endLine: 1, endColumn: 31 };
const definition = {
  status: 'limited', mode: 'configured', reason: 'dependency_unavailable', revision: 1,
  targetHash: priceHash, policyRevision: 'a'.repeat(64), truncated: false,
  items: [definitionItem]
};
const timeoutQuery = { ...definition, mode: 'fallback', reason: 'worker_timeout', targetHash: null, policyRevision: null, items: [] };
const queryCases: Array<[string, JsonValue, 'tool_call' | 'failed']> = [
  ['configured limited definition', definition, 'tool_call'],
  ['complete definition', { ...definition, status: 'ok', reason: null }, 'tool_call'],
  ['worker failure', { ...definition, reason: 'worker_failed' }, 'failed'],
  ['worker timeout', timeoutQuery, 'tool_call'],
  ['timeout with invented items', { ...timeoutQuery, items: [definitionItem] }, 'failed'],
  ['timeout with invented hash', { ...timeoutQuery, targetHash: priceHash }, 'failed'],
  ['budget exceeded', { ...definition, reason: 'budget_exceeded' }, 'failed'],
  ['fallback', { ...definition, mode: 'fallback' }, 'failed'],
  ['empty items', { ...definition, items: [] }, 'failed'],
  ['wrong target hash', { ...definition, targetHash: 'b'.repeat(64) }, 'failed'],
  ['foreign path', { ...definition, items: [{ ...definitionItem, path: 'src/other.ts' }] }, 'failed'],
  ['wrong symbol', { ...definition, items: [{ ...definitionItem, name: 'other' }] }, 'failed'],
  ['truncated', { ...definition, truncated: true }, 'failed'],
  ['invalid schema', { ...definition, revision: -1 }, 'failed'],
  ['unknown reason', { ...definition, reason: 'PRIVATE_CANARY' }, 'failed']
];

it.each(queryCases)('handles %s before asking the question', async (_name, query, expected) => {
  const model = priceCardDemoModel('C:/fixture');
  const signal = AbortSignal.timeout(10000);
  const history: ModelTurn[] = [];
  const results: ToolResult[] = [];
  const request: ModelRequest = { runId: randomUUID(), task: 'Přidej možnost zapnout slevu 10 %, zobraz výslednou cenu a doplň deterministické testy.',
    project: { id: randomUUID() }, context: [], tools: [], history, previousToolResults: results };
  for (let step = 1; step <= 4; step++) {
    const events = [];
    for await (const event of model.stream({ ...request, stepProgress: { currentStep: step, maxSteps: 16 } }, signal)) events.push(event);
    const event = events[0];
    if (step === 4) {
      expect(events.at(-1)?.type).toBe(expected === 'failed' ? 'failed' : 'completed');
      if (expected === 'failed') {
        expect(event).toMatchObject({ type: 'text_delta' });
        expect(JSON.stringify(events)).not.toContain('PRIVATE_CANARY');
        if (_name === 'worker timeout') expect(event).toMatchObject({ text: expect.stringContaining('časový limit') });
      }
      if (expected === 'tool_call') expect(event).toMatchObject({ call: { toolId: _name === 'worker timeout' ? 'text.search' : 'ask_user' } });
      if (_name === 'configured limited definition') {
        expect(event).toMatchObject({ call: { arguments: { reason: expect.stringContaining('omezenými typy závislostí') } } });
        expect(event).toMatchObject({ call: { arguments: { reason: expect.stringContaining('kontrola typů následuje') } } });
      }
      return;
    }
    if (event?.type !== 'tool_call') throw new Error('Missing tool call');
    const output: JsonValue = step === 1 ? { path: 'src/PriceCard.tsx', contentHash: cardHash }
      : step === 2 ? { path: 'src/price.ts', contentHash: priceHash } : query;
    const result: ToolResult = { ok: true, callId: event.call.callId, output };
    history.push({ kind: 'assistant', text: '', calls: [event.call] }, { kind: 'tool', result });
    results.push(result);
  }
});

it.each([false, true])('continues through real history redaction (timeout fallback %s)', async (fallback) => {
  const temporary = await realpath(await mkdtemp(join(tmpdir(), 'codryn-r5-history-')));
  const root = join(temporary, 'project');
  const fixture = resolve('tests/support/fixtures/r5-price-card');
  await cp(join(fixture, 'initial'), root, { recursive: true });
  await cp(join(fixture, 'standalone', 'package-lock.json'), join(root, 'package-lock.json'));
  const policy = await ContextPathPolicy.fromProjectRoot(root);
  const observer = new FileWorkspaceObserver(root, { contextPolicy: policy });
  const signal = AbortSignal.timeout(30000);
  const observe = async () => ({ ...await observer.inspect(signal), revision: 1 });
  let freshness = new ModelTurnFreshness(root, policy, observe);
  const secrets = { read: async () => { throw new Error('unexpected secret'); }, state: async () => 'missing' as const,
    save: async () => undefined, remove: async () => undefined };
  const makeProvider = () => createR3Provider({ mode: 'demo', secrets, ids: { next: () => randomUUID() }, projectRoot: root });
  let provider = await makeProvider();
  const history: ModelTurn[] = [];
  const results: ToolResult[] = [];
  const paths: string[] = [];
  const command = { executable: process.execPath, args: ['--version'], cwd: root, timeoutMs: 60000, maxOutputBytes: 262144 };
  const base: ModelRequest = { runId: randomUUID(), task: 'Přidej možnost zapnout slevu 10 %, zobraz výslednou cenu a doplň deterministické testy.',
    project: { id: randomUUID() }, context: [], tools: [], previousToolResults: [],
    recommendedChecks: (['typecheck', 'test'] as const).map(kind => ({ kind, available: true, command, reason: 'test' })) };
  let sawRedaction = false;
  try {
    const finalStep = fallback ? 16 : 15;
    for (let step = 1; step <= finalStep; step++) {
      const request = await freshness.refresh({ ...base, history, previousToolResults: results, stepProgress: { currentStep: step, maxSteps: 16 } }, signal);
      if (request.history?.some(turn => turn.kind === 'assistant' && turn.calls.some(call =>
        typeof call.arguments === 'object' && call.arguments !== null && !Array.isArray(call.arguments) && call.arguments.historical === true))) sawRedaction = true;
      if (step === (fallback ? 7 : 6) || step === finalStep || (fallback && step === 5)) {
        const last = request.history?.at(-1);
        if (last?.kind !== 'tool' || !last.result.ok) throw new Error('Missing latest result');
        for (const badOutput of fallback && step === 5 ? [
          { matches: [], truncated: false, filesSearched: 1, bytesSearched: 50 },
          { matches: [{ path: 'src/other.ts', line: 1, column: 1, preview: 'calculatePrice' }], truncated: false, filesSearched: 1, bytesSearched: 50 },
          { matches: [{ path: 'src/price.ts', line: 1, column: 1, preview: 'calculatePrice' }], truncated: true, filesSearched: 1, bytesSearched: 50 },
          { matches: [{ path: 'src/price.ts', line: 1, column: 1, preview: 'other' }], truncated: false, filesSearched: 1, bytesSearched: 50 }
        ] : step === (fallback ? 7 : 6) ? [{ status: 'stale' }] : [
          { status: 'failed', exitCode: 1, treeStopped: true, truncated: false },
          { status: 'succeeded', exitCode: 0, treeStopped: true, truncated: true }
        ]) {
          const invalidHistory: ModelTurn[] = [...(request.history ?? []).slice(0, -1),
            { kind: 'tool', result: { ...last.result, output: badOutput } }];
          const rejected = [];
          for await (const event of provider.model.stream({ ...request, history: invalidHistory,
            previousToolResults: invalidHistory.flatMap(turn => turn.kind === 'tool' ? [turn.result] : []) }, signal)) rejected.push(event);
          expect(rejected).toMatchObject([{ type: 'failed' }]);
        }
      }
      const events = [];
      for await (const event of provider.model.stream(request, signal)) events.push(event);
      if (step === finalStep) {
        expect(events).toMatchObject([{ type: 'text_delta' }, { type: 'completed' }]);
        break;
      }
      const event = events[0];
      if (event?.type !== 'tool_call') throw new Error('Unexpected demo event at step ' + step);
      const call = event.call;
      const args = call.arguments as Record<string, unknown>;
      let output: JsonValue;
      if (call.toolId === 'file.read') {
        const path = String(args.path);
        const content = await readFile(join(root, path), 'utf8');
        output = { path, content, contentHash: createHash('sha256').update(content).digest('hex'), truncated: false };
      } else if (call.toolId === 'typescript.query') {
        const snapshot = await observe();
        output = fallback ? { ...timeoutQuery, revision: snapshot.revision } : { status: 'limited', mode: 'configured', reason: 'dependency_unavailable', revision: snapshot.revision,
          targetHash: createHash('sha256').update(await readFile(join(root, 'src/price.ts'))).digest('hex'),
          policyRevision: await policy.refresh(), truncated: false,
          items: [{ path: 'src/price.ts', name: 'calculatePrice', line: 1, column: 17, endLine: 1, endColumn: 31 }] };
      } else if (call.toolId === 'text.search') {
        expect(args).toMatchObject({ path: 'src/price.ts', query: 'calculatePrice' });
        const snapshot = await observe();
        output = JSON.parse(JSON.stringify(await new ProjectFilesystem(root).searchText({ path: String(args.path), query: String(args.query) }, signal))) as JsonValue;
        freshness.recordSearch(call.callId, snapshot, await observe());
      } else if (call.toolId === 'ask_user') {
        if (fallback) expect(args.reason).toContain('časový limit');
        output = { kind: 'option', optionId: 'whole' };
      } else if (call.toolId === 'file.patch') {
        const path = String(args.path);
        const edit = (args.edits as Array<{ oldText: string; newText: string }>)[0];
        if (!edit || await readFile(join(root, path), 'utf8') !== edit.oldText) throw new Error('Invalid patch');
        await writeFile(join(root, path), edit.newText);
        paths.push(path);
        output = { status: 'applied', path };
      } else {
        expect(call.toolId).toBe('command.run');
        output = { status: 'succeeded', exitCode: 0, treeStopped: true, truncated: false };
      }
      // The core retains refreshed history and marks old source results stale on question resume.
      history.splice(0, history.length, ...(request.history ?? []), { kind: 'assistant', text: '', calls: [call] });
      if (call.toolId === 'ask_user') {
        for (let i = 0; i < history.length - 1; i++) {
          const turn = history[i];
          if (turn?.kind === 'tool' && turn.result.ok) history[i] = { kind: 'tool', result: { ...turn.result, output: { status: 'stale' } } };
        }
        provider.dispose();
        provider = await makeProvider();
        freshness = new ModelTurnFreshness(root, policy, observe);
      }
      const result: ToolResult = { ok: true, callId: call.callId, output };
      history.push({ kind: 'tool', result });
      results.splice(0, results.length, ...history.flatMap(turn => turn.kind === 'tool' ? [turn.result] : []));
      if (call.toolId === 'ask_user') {
        const wrong = history.map(turn => turn.kind === 'tool' && turn.result.callId === call.callId
          ? { ...turn, result: { ok: true as const, callId: call.callId, output: { kind: 'option', optionId: 'decimal' } } } : turn);
        const rejected = [];
        for await (const item of provider.model.stream({ ...base, history: wrong, previousToolResults: wrong.flatMap(turn => turn.kind === 'tool' ? [turn.result] : []),
          stepProgress: { currentStep: fallback ? 6 : 5, maxSteps: 16 } }, signal)) rejected.push(item);
        expect(rejected).toMatchObject([{ type: 'failed' }]);
      }
    }
    expect(sawRedaction).toBe(true);
    expect(paths).toEqual(['src/PriceCard.tsx', 'src/price.ts', 'src/price.test.ts', 'src/PriceCard.test.tsx']);
    expect(await readFile(join(root, 'src/price.ts'), 'utf8')).toContain('Math.round(total * 0.9)');
  } finally { provider.dispose(); observer.close(); await rm(temporary, { recursive: true, force: true }); }
});
