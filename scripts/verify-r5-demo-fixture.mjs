import { createHash, randomUUID } from 'node:crypto';
import { cp, mkdir, readFile, readdir, realpath, lstat, rm, writeFile } from 'node:fs/promises';
import { runGate } from './r3-run-gate.mjs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

// No user-supplied path, shell, install command or arbitrary project is accepted.
assert.equal(process.argv.length, 2, 'This verifier accepts no arguments');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = join(root, 'tests/support/fixtures/r5-price-card');
const artifacts = join(root, '.r3-artifacts');
const reportPath = join(root, 'docs/evals/r5-demo-preparation-2026-12-26.json');
const checks = [];
const report = { schemaVersion: 1, scenario: 'r5-price-card-v1', status: 'RUNNING', checks,
  dependencySource: 'existing worktree node_modules', standaloneCleanWindowsNpmCi: 'PENDING',
  codrynLiveFakeE2E: 'PENDING', paidRequests: 0, nodeVersion: process.version };
let work;
let ownedCanonical;
async function plainTree(path) {
  const stat = await lstat(path);
  assert.ok(!stat.isSymbolicLink(), 'Reparse/symlink input rejected');
  if (stat.isDirectory()) for (const name of await readdir(path)) await plainTree(join(path, name));
}
async function hashes(path, prefix = '') {
  const result = {};
  for (const item of await readdir(path, { withFileTypes: true })) {
    if (item.name === 'dist' || item.name === 'node_modules') continue;
    const relative = prefix + item.name;
    if (item.isDirectory()) Object.assign(result, await hashes(join(path, item.name), relative + '/'));
    else { assert.ok(item.isFile(), 'Only regular fixture files allowed'); result[relative] = createHash('sha256').update(await readFile(join(path, item.name))).digest('hex'); }
  }
  return Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b)));
}
const sameHashes = (actual, expected) => assert.deepEqual(actual, Object.fromEntries(Object.entries(expected).sort(([a], [b]) => a.localeCompare(b))));
let terminationUnconfirmed = false;
async function run(label, bin, args) {
  const started = Date.now();
  try {
    await runGate(process.execPath, [join(root, 'node_modules', bin), ...args], {
      cwd: ownedCanonical, timeoutMs: 60000, env: { CI: '1' }
    });
    checks.push({ name: label, status: 'PASS', durationMs: Date.now() - started });
  } catch (error) {
    const code = error instanceof Error && /^R3_GATE_(?:TIMEOUT|TERMINATION_UNCONFIRMED|EXIT_(?:null|[0-9]+))$/.test(error.message)
      ? error.message : 'PROCESS_ERROR';
    if (code === 'R3_GATE_TERMINATION_UNCONFIRMED') terminationUnconfirmed = true;
    checks.push({ name: label, status: terminationUnconfirmed ? 'INCONCLUSIVE' : 'FAIL', durationMs: Date.now() - started, errorCode: code });
    throw error;
  }
}
async function validate(label) {
  await run(`${label}:types`, 'typescript/bin/tsc', ['--noEmit', '--project', 'tsconfig.json']);
  await run(`${label}:tests`, 'vitest/vitest.mjs', ['run', '--config', 'vitest.config.ts']);
  await run(`${label}:build`, 'vite/bin/vite.js', ['build']);
}
try {
  await plainTree(fixture);
  const expected = JSON.parse(await readFile(join(fixture, 'baseline-sha256.json'), 'utf8'));
  const scenario = JSON.parse(await readFile(join(fixture, 'scenario.json'), 'utf8'));
  const allowed = ['src/PriceCard.tsx', 'src/price.ts', 'src/price.test.ts', 'src/PriceCard.test.tsx'];
  assert.deepEqual(scenario.allowedChanges, allowed);
  sameHashes(await hashes(join(fixture, 'initial')), expected);
  checks.push({ name: 'frozen-baseline', status: 'PASS' });
  await mkdir(artifacts, { recursive: true });
  assert.ok(!(await lstat(artifacts)).isSymbolicLink());
  assert.equal(await realpath(artifacts), join(await realpath(root), '.r3-artifacts'));
  work = join(artifacts, `r5-demo-preparation-${randomUUID()}`);
  await mkdir(work);
  ownedCanonical = await realpath(work);
  assert.ok(ownedCanonical.startsWith((await realpath(artifacts)) + sep));
  for (const name of await readdir(join(fixture, 'initial'))) {
    await cp(join(fixture, 'initial', name), join(work, name), { recursive: true, force: false, errorOnExist: true });
  }
  await validate('baseline');
  const manual = join(work, 'author-note.txt');
  const manualContent = 'Ručně přidaná poznámka mimo agentní sadu.\n';
  await writeFile(manual, manualContent, { flag: 'wx' });
  const ref = await hashes(join(fixture, 'reference'));
  assert.deepEqual(Object.keys(ref).sort(), [...allowed].sort());
  for (const path of allowed) await cp(join(fixture, 'reference', path), join(work, path));
  const patched = await hashes(work);
  const changed = Object.keys(expected).filter((path) => patched[path] !== expected[path]).sort();
  assert.deepEqual(changed, [...allowed].sort());
  assert.deepEqual(Object.keys(patched).filter((path) => !(path in expected)), ['author-note.txt']);
  checks.push({ name: 'reference-diff-four-allowed-paths', status: 'PASS', changedPaths: changed });
  await validate('reference');
  await cp(join(fixture, 'oracle/acceptance.test.tsx'), join(work, 'src/acceptance.test.tsx'));
  await run('independent-acceptance-oracle', 'vitest/vitest.mjs', ['run', '--config', 'vitest.config.ts', 'src/acceptance.test.tsx']);
  await rm(join(work, 'src/acceptance.test.tsx'));
  for (const path of allowed) await cp(join(fixture, 'initial', path), join(work, path));
  assert.equal(await readFile(manual, 'utf8'), manualContent);
  const restored = await hashes(work);
  delete restored['author-note.txt'];
  sameHashes(restored, expected);
  checks.push({ name: 'script-restore-baseline-and-preserve-manual-file', status: 'PASS' });
  report.status = 'PASS';
} catch {
  report.status = terminationUnconfirmed ? 'INCONCLUSIVE' : 'FAIL';
  checks.push({ name: 'verification-incomplete', status: 'FAIL' });
  process.exitCode = 1;
} finally {
  // Delete only the exact newly created canonical directory, never an input path.
  if (terminationUnconfirmed) {
    checks.push({ name: 'own-copy-cleanup', status: 'INCONCLUSIVE', reason: 'termination-unconfirmed-copy-preserved' });
  } else if (ownedCanonical && work) {
    try {
      assert.equal(await realpath(work), ownedCanonical);
      assert.ok(dirname(work) === artifacts && work.startsWith(join(artifacts, 'r5-demo-preparation-')));
      await plainTree(work);
      await rm(work, { recursive: true, force: false });
      checks.push({ name: 'own-copy-cleanup', status: 'PASS' });
    } catch { report.status = 'FAIL'; process.exitCode = 1; checks.push({ name: 'own-copy-cleanup', status: 'FAIL' }); }
  }
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ status: report.status, checks: checks.length, report: 'docs/evals/r5-demo-preparation-2026-12-26.json' }));
}
