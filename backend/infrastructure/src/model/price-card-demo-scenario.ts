import { createHash } from 'node:crypto';
import { lstat, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { r3ModelDescriptor, type ModelAdapter } from '@codryn/core';
import { typescriptQueryOutputSchema } from '@codryn/shared';
import type { ModelRequest, ModelStreamEvent } from '@codryn/shared';
import { readBoundedContextFile } from '../filesystem/read-bounded-context-file.js';

const task = 'Přidej možnost zapnout slevu 10 %, zobraz výslednou cenu a doplň deterministické testy.';
const baseline: Readonly<Record<string, string>> = {
  'index.html': '49a494a4b509a7f9606049630d0a5e966c06b6be1df5a85600eeeb5ca4a4e310',
  'package.json': '1a0f3e3adc6ed8655a7ee2cb5a25cd2808484cd3112bcbe362ab1e5238aa9444',
  'package-lock.json': '4ef14953c7ea84a863e767328a49a6dbdaa2ffb7b49fcb2561247e4a688ef3bd',
  'src/main.tsx': '91eff91b0348e3d7a9c7807950a7d6d9d6bd796e26124cd9bffe76609175bd21',
  'src/price.test.ts': '8fc2eb06ac9b69bdf0b4ebb45ece1b53a4701f7e7df38168ab18030723a4a41c',
  'src/price.ts': '3df5c00ad912589b1219af794aafab32c7d6af2c585a0e800a00f3cd280aca2a',
  'src/PriceCard.test.tsx': '834890508ea3aff754115041a4659acc019a16b3bbfc9d8f74314648fc32dd88',
  'src/PriceCard.tsx': '8349acb9c4bb6d8a6939215549581961c975f08758432d000e9da172712a3637',
  'src/style.css': '53d32eaa4a414c8b997317f5b57ab212b9a6353b7342f822037e56da39f33468',
  'tsconfig.json': 'b1c6276caf01b9bc2d4842cd4195acdde453b7510eaf840f1948a5c7da478c8b',
  'vitest.config.ts': '47631d42030be23b46a488ebbb2202b49b2bc59e1f11598ebe921a3046df5847'
};
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

/** Match only the frozen starting project. Never follow project links. */
export async function isPriceCardDemo(root: string): Promise<boolean> {
  try {
    const canonical = await realpath(root);
    for (const [path, expected] of Object.entries(baseline)) {
      const file = join(canonical, path);
      const stat = await lstat(file);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 128 * 1024 || await realpath(file) !== file) return false;
      const bytes = await readBoundedContextFile(file, 128 * 1024, stat);
      if (!bytes || await realpath(file) !== file || hash(bytes) !== expected) return false;
    }
    return true;
  } catch { return false; }
}

type Role = { tool: string; path?: string };
const roles: readonly Role[] = [
  { tool: 'file.read', path: 'src/PriceCard.tsx' }, { tool: 'file.read', path: 'src/price.ts' },
  { tool: 'typescript.query', path: 'src/price.ts' }, { tool: 'ask_user' },
  { tool: 'file.read', path: 'src/PriceCard.tsx' }, { tool: 'file.patch', path: 'src/PriceCard.tsx' },
  { tool: 'file.read', path: 'src/price.ts' }, { tool: 'file.patch', path: 'src/price.ts' },
  { tool: 'file.read', path: 'src/price.test.ts' }, { tool: 'file.patch', path: 'src/price.test.ts' },
  { tool: 'file.read', path: 'src/PriceCard.test.tsx' }, { tool: 'file.patch', path: 'src/PriceCard.test.tsx' },
  { tool: 'command.run' }, { tool: 'command.run' }
];
function callId(runId: string, step: number): string {
  const hex = hash('codryn-price-card:' + runId + ':' + step).slice(0, 32).split('');
  hex[12] = '4'; hex[16] = '8';
  const s = hex.join('');
  return `${s.slice(0,8)}-${s.slice(8,12)}-${s.slice(12,16)}-${s.slice(16,20)}-${s.slice(20)}`;
}
function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function requireCondition(condition: unknown): asserts condition {
  if (!condition) throw new Error('R5_DEMO_SCENARIO_MISMATCH');
}
function replaceOnce(source: string, before: string, after: string): string {
  requireCondition(source.split(before).length === 2);
  return source.replace(before, after);
}
function patched(path: string, source: string): string {
  switch (path) {
    case 'src/PriceCard.tsx':
      return replaceOnce(replaceOnce(replaceOnce(source,
        "import { calculatePrice }", "import { useState } from 'react';\nimport { calculatePrice }"),
        '  return <article>', '  const [discountEnabled, setDiscountEnabled] = useState(false);\n  return <article>'),
        '{calculatePrice(total)} Kč</output></article>',
        '{calculatePrice(total, discountEnabled)} Kč</output><label><input type="checkbox" checked={discountEnabled} onChange={(event) => setDiscountEnabled(event.target.checked)} />Sleva 10 %</label></article>');
    case 'src/price.ts':
      return replaceOnce(replaceOnce(source, 'total: number)', 'total: number, discountEnabled = false)'),
        'return total;', 'return discountEnabled ? Math.round(total * 0.9) : total;');
    case 'src/price.test.ts':
      return source + `\ntest.each([[100, true, 90], [100, false, 100], [0, true, 0], [0, false, 0], [105, true, 95]] as const)('cena %s, sleva %s → %s', (total, enabled, expected) => { expect(calculatePrice(total, enabled)).toBe(expected); });\n`;
    case 'src/PriceCard.test.tsx':
      return source + `\ntest.each([[100, '100 Kč', '90 Kč'], [0, '0 Kč', '0 Kč'], [105, '105 Kč', '95 Kč']] as const)('přepnutí ceny %s', async (total, original, discounted) => {\n  const host = document.createElement('div'); const root = createRoot(host);\n  try {\n    await act(async () => root.render(<PriceCard total={total} />));\n    const input = host.querySelector('input');\n    expect(input?.type).toBe('checkbox'); expect(input?.checked).toBe(false);\n    expect(host.querySelector('label')?.textContent).toBe('Sleva 10 %');\n    expect(host.querySelector('output')?.textContent).toBe(original);\n    if (!input) throw new Error('Missing checkbox');\n    await act(async () => input.click()); expect(host.querySelector('output')?.textContent).toBe(discounted);\n    await act(async () => input.click()); expect(host.querySelector('output')?.textContent).toBe(original);\n  } finally { await act(async () => root.unmount()); }\n});\n`;
    default: throw new Error('R5_DEMO_SCENARIO_MISMATCH');
  }
}

function nextEvent(request: ModelRequest, root: string): ModelStreamEvent[] {
  const step = request.stepProgress?.currentStep;
  const history = request.history ?? [];
  const queryResult = request.previousToolResults[2];
  const parsedQuery = typescriptQueryOutputSchema.safeParse(queryResult?.ok ? queryResult.output : null);
  const query = parsedQuery.success ? parsedQuery.data : null;
  const timedOut = query?.status === 'limited' && query.mode === 'fallback' && query.reason === 'worker_timeout'
    && query.items.length === 0 && query.targetHash === null && query.policyRevision === null && !query.truncated;
  // The tool identity survives source redaction and a fresh provider after the answer.
  const fourth = history[6];
  const searched = fourth?.kind === 'assistant' && fourth.calls[0]?.toolId === 'text.search';
  const fallback = timedOut || searched;
  const plan: readonly Role[] = fallback ? [...roles.slice(0, 3), { tool: 'text.search', path: 'src/price.ts' }, ...roles.slice(3)] : roles;
  const finalStep = plan.length + 1;
  requireCondition(request.task === task && step !== undefined && (request.stepProgress?.maxSteps ?? 0) >= finalStep && step <= finalStep);
  requireCondition(history.length === (step - 1) * 2 && request.previousToolResults.length === step - 1);
  let latest: Record<string, unknown> = {};
  let limitedDefinition = false;
  for (let i = 0; i < step - 1; i++) {
    const role = plan[i]; const assistant = history[i * 2]; const tool = history[i * 2 + 1];
    requireCondition(role && assistant?.kind === 'assistant' && assistant.calls.length === 1 && tool?.kind === 'tool');
    const call = assistant.calls[0]; const result = tool.result;
    requireCondition(call && call.callId === callId(request.runId, i + 1) && call.toolId === role.tool && call.toolVersion === 1
      && result.callId === call.callId && result.ok && request.previousToolResults[i]?.callId === call.callId);
    const output = object(result.output);
    if (role.tool === 'file.read') {
      requireCondition(output.status === 'stale' || (output.path === role.path && output.contentHash === baseline[role.path ?? '']));
    } else if (role.tool === 'typescript.query') {
      if (output.status !== 'stale') {
        const parsed = typescriptQueryOutputSchema.safeParse(output);
        requireCondition(parsed.success);
        const query = parsed.data;
        requireCondition((fallback && timedOut) || (query.mode === 'configured' && !query.truncated && query.targetHash === baseline['src/price.ts']
          && query.policyRevision !== null && query.items.length > 0
          && query.items.every(item => item.path === 'src/price.ts')
          && query.items.some(item => item.name === 'calculatePrice')
          && (query.status === 'ok' || (query.status === 'limited' && query.reason === 'dependency_unavailable'))));
        limitedDefinition = query.status === 'limited';
      }
    } else if (role.tool === 'text.search') {
      requireCondition((step > 5 && output.status === 'stale') || (output.truncated === false && output.filesSearched === 1
        && Array.isArray(output.matches) && output.matches.length === 1
        && object(output.matches[0]).path === 'src/price.ts' && object(output.matches[0]).line === 1
        && object(output.matches[0]).column === 17
        && object(output.matches[0]).preview === 'export function calculatePrice(total: number): number {'));
    } else if (role.tool === 'ask_user') {
      requireCondition(output.kind === 'option' && output.optionId === 'whole');
    } else if (role.tool === 'file.patch') {
      requireCondition(output.status === 'applied' && output.path === role.path);
    } else {
      requireCondition(output.status === 'succeeded' && output.exitCode === 0 && output.treeStopped === true && output.truncated === false);
    }
    latest = output;
  }
  if (step === finalStep) return [{ type: 'text_delta', text: 'Sleva je zapnutelná. Výpočet, testy a kontrola typů byly ověřeny.' }, { type: 'completed' }];
  const role = plan[step - 1];
  requireCondition(role);
  let args: unknown;
  if (role.tool === 'file.read') args = { path: role.path };
  else if (role.tool === 'typescript.query') args = { kind: 'definition', path: role.path, symbol: 'calculatePrice', maxResults: 20 };
  else if (role.tool === 'text.search') args = { query: 'calculatePrice', path: role.path, maxResults: 20 };
  else if (role.tool === 'ask_user') args = {
    reason: fallback
      ? 'Hledání definice překročilo časový limit. Funkce byla dohledána textově; skutečná kontrola typů a testy následují. Zaokrouhlení ovlivní výpočet i zobrazení ceny.'
      : limitedDefinition
      ? 'Definice byla nalezena s omezenými typy závislostí. Samostatná kontrola typů následuje. Zaokrouhlení ovlivní výpočet i zobrazení ceny.'
      : 'Zaokrouhlení ovlivní výpočet i zobrazení ceny.',
    prompt: 'Jak zaokrouhlit výslednou cenu? Ovlivní to výpočet i zobrazení.',
    options: [{ id: 'whole', label: 'Na celé Kč' }, { id: 'decimal', label: 'Na dvě desetinná místa' }, { id: 'custom', label: 'Vlastní odpověď' }]
  };
  else if (role.tool === 'file.patch') {
    requireCondition(role.path && latest.path === role.path && typeof latest.content === 'string'
      && latest.contentHash === baseline[role.path] && latest.truncated === false && hash(latest.content) === latest.contentHash);
    args = { path: role.path, expectedHash: latest.contentHash, edits: [{ oldText: latest.content, newText: patched(role.path, latest.content) }] };
  } else {
    const kind = step === finalStep - 2 ? 'typecheck' : 'test';
    const candidate = request.recommendedChecks?.find(check => check.kind === kind && check.available);
    requireCondition(candidate?.command && candidate.command.cwd === root);
    args = { command: candidate.command, reason: kind === 'test' ? 'Ověřit testy cenové kartičky.' : 'Ověřit typy cenové kartičky.',
      impact: 'Spustí jednu kontrolu projektu po samostatném oprávnění.' };
  }
  return [{ type: 'tool_call', call: { callId: callId(request.runId, step), toolId: role.tool, toolVersion: 1,
    arguments: args as Extract<ModelStreamEvent, { type: 'tool_call' }>['call']['arguments'] } }, { type: 'completed' }];
}

export function priceCardDemoModel(root: string): ModelAdapter {
  return { descriptor: r3ModelDescriptor('demo'), async *stream(request, signal) {
    if (signal.aborted) { yield { type: 'failed', error: { code: 'R1_CANCELLED', message: 'Běh byl zrušen.' } }; return; }
    let events: ModelStreamEvent[];
    try { events = nextEvent(request, root); }
    catch {
      const failure: ModelStreamEvent = { type: 'failed', error: { code: 'R5_DEMO_SCENARIO_MISMATCH', message: 'Ukázka nepodporuje tento stav nebo odpověď.' } };
      if (request.stepProgress?.currentStep === 4 && request.previousToolResults.length === 3) {
        const result = request.previousToolResults[2];
        const parsed = typescriptQueryOutputSchema.safeParse(result?.ok ? result.output : null);
        const reasons: Readonly<Record<string, string>> = {
          worker_timeout: 'Vyhledání definice TypeScriptu překročilo časový limit.',
          worker_failed: 'Vyhledání definice TypeScriptu selhalo.',
          dependency_unavailable: 'Vyhledání definice TypeScriptu nemá dostupné závislosti.',
          budget_exceeded: 'Vyhledání definice TypeScriptu překročilo limit prostředků.',
          workspace_changed: 'Projekt se během hledání definice změnil.',
          workspace_incomplete: 'Stav projektu pro hledání definice není úplný.'
        };
        const reason = parsed.success ? parsed.data.reason : null;
        const message = reason ? reasons[reason] : undefined;
        events = [{ type: 'text_delta', text: message ?? 'Výsledek hledání definice TypeScriptu nelze pro ukázku použít.' }, failure];
      } else events = [failure];
    }
    for (const event of events) yield event;
  } };
}
