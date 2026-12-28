import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, lstat, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { verificationRecordSchema } from '@codryn/shared';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { gitFixtureEnvironment } from '../support/src/r2-project.js';
import { createR3Profile, launchR3Desktop } from '../support/src/r3-desktop.js';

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

async function fileHashes(): Promise<HashMap> {
  const hashes: HashMap = {};
  for (const path of Object.keys(baseline)) hashes[path] = hash(await readFile(join(project, path)));
  return hashes;
}

beforeAll(async () => {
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
  const page = desktop.window;
  await page.getByRole('button', { name: 'Otevřít projekt', exact: true }).click();
  await page.getByRole('textbox', { name: 'Název chatu' }).fill('Cenová kartička');
  await page.getByRole('button', { name: 'Uložit chat', exact: true }).click();
  await page.getByRole('textbox', { name: 'Zadání úkolu' }).waitFor();
}, 180000);

afterAll(async () => {
  let closeFailed = false;
  let closeFailure: unknown;
  try {
    if (desktop) await desktop.close();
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
  if (closeFailed) throw closeFailure;
}, 60000);

it('runs one real price-card demo, verifies it and returns only agent changes', async () => {
  if (!desktop) throw new Error('R5_PILOT_NOT_STARTED');
  const page = desktop.window;
  const start = Date.now(), deadline = start + 240000;
  let phase = 'submit';
  const timings: Record<string, number> = {};
  const remaining = () => {
    const ms = deadline - Date.now();
    if (ms <= 0) throw new Error('R5_PILOT_DEADLINE');
    return ms;
  };
  const mark = (name: string) => { timings[name] = Date.now() - start; };
  try {
    await page.getByRole('textbox', { name: 'Zadání úkolu' }).fill(task, { timeout: remaining() });
    await page.getByRole('button', { name: 'Odeslat úkol' }).click({ timeout: remaining() });
    phase = 'question';
    const question = page.locator('[aria-label="Upřesňující otázka"]');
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
      const run = String(job?.run_id);
      const tools = db.prepare("SELECT tool_id,state FROM tool_calls WHERE run_id=? AND tool_id<>'change.revert' ORDER BY rowid").all(run);
      expect(tools.map(row => row.tool_id)).toEqual([
        'file.read', 'file.read', 'typescript.query', 'file.read', 'file.patch', 'file.read', 'file.patch',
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

    phase = 'return';
    await page.getByRole('button', { name: 'Vrátit celou sadu', exact: true }).click({ timeout: remaining() });
    await page.getByRole('button', { name: 'Potvrdit návrat', exact: true }).click({ timeout: remaining() });
    await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: remaining() });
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
    await writeFile(join(profile, 'price-card-pilot.json'), JSON.stringify({ outcome: 'passed', timings, audit, returnedToBaseline: true }, null, 2));
  } catch (error) {
    await page.screenshot({ path: join(profile, 'price-card-pilot-failed.png'), timeout: 5000 }).catch(() => undefined);
    await writeFile(join(profile, 'price-card-pilot.json'), JSON.stringify({ outcome: 'failed', phase, timings }, null, 2));
    throw error;
  }
}, 240000);
