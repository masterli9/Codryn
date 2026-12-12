import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { expect, it } from 'vitest';
import { r3ModelDescriptor, type ModelAdapter } from '@codryn/core';
import type { ModelRequest } from '@codryn/shared';
import { createR2Project } from '@codryn/test-support';
import { createR3Infrastructure } from '../src/create-r3-infrastructure.js';
import { createDesktopRuntimeFactory } from '../src/model/r3-runtime-factory.js';
import { scanRepoMap } from '../src/context/repo-map-scan.js';
import { RepoMapStore } from '../src/context/repo-map-store.js';
import { ContextPathPolicy } from '../src/filesystem/context-path-policy.js';
import { ProjectFilesystem } from '../src/filesystem/project-filesystem.js';
import { executeTypeScriptQuery } from '../src/typescript/typescript-query-engine.js';

const secret = 'SYNTHETIC_R4_CONTEXT_CANARY';
const visible = 'R4_VISIBLE_EXCERPT';
const cases = [
  { task: 'Najdi deklaraci GaugeWidget.', symbol: 'GaugeWidget', path: 'src/GaugeWidget.tsx' },
  { task: 'Najdi deklaraci parseConfig.', symbol: 'parseConfig', path: 'src/parseConfig.ts' }
] as const;

function deterministicTokenCount(text: string): number {
  return text.match(/[\p{L}\p{N}_]+|[^\s]/gu)?.length ?? 0;
}

it('opens the desktop project during a held scan and audits an explicit excerpt through the fake runtime', async () => {
  const fixture = await createR2Project('non-git');
  const signal = AbortSignal.timeout(30_000);
  let release = () => {};
  const barrier = new Promise<void>(resolve => { release = resolve; });
  const requests: ModelRequest[] = [];
  const model: ModelAdapter = { descriptor: r3ModelDescriptor('demo'), async *stream(request) {
    requests.push(request);
    yield { type: 'text_delta', text: 'Hotovo.' };
    yield { type: 'completed' };
  } };
  const host = await createR3Infrastructure({
    userDataPath: fixture.userData,
    runtimeFactory: resources => createDesktopRuntimeFactory({ ...resources, userDataPath: fixture.userData, nodeExecutable: process.execPath, providerFactory: async () => ({ model, dispose() {} }) }),
    repoMapWorker: async request => { await barrier; return scanRepoMap(request, request.signal, request.report); }
  });
  try {
    const omittedTail = 'R4_BEYOND_EXCERPT_LIMIT';
    const excerptLimitBytes = 16 * 1024;
    await mkdir(join(fixture.root, 'src'));
    await writeFile(join(fixture.root, cases[0].path), `${visible}\n${'ě'.repeat(9_000)}\n${omittedTail}`);
    await writeFile(join(fixture.root, '.env.local'), secret);
    await writeFile(join(fixture.root, '.codrynignore'), '!.env.local\n');

    const opening = performance.now();
    const project = await host.projects.open(fixture.root, signal);
    const openMs = performance.now() - opening;
    expect(host.contextMap.status(project.id).state).toBe('indexing');
    const chat = await host.chats.create(project.id, 'R4 audit');
    expect((await host.snapshot(chat.id, signal)).chat.id).toBe(chat.id);
    const references = await host.referenceSearch(project.id, chat.id, { query: 'GaugeWidget' }, signal);
    expect(references.items).toHaveLength(1);
    const before = performance.now();
    const submitted = await host.manager.submit({ requestId: randomUUID(), chatId: chat.id, mode: 'demo', maxSteps: 3, task: cases[0].task, references: references.items });
    expect((await host.manager.wait(submitted.jobId)).result?.status).toBe('completed');
    expect(requests).toHaveLength(1);
    expect(requests[0]?.context).toContainEqual(expect.objectContaining({ path: cases[0].path, reason: 'loaded_excerpt', byteLength: expect.any(Number), content: expect.stringContaining(visible) }));
    const excerpt = requests[0]?.context?.find(item => item.path === cases[0].path && item.reason === 'loaded_excerpt');
    expect(Buffer.byteLength(excerpt?.content ?? '', 'utf8')).toBeLessThanOrEqual(excerptLimitBytes);
    expect(JSON.stringify(requests)).not.toContain(omittedTail);
    expect(JSON.stringify(requests)).not.toContain(secret);
    const detail = await host.inspectRun(chat.id, submitted.requestId, signal);
    expect(detail.contextAudit?.sources).toEqual(expect.arrayContaining([
      expect.objectContaining({ source: 'user_text', used: 1 }),
      expect.objectContaining({ source: 'project_reference', used: 1 }),
      expect.objectContaining({ source: 'loaded_excerpt', truncated: 1, reasons: ['byte_budget'] }),
      expect.objectContaining({ source: 'repo_map', omitted: 1, reasons: ['map_building'] })
    ]));
    const audit = host.resources.database.prepare("SELECT payload_json FROM events WHERE session_id=? AND event_type='context.assembled'").all(detail.run.runId);
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain(visible);
    expect(JSON.stringify(audit)).not.toContain(secret);
    const executionMs = performance.now() - before;

    await writeFile(join(fixture.root, 'src', 'GaugeWidget.tsx'), 'New revision');
    await expect(host.manager.submit({ requestId: randomUUID(), chatId: chat.id, mode: 'demo', maxSteps: 3, task: cases[0].task, references: references.items })).rejects.toThrow();
    expect(requests).toHaveLength(1);

    const currentReferences = await host.referenceSearch(project.id, chat.id, { query: 'GaugeWidget' }, signal);
    expect(currentReferences.items).toHaveLength(1);
    await writeFile(join(fixture.root, '.codrynignore'), `${cases[0].path}\n`);
    await expect(host.manager.submit({ requestId: randomUUID(), chatId: chat.id, mode: 'demo', maxSteps: 3, task: cases[0].task, references: currentReferences.items })).rejects.toMatchObject({
      code: 'R1_CONTEXT_REFERENCE_INVALID',
      message: `${cases[0].path}: Cestu vylučuje pravidlo .codrynignore.`
    });
    expect(requests).toHaveLength(1);

    await writeFile(join(fixture.root, '.codrynignore'), '# example\n[bad]\n');
    expect((await host.snapshot(chat.id, signal)).chat.id).toBe(chat.id);
    await expect(host.manager.submit({ requestId: randomUUID(), chatId: chat.id, mode: 'demo', maxSteps: 3, task: cases[0].task })).rejects.toMatchObject({ line: 2, reason: 'unsupported_character_class' });
    expect(requests).toHaveLength(1);

    release();
    await host.resources.repoMap.drain(signal);
    console.log(JSON.stringify({ profile: 'R4 held-worker desktop backend', openMs, executionMs, indexStateAtOpen: 'indexing', modelCalls: requests.length }));
  } finally { release(); await host.shutdown(AbortSignal.timeout(10_000)); host.close(); await fixture.close(); }
}, 45_000);

it('applies the same exclusions to crawl, search, TypeScript, map and audited desktop context', async () => {
  const fixture = await createR2Project('non-git');
  const signal = AbortSignal.timeout(45_000);
  const allowed = 'src/Visible.ts', hidden = 'src/Hidden.ts', sibling = 'src/Sibling.ts', built = 'build/Generated.ts';
  const needle = 'R4_POLICY_SEARCH_MARKER';
  const requests: ModelRequest[] = [];
  const model: ModelAdapter = { descriptor: r3ModelDescriptor('demo'), async *stream(request) {
    requests.push(request);
    yield { type: 'text_delta', text: 'Hotovo.' };
    yield { type: 'completed' };
  } };
  const host = await createR3Infrastructure({
    userDataPath: fixture.userData,
    runtimeFactory: resources => createDesktopRuntimeFactory({ ...resources, userDataPath: fixture.userData, nodeExecutable: process.execPath, providerFactory: async () => ({ model, dispose() {} }) }),
    repoMapWorker: request => scanRepoMap(request, request.signal, request.report)
  });
  try {
    await mkdir(join(fixture.root, 'src'));
    await mkdir(join(fixture.root, 'build'));
    for (const [path, name] of [[allowed, 'Visible'], [hidden, 'Hidden'], [sibling, 'Sibling'], [built, 'Generated']] as const) {
      await writeFile(join(fixture.root, path), `export const ${name} = '${needle}';\n`);
    }
    const ignoreFile = join(fixture.root, '.codrynignore');
    await writeFile(ignoreFile, `${hidden}\n${sibling}\n`);
    const project = await host.projects.open(fixture.root, signal);
    const root = await host.projects.root(project.id);
    const chat = await host.chats.create(project.id, 'R4 shared ignore policy');
    const filesystem = new ProjectFilesystem(root);
    const observer = await host.resources.observer(project.id);
    const map = host.resources.repoMap;
    const mapStore = new RepoMapStore(host.resources.database);
    const assertPaths = (paths: readonly string[], visiblePath: string, excludedPaths: readonly string[]) => {
      expect(paths).toContain(visiblePath);
      for (const path of excludedPaths) expect(paths).not.toContain(path);
    };
    const checkPolicy = async (visiblePath: string, symbol: string, excludedPaths: readonly string[]) => {
      const { observedPaths } = await observer.inspect(signal);
      if (!observedPaths) throw new Error('The workspace observer returned no path inventory.');
      assertPaths(observedPaths, visiblePath, excludedPaths);
      assertPaths((await filesystem.searchText({ query: needle }, signal)).matches.map(item => item.path), visiblePath, excludedPaths);
      const policy = await ContextPathPolicy.fromProjectRoot(root);
      const exportsOf = (path: string) => executeTypeScriptQuery({ kind: 'exports', path, maxResults: 20 }, { root, policy, expectedRevision: 1, signal });
      expect(await exportsOf(visiblePath)).toMatchObject({ items: [{ name: symbol }] });
      for (const path of excludedPaths) expect(await exportsOf(path)).toMatchObject({ status: 'unsupported', items: [] });
      assertPaths(mapStore.current(project.id)?.items.map(item => item.path) ?? [], visiblePath, excludedPaths);

      const references = (await host.referenceSearch(project.id, chat.id, { query: 'src' }, signal)).items;
      const directory = references.find(item => item.path === 'src' && item.kind === 'directory');
      expect(directory).toBeDefined();
      if (!directory) throw new Error('Missing fixture directory reference.');
      const result = await host.manager.submit({ requestId: randomUUID(), chatId: chat.id, mode: 'demo', maxSteps: 3, task: `Najdi ${symbol}.`, references: [directory] });
      expect((await host.manager.wait(result.jobId)).result?.status).toBe('completed');
      const context = JSON.stringify(requests.at(-1)?.context);
      expect(context).toContain(visiblePath);
      for (const path of excludedPaths) expect(context).not.toContain(path);
      const audit = (await host.inspectRun(chat.id, result.requestId, signal)).contextAudit;
      expect(audit?.sources).toContainEqual(expect.objectContaining({ source: 'project_reference', used: 1 }));
    };

    await map.drain(signal);
    expect(map.status(project.id)).toMatchObject({ mode: 'quick', state: 'ready' });
    await checkPolicy(allowed, 'Visible', [hidden, sibling, built]);

    await writeFile(ignoreFile, `${allowed}\n${sibling}\n`);
    expect(await map.deepen(project.id, 'Visible', [], signal)).toMatchObject({ items: [], omitted: [{ path: null, reason: 'policy_changed' }] });
    await map.drain(signal);
    expect(await map.init(project.id, signal).done).toMatchObject({ mode: 'deep', state: 'ready' });
    await checkPolicy(hidden, 'Hidden', [allowed, sibling, built]);

    const requestId = randomUUID();
    const permit = await host.referencePermit(project.id, chat.id, requestId, { path: allowed, kind: 'ignored' }, signal);
    await expect(host.manager.submit({ requestId, chatId: chat.id, mode: 'demo', maxSteps: 3, task: 'Přečti referenci.', references: [{ ...permit, path: sibling }] }))
      .rejects.toMatchObject({ code: 'R1_CONTEXT_REFERENCE_INVALID', message: `${sibling}: Cestu vylučuje pravidlo .codrynignore.` });
    const submitted = await host.manager.submit({ requestId, chatId: chat.id, mode: 'demo', maxSteps: 3, task: 'Přečti referenci.', references: [permit] });
    expect((await host.manager.wait(submitted.jobId)).result?.status).toBe('completed');
    expect(requests.at(-1)?.context).toContainEqual(expect.objectContaining({ path: allowed, reason: 'loaded_excerpt', content: expect.stringContaining(needle) }));
    await expect(host.manager.submit({ requestId: randomUUID(), chatId: chat.id, mode: 'demo', maxSteps: 3, task: 'Přečti referenci.', references: [permit] })).rejects.toMatchObject({ code: 'R1_CONTEXT_REFERENCE_INVALID' });
    expect(requests).toHaveLength(3);
  } finally { await host.shutdown(AbortSignal.timeout(10_000)); host.close(); await fixture.close(); }
}, 60_000);

it('compares map and baseline for the fixed lookup cases with a deterministic fake model', async () => {
  const fixture = await createR2Project('non-git');
  const signal = AbortSignal.timeout(30_000);
  const host = await createR3Infrastructure({
    userDataPath: fixture.userData,
    runtimeFactory: () => async () => { throw new Error('This evaluation invokes the same map selector directly.'); },
    repoMapWorker: request => scanRepoMap(request, request.signal, request.report)
  });
  try {
    await mkdir(join(fixture.root, 'src'));
    for (const item of cases) await writeFile(join(fixture.root, item.path), `export function ${item.symbol}() {}\n`);
    const project = await host.projects.open(fixture.root, signal);
    await host.resources.repoMap.drain(signal);
    expect(host.contextMap.status(project.id).state).toBe('ready');

    const measurements = [];
    const filesystem = new ProjectFilesystem(fixture.root);
    for (const item of cases) {
      const selected = await host.resources.repoMap.deepen(project.id, item.task, [], signal);
      for (const withMap of [false, true]) {
        const hints = withMap ? selected.items.map(row => ({ path: row.path, symbols: row.symbols })) : [];
        const hintedPath = hints.find(hint => hint.symbols.includes(item.symbol))?.path;
        const prompt = JSON.stringify({ task: item.task, hints });
        // The fake takes a second turn after a literal lookup when the prompt has no answer.
        const lookup = hintedPath === undefined ? await filesystem.searchText({ query: `function ${item.symbol}` }, signal) : undefined;
        const answer = hintedPath ?? lookup?.matches[0]?.path;
        const followup = lookup === undefined ? '' : JSON.stringify({ task: item.task, matches: lookup.matches });
        measurements.push({ task: item.symbol, withMap, inputTokens: deterministicTokenCount(prompt) + deterministicTokenCount(followup),
          outputTokens: deterministicTokenCount(answer ?? '') + (lookup === undefined ? 0 : deterministicTokenCount(`function ${item.symbol}`)),
          steps: lookup === undefined ? 1 : 2, success: answer === item.path });
      }
    }
    expect(measurements).toHaveLength(cases.length * 2);
    expect(measurements.every(item => item.success)).toBe(true);
    console.log(JSON.stringify({ tokenizer: 'Unicode word plus punctuation tokens', profile: 'R4 fixed fake lookup', measurements }));
  } finally { await host.shutdown(AbortSignal.timeout(10_000)); host.close(); await fixture.close(); }
}, 45_000);
