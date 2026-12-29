import { verifyBuild } from './r3-build-identity.mjs';
import { runGate } from './r3-run-gate.mjs';
import { planDesktopPhases } from './r3-desktop-plan.mjs';
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

async function desktopFiles(directory = 'tests/desktop') {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('R3_DESKTOP_PLAN_INVALID');
    if (entry.isDirectory()) files.push(...await desktopFiles(file));
    else if (/\.test\.[cm]?[jt]sx?$/u.test(file)) files.push(file.replaceAll('\\','/'));
  }
  return files;
}

export async function verifyR3Desktop() {
  const build = await verifyBuild();
  const groups = planDesktopPhases(await desktopFiles());
  const phases = groups.flatMap(group => group.files.map(file => ({
    id:file.slice(file.lastIndexOf('/')+1).replace('.test.ts',''), release:group.id,
    files:[file], timeoutMs:group.timeoutMs
  })));
  const totalTimeoutMs = 1500000, deadline = Date.now()+totalTimeoutMs;
  const root = resolve('.r3-artifacts');
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(join(root, 'desktop-gate-'));
  const results = [];
  for (const phase of phases) {
    if (Date.now() >= deadline) { results.push({id:phase.id,files:phase.files,passed:false,code:'R3_DESKTOP_TOTAL_TIMEOUT'}); break; }
    if (JSON.stringify(await verifyBuild()) !== JSON.stringify(build)) throw new Error('R3_BUILD_STALE');
    const reportFile = join(directory, `${phase.id}.json`), startedAt = Date.now();
    const timeoutMs = Math.min(phase.timeoutMs,deadline-Date.now());
    let code = null;
    try {
      await runGate(process.execPath, ['node_modules/vitest/vitest.mjs','run','--project','desktop-e2e',
        ...phase.files,'--maxWorkers=1','--no-file-parallelism','--bail=1','--reporter=default','--reporter=json',`--outputFile=${reportFile}`],
      { timeoutMs, env: { CODRYN_DESKTOP_E2E:'1', CODRYN_PACKAGED_EXE:build.executable, ELECTRON_RUN_AS_NODE:undefined,
        CODRYN_R5_REPEAT:undefined, CODRYN_R5_API_OUTAGE:undefined, CODRYN_R5_SCREENSHOTS:undefined, CODRYN_R5_WORKSPACE_PROBE:undefined, CODRYN_R5_DIAGNOSTIC:undefined,
        CODRYN_R5_DIAGNOSTIC_LATE:undefined, CODRYN_R5_RETURN_PROBE:undefined } });
    } catch (error) { code = error instanceof Error && /^R3_[A-Z0-9_]+$/u.test(error.message) ? error.message : 'R3_DESKTOP_INVOCATION_FAILED'; }
    const result = { id:phase.id, release:phase.release, files:phase.files, timeoutMs, durationMs:Date.now()-startedAt, passed:false, code };
    const raw = await readFile(reportFile).catch(() => null);
    try {
      if (raw === null) throw new Error('missing');
      const report = JSON.parse(raw);
      const actual = report.testResults.map(file => relative(process.cwd(),file.name).replaceAll('\\','/')).sort();
      const complete = JSON.stringify(actual) === JSON.stringify(phase.files)
        && report.success === true && report.numFailedTests === 0 && report.numPendingTests === 0 && report.numPassedTests > 0;
      result.reportHash = createHash('sha256').update(raw).digest('hex');
      result.counts = { passed:report.numPassedTests, failed:report.numFailedTests, skipped:report.numPendingTests, total:report.numTotalTests };
      result.passed = code === null && complete;
      if (!complete) result.code ??= 'R3_DESKTOP_REPORT_INCOMPLETE';
    } catch { result.code ??= 'R3_DESKTOP_REPORT_INVALID'; }
    if (JSON.stringify(await verifyBuild()) !== JSON.stringify(build)) { result.passed=false; result.code='R3_BUILD_STALE'; }
    results.push(result);
    // A timed-out process tree has an unproven end; no later phase starts.
    if (!result.passed) break;
  }
  const passed = results.length === phases.length && results.every(result => result.passed);
  const filename = join(directory, 'report.json');
  await writeFile(filename, JSON.stringify({ schemaVersion:1, scope:groups.some(group=>group.id==='r5')?'complete-desktop-r3-r4-r5':'complete-desktop-r3-r4', passed,totalTimeoutMs,
    verificationScriptHash:createHash('sha256').update(await readFile(fileURLToPath(import.meta.url))).digest('hex'),
    build:{sourceHash:build.sourceHash,asarHash:build.asarHash,exeHash:build.exeHash}, results },null,2)+'\n',{flag:'wx'});
  console.log(filename);
  if (!passed) throw new Error('R3_DESKTOP_PHASE_FAILED');
  return filename;
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '')).href) await verifyR3Desktop();
