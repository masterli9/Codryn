import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import type { Session } from 'node:inspector';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { extractFile } from '@electron/asar';
import { verificationRecordSchema } from '@codryn/shared';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Locator } from 'playwright';
import { gitFixtureEnvironment } from '../support/src/r2-project.js';
import { createR3Profile, launchR3Desktop } from '../support/src/r3-desktop.js';
import { finishWorkspaceProbe, installWorkspaceProbe } from '../support/src/r5-workspace-probe.js';

const exec = promisify(execFile);
const fixture = resolve('tests/support/fixtures/r5-price-card');
const task = 'Přidej možnost zapnout slevu 10 %, zobraz výslednou cenu a doplň deterministické testy.';
const paths = ['src/PriceCard.tsx', 'src/price.ts', 'src/price.test.ts', 'src/PriceCard.test.tsx'];
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
let temporary: string | undefined;
let project = '';
let desktop: Awaited<ReturnType<typeof launchR3Desktop>> | undefined;
let profile = '';
let launchStarted = false;
let terminationUnconfirmed = false;
const originalPath = process.env.PATH;
const git = async (args: string[]) => (await exec('git', args, {
  cwd: project, timeout: 5000, windowsHide: true, shell: false, maxBuffer: 128 * 1024, env: gitFixtureEnvironment()
})).stdout;
type HashMap = Record<string, string>;
let baseline: HashMap = {};
let index: Buffer;
let head = '';
let status = '';
const diagnostic = process.env.CODRYN_R5_DIAGNOSTIC === '1';
const lateProbe = diagnostic && process.env.CODRYN_R5_DIAGNOSTIC_LATE === '1';
const repeat = process.env.CODRYN_R5_REPEAT === '1';
const returnProbeEnabled = process.env.CODRYN_R5_RETURN_PROBE === '1';
const apiOutage = process.env.CODRYN_R5_API_OUTAGE === '1';
const visualCapture = process.env.CODRYN_R5_SCREENSHOTS === '1';
const workspaceProbe = process.env.CODRYN_R5_WORKSPACE_PROBE === '1';
let workspaceProbeActive = false;
const visualFrames: { file: string; caption: string; sha256: string; viewport: { width: number; height: number; horizontalOverflow: boolean } }[] = [];
const total = repeat ? (returnProbeEnabled ? 2 : 10) : 1;
let returnProbeActive = false;
let returnProbe: unknown = null;
let failed = false;
let probeActive = false;
let probe: unknown = null;

function summarize(request: {
  stepProgress: { currentStep: number; maxSteps: number }; history: unknown[];
  previousToolResults: { ok: boolean; output?: Record<string, unknown> }[];
}, hashes: HashMap) {
  const results = request.previousToolResults;
  const query = results[2]?.output ?? {};
  const enumValue = (value: unknown, allowed: string[]) => value === null ? null :
    typeof value === 'string' && allowed.includes(value) ? value : 'other';
  const digest = (value: unknown) => value === null ? null :
    typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value) ? value : 'other';
  const items = Array.isArray(query.items) ? query.items : [];
  return {
    step: request.stepProgress.currentStep, maxSteps: request.stepProgress.maxSteps,
    historyLength: request.history?.length, resultCount: results.length,
    reads: ['src/PriceCard.tsx', 'src/price.ts'].map((path, i) => ({
      ok: results[i]?.ok === true, status: enumValue(results[i]?.output?.status, ['stale', 'ok']),
      pathMatches: results[i]?.output?.path === path, hashMatches: results[i]?.output?.contentHash === hashes[path]
    })),
    query: {
      ok: results[2]?.ok === true, status: enumValue(query.status, ['ok', 'limited', 'unsupported', 'stale']),
      mode: enumValue(query.mode, ['configured', 'fallback']),
      reason: enumValue(query.reason, ['invalid_config', 'target_not_in_config', 'target_unavailable', 'policy_invalid',
        'dependency_unavailable', 'workspace_incomplete', 'workspace_changed', 'budget_exceeded', 'worker_failed',
        'worker_timeout', 'cancelled', 'unsupported_extension', 'position_invalid', 'ambiguous_symbol']),
      revision: Number.isSafeInteger(query.revision) ? query.revision : null,
      targetHash: digest(query.targetHash), targetMatches: query.targetHash === hashes['src/price.ts'],
      policyRevision: digest(query.policyRevision), truncated: typeof query.truncated === 'boolean' ? query.truncated : null,
      itemCount: items.length, pathsMatch: items.every(item => item?.path === 'src/price.ts'),
      nameMatches: items.some(item => item?.name === 'calculatePrice')
    }
  };
}

async function installProbe(host: NonNullable<typeof desktop>) {
  const archive = join(dirname(host.executable), 'resources', 'app.asar');
  const source = extractFile(archive, join('.webpack', 'main', 'index.cjs')).toString('utf8');
  const marker = 'const n=e.stepProgress?.currentStep;';
  const offset = source.indexOf(marker);
  if (offset < 0 || offset !== source.lastIndexOf(marker)) throw new Error('R5_PROBE_MARKER');
  const condition = `e.stepProgress?.currentStep===4 && (globalThis.r5ProbeData=(${summarize})(e,${JSON.stringify(baseline)}),false)`;
  const location = {
    lineNumber: source.slice(0, offset).split('\n').length - 1,
    columnNumber: offset - source.lastIndexOf('\n', offset) - 1, condition
  };
  await host.app.evaluate(async (_, point) => {
    const inspector = process.getBuiltinModule('node:inspector');
    if (!inspector?.Session) throw new Error('R5_PROBE_UNAVAILABLE');
    const session = new inspector.Session();
    session.connect();
    try {
      await new Promise<void>((done, fail) => session.post('Debugger.enable', error => error ? fail(error) : done()));
      const count = await new Promise<number>((done, fail) => session.post('Debugger.setBreakpointByUrl', {
        ...point, urlRegex: 'index[.]cjs$'
      }, (error, result) => error ? fail(error) : done(result.locations.length)));
      if (count !== 1) throw new Error('R5_PROBE_UNRESOLVED');
      Reflect.set(globalThis, 'r5ProbeSession', session);
    } catch (error) {
      session.disconnect();
      throw error;
    }
  }, location);
  probeActive = true;
}

async function finishProbe() {
  if (!desktop || !probeActive) return;
  probe = await desktop.app.evaluate(() => {
    const session = Reflect.get(globalThis, 'r5ProbeSession') as Session;
    try { return Reflect.get(globalThis, 'r5ProbeData') as unknown; }
    finally {
      session.disconnect();
      Reflect.deleteProperty(globalThis, 'r5ProbeSession');
      Reflect.deleteProperty(globalThis, 'r5ProbeData');
    }
  });
  probeActive = false;
}

// Diagnostic only: a non-pausing breakpoint records fixed error categories.
// It is installed after model verification, without altering the packaged code.
async function installReturnProbe(host: NonNullable<typeof desktop>) {
  const source = extractFile(join(dirname(host.executable), 'resources', 'app.asar'), join('.webpack', 'main', 'index.cjs')).toString('utf8');
  const marker = 'if(e instanceof Error&&["R4_GIT_MUTATION_INDETERMINATE","R4_GIT_RECOVERY_REQUIRED"]';
  const offset = source.indexOf(marker);
  if (offset < 0 || offset !== source.lastIndexOf(marker)) throw new Error('R5_RETURN_PROBE_MARKER');
  const condition = `(globalThis.r5ReturnFailures??=[]).push({name:['Error','TypeError','RangeError','AbortError','TimeoutError','ZodError'].includes(e?.name)?e.name:'other',code:['R3_WORKSPACE_SCAN_TIMEOUT','R3_WORKSPACE_QUEUE_TIMEOUT','R2_WORKSPACE_CANCELLED','R2_GIT_CANCELLED','R3_STALE_VIEW','R3_PROJECT_BUSY','R3_NOT_FOUND','R3_INTERNAL'].includes(e?.message)?e.message:'other'}),false`;
  await host.app.evaluate(async (_, point) => {
    const inspector = process.getBuiltinModule('node:inspector');
    if (!inspector?.Session) throw new Error('R5_RETURN_PROBE_UNAVAILABLE');
    const session = new inspector.Session(); session.connect();
    try {
      await new Promise<void>((done, fail) => session.post('Debugger.enable', error => error ? fail(error) : done()));
      const count = await new Promise<number>((done, fail) => session.post('Debugger.setBreakpointByUrl', {
        ...point, urlRegex: 'index[.]cjs$'
      }, (error, result) => error ? fail(error) : done(result.locations.length)));
      if (count !== 1) throw new Error('R5_RETURN_PROBE_UNRESOLVED');
      Reflect.set(globalThis, 'r5ReturnProbeSession', session);
    } catch (error) { session.disconnect(); throw error; }
  }, { lineNumber: source.slice(0, offset).split('\n').length - 1,
    columnNumber: offset - source.lastIndexOf('\n', offset) - 1, condition });
  returnProbeActive = true;
}

async function finishReturnProbe() {
  if (!desktop || !returnProbeActive) return;
  returnProbe = await desktop.app.evaluate(() => {
    const session = Reflect.get(globalThis, 'r5ReturnProbeSession') as Session;
    try { return Reflect.get(globalThis, 'r5ReturnFailures') as unknown ?? []; }
    finally {
      session.disconnect();
      Reflect.deleteProperty(globalThis, 'r5ReturnProbeSession');
      Reflect.deleteProperty(globalThis, 'r5ReturnFailures');
    }
  });
  returnProbeActive = false;
}

async function waitForQuery(remaining: () => number) {
  const db = new DatabaseSync(join(profile, 'codryn.sqlite'), { readOnly: true });
  try {
    const query = db.prepare("SELECT 1 FROM tool_calls WHERE tool_id='typescript.query' AND state='succeeded'");
    const terminal = db.prepare("SELECT 1 FROM agent_runs WHERE state IN ('finished','failed','cancelled','completed')");
    while (!query.get()) {
      if (terminal.get()) throw new Error('R5_PROBE_QUERY_NOT_COMPLETED');
      await new Promise(resolve => setTimeout(resolve, Math.min(30, remaining())));
    }
    remaining();
  } finally { db.close(); }
}

async function fileHashes(): Promise<HashMap> {
  const hashes: HashMap = {};
  for (const path of Object.keys(baseline)) hashes[path] = hash(await readFile(join(project, path)));
  return hashes;
}

async function captureVisual(file: string, caption: string, target: Locator) {
  if (!visualCapture || !desktop) return;
  await target.scrollIntoViewIfNeeded({ timeout: 5000 });
  await desktop.window.locator('.bottom').getByText('Demo · připravený scénář', { exact: true }).waitFor();
  const viewport = await desktop.window.evaluate(() => ({
    width: innerWidth, height: innerHeight, horizontalOverflow: document.documentElement.scrollWidth > innerWidth
  }));
  expect(viewport).toEqual({ width: 1280, height: 720, horizontalOverflow: false });
  const path = join(profile, 'visual', file);
  await desktop.window.screenshot({ path, scale: 'css', timeout: 5000 });
  visualFrames.push({ file, caption, sha256: hash(await readFile(path)), viewport });
}

async function writeVisualGallery(closedCleanly: boolean) {
  if (!visualCapture) return;
  const savedBuild = JSON.parse(await readFile(resolve('.r3-artifacts/build.json'), 'utf8')) as { sourceHash: string };
  if (!/^[a-f0-9]{64}$/u.test(savedBuild.sourceHash)) throw new Error('R5_VISUAL_BUILD_IDENTITY');
  const report = { schemaVersion: 1, mode: 'demo', complete: !failed && !terminationUnconfirmed && closedCleanly && visualFrames.length === 7,
    sourceHash: savedBuild.sourceHash, paidModelRequests: 0, actualProjectorVerified: false,
    liveModelVerified: false, videoRecorded: false, frames: visualFrames };
  await writeFile(join(profile, 'visual', 'manifest.json'), JSON.stringify(report, null, 2));
  // Captions and filenames are fixed test literals; no project text is interpolated.
  const figures = visualFrames.map(frame => `<figure><figcaption>${frame.caption}</figcaption><a href="${frame.file}"><img src="${frame.file}" alt="${frame.caption}" width="1280" height="720"></a></figure>`).join('\n');
  await writeFile(join(profile, 'visual', 'index.html'), `<!doctype html><html lang="cs"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Codryn — záložní fake ukázka</title><style>body{font:18px/1.5 system-ui,sans-serif;max-width:1280px;margin:2rem auto;padding:0 1rem;color:#172c25;background:#f4f6f1}h1{font-size:2rem}.notice{padding:1rem;border:2px solid #356952;border-radius:12px}figure{margin:2rem 0}figcaption{font-weight:700;margin-bottom:.5rem}img{display:block;width:100%;height:auto;border:1px solid #9faea4}code{overflow-wrap:anywhere}@media print{figure{break-inside:avoid}}</style><h1>Codryn — záložní fake ukázka</h1><p class="notice">Připravené odpovědi modelu; skutečný backend, soubory, oprávnění a kontroly. Jde o snímky automatizovaného průchodu, nikoli živý model, video nebo generální zkoušku autora.</p><p>Logický rozměr 1280 × 720. Stav průchodu: ${report.complete ? 'dokončený' : 'neúplný'}. Produkt: <code>${report.sourceHash}</code>.</p>${figures}</html>`);
}

async function outageCounters() {
  if (!desktop) throw new Error('R5_PILOT_NOT_STARTED');
  return desktop.app.evaluate(() => Reflect.get(globalThis, 'r5ApiOutageCounters') as {
    intercepted: number; expectedEndpointOnly: boolean; postOnly: boolean;
  });
}

async function simulateOutageAndSelectDemo(remaining: () => number) {
  if (!desktop) throw new Error('R5_PILOT_NOT_STARTED');
  const page = desktop.window;
  await page.getByRole('button', { name: 'Nastavení', exact: true }).click();
  await page.getByText('Klíč není uložen', { exact: false }).waitFor({ timeout: remaining() });
  // Synthetic marker only. No real account or key is used and no key test is run.
  await page.getByLabel('Nový API klíč', { exact: true }).fill('r5-offline-only-not-a-real-openai-key');
  await page.getByRole('button', { name: 'Uložit klíč', exact: true }).click();
  await page.getByText('Klíč je uložen chráněně', { exact: false }).waitFor({ timeout: remaining() });
  await page.getByRole('button', { name: 'Rozumím a povoluji odeslání projektových dat', exact: true }).click();
  await page.getByRole('button', { name: 'Potvrzeno', exact: true }).waitFor();
  await page.getByRole('combobox', { name: 'Režim modelu', exact: true }).selectOption('openai');
  await page.getByRole('button', { name: 'Zavřít dialog', exact: true }).click();
  await page.getByRole('textbox', { name: 'Zadání úkolu' }).fill(task);
  await page.getByRole('button', { name: 'Odeslat úkol' }).click();
  await page.locator('[aria-label="Vysvětlení výsledku"]').waitFor({ timeout: remaining() });
  await page.getByRole('button', { name: 'Nový pokus', exact: true }).waitFor({ timeout: remaining() });
  await page.getByRole('button', { name: 'Zobrazit detail', exact: true }).click();
  await page.getByRole('tab', { name: 'Kontext', exact: true }).click();
  await page.getByText('Chyba služby: Chyba poskytovatele', { exact: true }).waitFor({ timeout: remaining() });
  expect(await outageCounters()).toEqual({ intercepted: 1, expectedEndpointOnly: true, postOnly: true });
  const db = new DatabaseSync(join(profile, 'codryn.sqlite'), { readOnly: true });
  let origin: { requestId: string; projectId: string; chatId: string };
  try {
    const jobs = db.prepare('SELECT * FROM desktop_jobs ORDER BY rowid').all();
    expect(jobs).toHaveLength(1);
    const job = jobs[0];
    expect(job?.state).toBe('finished');
    expect(JSON.parse(String(job?.input_json))).toMatchObject({ mode: 'openai', task });
    expect(JSON.parse(String(job?.result_json))).toMatchObject({ status: 'failed' });
    expect(JSON.parse(String(job?.provider_error_json))).toEqual({ category: 'provider', retryAfterMs: null });
    for (const table of ['tool_calls', 'change_entries', 'verification_records']) {
      expect(db.prepare('SELECT count(*) AS n FROM ' + table + ' WHERE run_id=?').get(String(job?.run_id))?.n).toBe(0);
    }
    origin = { requestId: String(job?.request_id), projectId: String(job?.project_id), chatId: String(job?.chat_id) };
  } finally { db.close(); }
  expect(await fileHashes()).toEqual(baseline);
  expect(await readFile(join(project, '.git', 'index'))).toEqual(index);
  expect(await git(['rev-parse', 'HEAD'])).toBe(head);
  expect(await git(['status', '--porcelain=v1', '-z'])).toBe(status);
  await page.getByRole('button', { name: 'Nastavení', exact: true }).click();
  await page.getByRole('combobox', { name: 'Režim modelu', exact: true }).selectOption('demo');
  await page.getByRole('button', { name: 'Odstranit klíč', exact: true }).click();
  await page.getByText('Klíč není uložen', { exact: false }).waitFor({ timeout: remaining() });
  await page.getByRole('button', { name: 'Zavřít dialog', exact: true }).click();
  await page.getByRole('button', { name: 'Nový pokus', exact: true }).click();
  await page.getByRole('tab', { name: 'Změny', exact: true }).click();
  expect(await page.getByRole('textbox', { name: 'Zadání úkolu' }).inputValue()).toBe(task);
  return { ...origin, simulatedHttpStatus: 503, unchangedAfterFailure: true, syntheticKeyRemoved: true };
}

beforeAll(async () => {
  if (workspaceProbe && (repeat || apiOutage || diagnostic || returnProbeEnabled || visualCapture)) throw new Error('R5_WORKSPACE_PROBE_REQUIRES_SINGLE_CASE');
  if (repeat && diagnostic) throw new Error('R5_PILOT_REPEAT_DIAGNOSTIC_UNSUPPORTED');
  if (apiOutage && (repeat || diagnostic || returnProbeEnabled)) throw new Error('R5_OUTAGE_REQUIRES_SINGLE_UNINSTRUMENTED_CASE');
  if (visualCapture && (repeat || apiOutage || diagnostic || returnProbeEnabled)) throw new Error('R5_VISUAL_REQUIRES_SINGLE_DEMO_CASE');
  if (process.version !== 'v24.19.0') throw new Error('R5_PILOT_REQUIRES_NODE_24_19_0');
  process.env.PATH = dirname(process.execPath) + ';' + (originalPath ?? '');
  temporary = await realpath(await mkdtemp(join(tmpdir(), 'codryn-r5-price-pilot-')));
  project = join(temporary, 'project');
  await cp(join(fixture, 'initial'), project, { recursive: true, errorOnExist: true, force: false });
  await cp(join(fixture, 'standalone', 'package-lock.json'), join(project, 'package-lock.json'));
  const expected = JSON.parse(await readFile(join(fixture, 'baseline-sha256.json'), 'utf8')) as HashMap;
  const metadata = JSON.parse(await readFile(join(fixture, 'standalone', 'metadata.json'), 'utf8')) as { lockSha256: string };
  baseline = { ...expected, 'package-lock.json': metadata.lockSha256 };
  expect(await fileHashes()).toEqual(baseline);
  const gateUrl = pathToFileURL(resolve('scripts/r3-run-gate.mjs')).href;
  const { runGate } = await import(gateUrl) as { runGate: (command: string, args: string[], options: {
    cwd: string; timeoutMs: number; env: NodeJS.ProcessEnv
  }) => Promise<void> };
  try {
    await runGate('npm.cmd', ['ci', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--workspaces=false'], {
      cwd: project, timeoutMs: 120000, env: { NODE_PATH: undefined, NODE_OPTIONS: undefined, npm_config_offline: 'true' }
    });
  } catch (error) {
    terminationUnconfirmed = error instanceof Error && error.message === 'R3_GATE_TERMINATION_UNCONFIRMED';
    throw error;
  }
  await git(['init', '-b', 'main']);
  await git(['config', '--local', 'user.name', 'Codryn R5 Pilot']);
  await git(['config', '--local', 'user.email', 'r5-pilot@invalid.local']);
  await git(['config', '--local', 'core.autocrlf', 'false']);
  await writeFile(join(project, '.git', 'info', 'exclude'), 'node_modules/\ndist/\n');
  await git(['add', '--', ...Object.keys(baseline)]);
  await git(['commit', '-m', 'Frozen price card baseline']);
  await writeFile(join(project, 'user-note.txt'), 'Untracked user work\n', { flag: 'wx' });
  index = await readFile(join(project, '.git', 'index'));
  head = await git(['rev-parse', 'HEAD']);
  status = await git(['status', '--porcelain=v1', '-z']);
  profile = await createR3Profile('r5-price-pilot');
  launchStarted = true;
  desktop = await launchR3Desktop({
    executable: process.env.CODRYN_PACKAGED_EXE ?? 'apps/desktop/out/Codryn-win32-x64/Codryn.exe',
    profileRoot: profile, projectRoot: project
  });
  if (visualCapture) {
    await mkdir(join(profile, 'visual'));
    await desktop.app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1280, 720); });
  }
  if (apiOutage) await desktop.app.evaluate(() => {
    const counters = { intercepted: 0, expectedEndpointOnly: true, postOnly: true };
    Reflect.set(globalThis, 'r5ApiOutageCounters', counters);
    // Fail closed: never delegate to the original fetch, regardless of URL.
    globalThis.fetch = async (input, init) => {
      counters.intercepted++;
      counters.expectedEndpointOnly &&= input === 'https://api.openai.com/v1/responses';
      counters.postOnly &&= init?.method === 'POST';
      return new Response(null, { status: 503 });
    };
  });
  const page = desktop.window;
  if (workspaceProbe) {
    await installWorkspaceProbe(desktop.app, desktop.executable);
    workspaceProbeActive = true;
  }
  if (diagnostic && !lateProbe) {
    try { await installProbe(desktop); }
    catch (error) {
      await writeFile(join(profile, 'price-card-pilot.json'), JSON.stringify({ outcome: 'failed', phase: 'probe', probe: null }));
      throw error;
    }
  }
  await page.getByRole('button', { name: 'Otevřít projekt', exact: true }).click();
  await page.getByRole('textbox', { name: 'Název chatu' }).fill('Cenová kartička');
  await page.getByRole('button', { name: 'Uložit chat', exact: true }).click();
  await page.getByRole('textbox', { name: 'Zadání úkolu' }).waitFor();
}, 180000);

afterAll(async () => {
  let closeFailed = false;
  let closeFailure: unknown;
  try {
    if (desktop) {
      try {
        await finishProbe(); await finishReturnProbe();
        if (workspaceProbeActive) {
          const trace = await finishWorkspaceProbe(desktop.app);
          workspaceProbeActive = false;
          await writeFile(join(profile, 'workspace-queue-trace.json'), JSON.stringify(trace, null, 2));
          expect(trace.overflow).toBe(false);
          expect(trace.records.length).toBeGreaterThan(0);
          expect(trace.records.some(record => typeof record === 'object' && record !== null && 'finishedAt' in record)).toBe(true);
        }
      } finally { await desktop.close(); }
    }
    else if (launchStarted) terminationUnconfirmed = true;
  } catch (error) {
    terminationUnconfirmed = true;
    closeFailed = true;
    closeFailure = error;
  }
  if (originalPath === undefined) delete process.env.PATH; else process.env.PATH = originalPath;
  if (temporary && !terminationUnconfirmed) {
    const target = await realpath(temporary);
    const tempRoot = await realpath(tmpdir());
    const stat = await lstat(target);
    if (dirname(target) !== tempRoot || !/^codryn-r5-price-pilot-[A-Za-z0-9]+$/u.test(target.slice(tempRoot.length + 1))
      || !stat.isDirectory() || stat.isSymbolicLink()) throw new Error('R5_PILOT_CLEANUP_BOUNDARY');
    await rm(target, { recursive: true });
  }
  await writeVisualGallery(!closeFailed);
  if (closeFailed) throw closeFailure;
}, 60000);

for (let attempt = 1; attempt <= total; attempt++) it(`${apiOutage ? 'API outage to demo: ' : ''}price-card ${attempt}/${total}: verifies and returns only agent changes`, async context => {
  if (failed) { context.skip(); return; }
  if (!desktop) { failed = true; throw new Error('R5_PILOT_NOT_STARTED'); }
  const page = desktop.window;
  const start = Date.now(), deadline = start + 240000;
  let phase = 'submit';
  let outcome: 'passed' | 'failed' = 'failed';
  const evidence = repeat ? `price-card-attempt-${attempt}.json` : 'price-card-pilot.json';
  const screenshot = repeat ? `price-card-attempt-${attempt}-failed.png` : 'price-card-pilot-failed.png';
  const timings: Record<string, number> = {};
  let outage: Awaited<ReturnType<typeof simulateOutageAndSelectDemo>> | undefined;
  const remaining = () => {
    const ms = deadline - Date.now();
    if (ms <= 0) throw new Error('R5_PILOT_DEADLINE');
    return ms;
  };
  const mark = (name: string) => { timings[name] = Date.now() - start; };
  try {
    if (apiOutage) { phase = 'api-outage'; outage = await simulateOutageAndSelectDemo(remaining); mark('outageMs'); }
    await page.getByRole('textbox', { name: 'Zadání úkolu' }).fill(task, { timeout: remaining() });
    await page.getByRole('button', { name: 'Odeslat úkol' }).click({ timeout: remaining() });
    if (apiOutage) await page.locator('[aria-label="Vysvětlení výsledku"]').waitFor({ state: 'hidden', timeout: remaining() });
    if (lateProbe) {
      phase = 'probe';
      await waitForQuery(remaining);
      mark('queryPersistedMs');
      await installProbe(desktop);
      mark('probeInstalledMs');
    }
    phase = 'question';
    const question = page.locator('[aria-label="Upřesňující otázka"]');
    const terminal = page.locator('[aria-label="Vysvětlení výsledku"]');
    await question.or(terminal).first().waitFor({ timeout: remaining() });
    await finishProbe();
    if (diagnostic && !probe) throw new Error('R5_PROBE_EMPTY');
    if (await terminal.isVisible()) throw new Error('R5_PILOT_TERMINAL_BEFORE_QUESTION');
    await captureVisual('01-question.png', '1. Upřesňující otázka a volba zaokrouhlení', question);
    await question.getByRole('radio', { name: 'Na celé Kč', exact: true }).check({ timeout: remaining() });
    await question.getByRole('button', { name: 'Odpovědět', exact: true }).click({ timeout: remaining() });
    await question.waitFor({ state: 'hidden', timeout: remaining() });
    mark('answeredMs');
    for (const [label, name] of [
      ['Ověřit typy cenové kartičky.', 'typePermission'],
      ['Ověřit testy cenové kartičky.', 'testPermission']
    ] as const) {
      phase = name;
      const permission = page.locator('section.permission').filter({ hasText: label });
      await permission.getByRole('button', { name: 'Povolit jednou', exact: true }).or(terminal).first().waitFor({ timeout: remaining() });
      if (await terminal.isVisible()) throw new Error('R5_PILOT_TERMINAL_BEFORE_PERMISSION');
      await captureVisual(name === 'typePermission' ? '02-typecheck-permission.png' : '03-test-permission.png',
        name === 'typePermission' ? '2. Samostatné oprávnění kontroly typů' : '3. Samostatné oprávnění testů', permission);
      await permission.getByRole('button', { name: 'Povolit jednou', exact: true }).click({ timeout: remaining() });
      await permission.waitFor({ state: 'hidden', timeout: remaining() });
      mark(name);
    }
    phase = 'verify';
    await page.getByRole('tab', { name: 'Změny', exact: true }).click({ timeout: remaining() });
    await page.locator('[data-verification="verified"]').waitFor({ timeout: remaining() });
    await expect.poll(() => page.getByRole('button', { name: 'Vrátit celou sadu', exact: true }).isEnabled(),
      { timeout: remaining() }).toBe(true);
    mark('verifiedMs');
    const changed = await fileHashes();
    expect(Object.keys(baseline).filter(path => changed[path] !== baseline[path]).sort()).toEqual([...paths].sort());
    for (const path of paths) await page.getByRole('heading', { name: path + ' · změněno', exact: true }).waitFor({ timeout: remaining() });
    expect((await git(['diff', '--name-only', '-z'])).split('\0').filter(Boolean).sort()).toEqual([...paths].sort());

    phase = 'audit';
    const db = new DatabaseSync(join(profile, 'codryn.sqlite'), { readOnly: true });
    let audit: Record<string, unknown>;
    try {
      const job = db.prepare('SELECT * FROM desktop_jobs ORDER BY rowid DESC LIMIT 1').get();
      expect(job?.state).toBe('finished');
      expect(JSON.parse(String(job?.input_json))).toMatchObject({ mode: 'demo', task, maxSteps: 16 });
      expect(JSON.parse(String(job?.result_json))).toMatchObject({ status: 'completed', verification: { status: 'verified' } });
      if (outage) expect(job).toMatchObject({ retry_of_request_id: outage.requestId, project_id: outage.projectId, chat_id: outage.chatId });
      const run = String(job?.run_id);
      const tools = db.prepare("SELECT tool_id,state FROM tool_calls WHERE run_id=? AND tool_id<>'change.revert' ORDER BY rowid").all(run);
      const fallback = tools[3]?.tool_id === 'text.search';
      expect(tools.map(row => row.tool_id)).toEqual([
        'file.read', 'file.read', 'typescript.query', ...(fallback ? ['text.search'] : []), 'file.read', 'file.patch', 'file.read', 'file.patch',
        'file.read', 'file.patch', 'file.read', 'file.patch', 'command.run', 'command.run'
      ]);
      expect(tools.every(row => row.state === 'succeeded')).toBe(true);
      const questions = db.prepare('SELECT status,answer_json,resume_state FROM r4_questions WHERE run_id=?').all(run);
      expect(questions).toHaveLength(1);
      expect(questions[0]).toMatchObject({ status: 'answered', resume_state: 'claimed' });
      expect(JSON.parse(String(questions[0]?.answer_json))).toEqual({ kind: 'option', optionId: 'whole' });
      const permissions = db.prepare('SELECT p.state,p.claimed FROM permission_requests p JOIN tool_calls t ON t.call_id=p.call_id WHERE t.run_id=?').all(run);
      expect(permissions).toHaveLength(2);
      expect(permissions.every(row => row.state === 'allowed_once' && row.claimed === 1)).toBe(true);
      const records = db.prepare('SELECT record_json FROM verification_records WHERE run_id=? ORDER BY rowid').all(run)
        .map(row => verificationRecordSchema.parse(JSON.parse(String(row.record_json))));
      expect(records.map(record => record.kind)).toEqual(['typecheck', 'test']);
      expect(records.every(record => record.result === 'passed' && !record.stale && record.exitCode === 0)).toBe(true);
      const workspace = db.prepare('SELECT w.revision FROM workspaces w JOIN desktop_jobs j ON j.project_id=w.id WHERE j.run_id=?').get(run);
      expect(records.every(record => record.revision === workspace?.revision)).toBe(true);
      const entries = db.prepare("SELECT path FROM change_entries WHERE run_id=? AND kind='patch' ORDER BY sequence").all(run);
      expect(entries.map(row => row.path).sort()).toEqual([...paths].sort());
      audit = { run, tools: tools.map(row => row.tool_id), question: 'answered/claimed/whole', permissions: 2,
        checks: records.map(record => ({ kind: record.kind, revision: record.revision, result: record.result })) };
    } finally { db.close(); }

    if (visualCapture) {
      await captureVisual('04-verified-diff.png', '4. Aktuální ověření a změny tohoto běhu', page.locator('.detail [data-verification="verified"]'));
      await page.getByRole('tab', { name: 'Aktivita', exact: true }).click();
      const commands = page.locator('.detail section').filter({ has: page.getByRole('heading', { name: 'Příkazy', exact: true }) });
      const lastCommand = commands.locator('details').last();
      if (await lastCommand.getAttribute('open') === null) await lastCommand.locator('summary').click();
      await captureVisual('05-test-result.png', '5. Skutečný výsledek testovacího příkazu', lastCommand.locator('summary'));
      await captureVisual('06-activity.png', '6. Události a průběh běhu', page.getByRole('heading', { name: 'Průběh běhu', exact: true }));
      await page.getByRole('tab', { name: 'Změny', exact: true }).click();
    }

    phase = 'return';
    if (returnProbeEnabled) await installReturnProbe(desktop);
    await page.getByRole('button', { name: 'Vrátit celou sadu', exact: true }).click({ timeout: remaining() });
    await page.getByRole('button', { name: 'Potvrdit návrat', exact: true }).click({ timeout: remaining() });
    const dialog = page.getByRole('dialog');
    await Promise.race([
      dialog.waitFor({ state: 'hidden', timeout: remaining() }),
      dialog.locator('p.error').waitFor({ state: 'visible', timeout: remaining() }).then(() => {
        throw new Error('R5_PILOT_RETURN_REJECTED');
      })
    ]);
    await Promise.race([
      Promise.all(paths.map(path => page.getByRole('heading', { name: path + ' · vráceno', exact: true })
        .waitFor({ timeout: remaining() }))),
      page.locator('.detail [role="alert"]').waitFor({ state: 'visible', timeout: remaining() }).then(() => {
        throw new Error('R5_PILOT_RETURN_DETAIL_UNAVAILABLE');
      })
    ]);
    mark('returnedMs');
    phase = 'baseline';
    expect(await fileHashes()).toEqual(baseline);
    expect(await readFile(join(project, '.git', 'index'))).toEqual(index);
    expect(await git(['rev-parse', 'HEAD'])).toBe(head);
    expect(await git(['status', '--porcelain=v1', '-z'])).toBe(status);
    expect(await readFile(join(project, 'user-note.txt'), 'utf8')).toBe('Untracked user work\n');
    const returned = new DatabaseSync(join(profile, 'codryn.sqlite'), { readOnly: true });
    try {
      const set = returned.prepare('SELECT state FROM change_sets WHERE run_id=?').get(String(audit.run));
      expect(set?.state).toBe('reverted');
      const reversals = returned.prepare("SELECT path,after_hash FROM change_entries WHERE run_id=? AND kind='revert'").all(String(audit.run));
      expect(reversals.map(row => row.path).sort()).toEqual([...paths].sort());
      expect(reversals.every(row => typeof row.path === 'string' && row.after_hash === baseline[row.path])).toBe(true);
      const unknown = returned.prepare("SELECT count(*) AS n FROM mutation_intents m JOIN change_entries e ON e.id=m.entry_id WHERE e.run_id=? AND m.state<>'applied'").get(String(audit.run));
      expect(unknown?.n).toBe(0);
    } finally { returned.close(); }
    if (visualCapture) {
      const currentVerification = page.locator('.detail [data-verification]:not([data-verification="verified"])');
      await currentVerification.waitFor({ timeout: remaining() });
      await captureVisual('07-returned.png', '7. Vrácené změny; původní bajty a Git index ověřeny', currentVerification);
      expect(visualFrames).toHaveLength(7);
    }
    if (apiOutage) expect(await outageCounters()).toEqual({ intercepted: 1, expectedEndpointOnly: true, postOnly: true });
    await finishReturnProbe();
    await writeFile(join(profile, evidence), JSON.stringify({
      attempt, total, outcome: 'passed', phase, durationMs: Date.now() - start, timings, audit,
      returnedToBaseline: true, ...(diagnostic ? { probe } : {}), ...(returnProbeEnabled ? { returnProbe } : {}),
      ...(outage ? { outage: { ...outage, providerRequestsIntercepted: 1, forwardedProviderRequests: 0, fallbackProviderRequests: 0 } } : {}),
      ...(visualCapture ? { visualFrames } : {})
    }, null, 2));
    outcome = 'passed';
  } catch (error) {
    failed = true;
    await finishProbe();
    await finishReturnProbe();
    await page.screenshot({ path: join(profile, screenshot), timeout: 5000 }).catch(() => undefined);
    await writeFile(join(profile, evidence), JSON.stringify({
      attempt, total, outcome: 'failed', phase, durationMs: Date.now() - start, timings, ...(diagnostic ? { probe } : {}), ...(returnProbeEnabled ? { returnProbe } : {}),
      ...(apiOutage ? { outage, counters: await outageCounters() } : {})
    }, null, 2));
    throw error;
  } finally {
    console.info(JSON.stringify({ attempt, total, phase, outcome, durationMs: Date.now() - start }));
  }
}, 240000);
