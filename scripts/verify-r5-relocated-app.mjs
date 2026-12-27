import { cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { fileHash, verifyBuild } from './r3-build-identity.mjs';
import { runGate } from './r3-run-gate.mjs';

// Standalone package diagnostic, deliberately NOT clean-user/OS acceptance.
const prefix = 'codryn-r5-relocated-';
const pinnedNode = 'C:/Users/andre/AppData/Local/Author Software/nvm/installs/v24.19.0/node.exe';
const critical = [
  'Codryn.exe', 'resources/app.asar',
  'resources/app.asar.unpacked/.webpack/main/repo-map-worker.js',
  'resources/app.asar.unpacked/.webpack/main/typescript-query-worker.js',
  'resources/typescript/bin/tsc', 'resources/typescript/lib/lib.d.ts',
  'resources/process/emit-output.ps1', 'resources/process/exit-nonzero.ps1',
  'resources/process/spawn-child-tree.ps1', 'resources/process/large-output.ps1',
  'resources/r2-project/sum.mjs', 'resources/r2-project/sum.test.mjs',
  'resources/instrument-sans-license.txt'
];
function requireThat(value, code) { if (!value) throw new Error(code); }
function inside(root, file) {
  const rel = relative(root.toLowerCase(), file.toLowerCase());
  return rel !== '' && !rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel);
}
async function plainCanonical(file, directory) {
  const absolute = resolve(file), actual = await realpath(absolute), info = await lstat(absolute);
  requireThat(actual.toLowerCase() === absolute.toLowerCase() && !info.isSymbolicLink() &&
    (directory ? info.isDirectory() : info.isFile()), 'R5_PATH_ALIAS_OR_TYPE');
  return actual;
}
async function outsideDevelopment(root, repository) {
  requireThat(!inside(repository, root) && root.toLowerCase() !== repository.toLowerCase(), 'R5_RELOCATION_INSIDE_REPOSITORY');
  let current = root;
  for (;;) {
    requireThat(!['node_modules', 'worktrees'].includes(current.split(/[\\/]/).at(-1).toLowerCase()), 'R5_DEVELOPMENT_ANCESTOR');
    const entries = await readdir(current);
    requireThat(!entries.some(name => name.toLowerCase() === '.git'), 'R5_GIT_ANCESTOR');
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
}
async function treeManifest(root) {
  const result = [];
  async function walk(directory) {
    for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = join(directory, entry.name), info = await lstat(file);
      requireThat(!info.isSymbolicLink(), 'R5_PACKAGE_LINK');
      if (info.isDirectory()) await walk(file);
      else {
        requireThat(info.isFile(), 'R5_PACKAGE_SPECIAL_FILE');
        result.push({ file: relative(root, file).replaceAll('\\', '/'), bytes: info.size, sha256: await fileHash(file) });
      }
    }
  }
  await walk(root);
  for (const file of critical) requireThat(result.some(entry => entry.file === file), 'R5_CRITICAL_ASSET_MISSING');
  // Webpack emits native assets with content-hashed filenames. Require bytes
  // matching current source assets, rather than assuming original names.
  for (const name of ['filesystem/windows-guarded-worker.ps1', 'filesystem/windows-guard-native.cs', 'process/r2-command-worker.ps1', 'process/r2-command-job.cs', 'process/r3-command-recovery.ps1']) {
    const expectedHash = await fileHash(resolve('backend/infrastructure/src', name));
    requireThat(result.some(entry => entry.file.startsWith('resources/app.asar.unpacked/') && entry.sha256 === expectedHash), 'R5_NATIVE_ASSET_MISSING');
  }
  return result;
}
function same(a, b, code) { requireThat(JSON.stringify(a) === JSON.stringify(b), code); }
async function json(file) { return JSON.parse(await readFile(file, 'utf8')); }

export async function verifyRelocatedApp({ gitExecutable, reportFile }) {
  requireThat(process.platform === 'win32' && process.version === 'v24.19.0', 'R5_WINDOWS_NODE_REQUIRED');
  const repository = await plainCanonical(process.cwd(), true);
  // Must fail before copy/launch when production or lockfile no longer matches package.
  const build = await verifyBuild();
  const node = await plainCanonical(pinnedNode, false), git = await plainCanonical(gitExecutable, false);
  requireThat(node.toLowerCase() === (await realpath(process.execPath)).toLowerCase(), 'R5_PINNED_NODE_REQUIRED');
  requireThat(git.split(/[\\/]/).at(-1).toLowerCase() === 'git.exe' && !inside(repository, git) && !inside(repository, node), 'R5_EXTERNAL_PREREQUISITE_REQUIRED');
  const windows = await plainCanonical(process.env.SystemRoot ?? 'C:/Windows', true);
  const system = join(windows, 'System32');
  const temp = await plainCanonical(tmpdir(), true);
  await outsideDevelopment(temp, repository);
  const source = dirname(build.executable), manifest = await treeManifest(source);
  const owned = await plainCanonical(await mkdtemp(join(temp, prefix)), true);
  requireThat(inside(temp, owned) && owned.split(/[\\/]/).at(-1).startsWith(prefix), 'R5_OWN_TEMP_BOUNDARY');
  await outsideDevelopment(owned, repository);
  const app = join(owned, 'app'), evidence = join(owned, 'evidence');
  await mkdir(evidence);
  const report = {
    schemaVersion: 1, status: 'running',
    build: { ...build, executable: relative(repository, build.executable).replaceAll('\\', '/') },
    evidenceLocation: '<owned-probe>/evidence',
    scope: 'relocated-package-fresh-application-profile-existing-Windows-user',
    cleanWindowsOsVerified: false, cleanWindowsUserVerified: false, acO101Passed: false,
    prerequisites: { node: { executable: '<provided-node-dir>/node.exe', sha256: await fileHash(node), version: process.version, requiredVersion: '24.19.0', physicalCanonicalPathVerified: true }, git: { executable: '<provided-git-dir>/git.exe', sha256: await fileHash(git), version: null, versionEvidence: 'pending-r0', physicalCanonicalPathVerified: true } },
    manifestFiles: manifest.length, phases: [], artifactsPreserved: true,
    limitations: ['No installer, registry, uninstall, GUI/onboarding, clean Windows account or OS proof.', 'R3 uses bundled reference sum demo; R5 price-card demo and independent lockfile remain separate.']
  };
  const save = async () => {
    await writeFile(join(evidence, 'summary.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    await writeFile(reportFile, `${JSON.stringify(report, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  };
  let failure;
  try {
    await cp(source, app, { recursive: true, errorOnExist: true, force: false, dereference: false });
    same(await treeManifest(app), manifest, 'R5_COPY_MANIFEST_MISMATCH');
    await writeFile(join(evidence, 'package-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    const ownUser = join(owned, 'user'), artifacts = join(owned, '.r3-artifacts');
    const directories = { APPDATA: join(ownUser, 'AppData', 'Roaming'), LOCALAPPDATA: join(ownUser, 'AppData', 'Local'), TEMP: join(ownUser, 'Temp'), TMP: join(ownUser, 'Temp'), USERPROFILE: ownUser };
    for (const directory of [...Object.values(directories), artifacts]) await mkdir(directory, { recursive: true });
    const allowed = { SystemRoot: windows, WINDIR: windows, ComSpec: join(system, 'cmd.exe'), ...directories,
      PATH: [dirname(node), dirname(git), system, windows, join(system, 'WindowsPowerShell', 'v1.0'), join(system, 'Wbem')].join(';'),
      GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: 'NUL', GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' };
    // runGate merges env: explicitly remove every inherited variable, including
    // NODE_PATH/NODE_OPTIONS/ELECTRON_RUN_AS_NODE, model keys and Git overrides.
    const env = { ...Object.fromEntries(Object.keys(process.env).map(key => [key, undefined])), ...allowed };
    report.environment = { inheritedVariablesRemoved: true, pathEntries: ['<provided-node-dir>', '<provided-git-dir>', '<system32>', '<windows>', '<system32>/WindowsPowerShell/v1.0', '<system32>/Wbem'], profileRoot: '<owned-probe>/user', profileRedirected: true, gitConfiguration: { system: 'disabled', global: 'NUL', requiresR0EnvironmentForwardingFix: true } };
    const deadline = performance.now() + 140_000;
    for (const phase of ['r0', 'workflow-non-git']) {
      const profile = await plainCanonical(await mkdtemp(join(artifacts, `${phase}-`)), true);
      const isR0 = phase === 'r0', cap = isR0 ? 60_000 : 70_000;
      requireThat(deadline - performance.now() >= cap, 'R5_TOTAL_DEADLINE');
      const started = performance.now();
      await runGate(join(app, 'Codryn.exe'), isR0
        ? ['--r0-smoke', `--r0-user-data-dir=${profile}`]
        : ['--r3-smoke', '--r3-phase=workflow-non-git', `--r3-user-data-dir=${profile}`],
      { cwd: owned, timeoutMs: cap, env });
      const result = await json(join(profile, isR0 ? 'r0-report.json' : 'r3-workflow-non-git.json'));
      if (isR0) {
        const gitVersion = result.checks?.find(check => check.checkId === 'git.version')?.evidence?.version;
        requireThat(typeof gitVersion === 'string' && /^git version \d+\.\d+(?:\.[\w.-]+)*$/.test(gitVersion), 'R5_GIT_VERSION_EVIDENCE_INVALID');
        report.prerequisites.git.version = gitVersion;
        report.prerequisites.git.versionEvidence = 'r0-git-version';
        requireThat(result.schemaVersion === 1 && result.overallStatus === 'passed' && result.checks?.length === 11 && result.checks.every(check => check.status === 'pass'), 'R5_R0_REPORT_INVALID');
        requireThat((await lstat(join(profile, 'codryn.sqlite'))).isFile() && (await lstat(join(profile, 'logs', 'codryn.log.jsonl'))).isFile(), 'R5_R0_ARTIFACT_MISSING');
        requireThat((await readdir(join(profile, 'backups'))).some(name => name.endsWith('.sqlite')), 'R5_R0_BACKUP_MISSING');
      } else requireThat(result.schemaVersion === 1 && result.phase === phase && result.buildHash === build.asarHash && result.passed === true && result.workflowPassed === true && result.noPlaintextPassed === true && result.runtime?.platform === 'win32', 'R5_R3_REPORT_INVALID');
      // Preserve only established synthetic smoke reports in evidence, never logs,
      // keys, arbitrary stdout/stderr or host profile contents.
      await writeFile(join(evidence, `${phase}.json`), `${JSON.stringify(result, null, 2)}\n`, 'utf8');
      report.phases.push({ phase, status: 'passed', elapsedMs: Math.round(performance.now() - started), limitMs: cap });
    }
    report.status = 'passed';
  } catch (error) {
    failure = error;
    const code = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message) ? error.message : 'R5_RELOCATION_FAILED';
    report.status = code === 'R3_GATE_TERMINATION_UNCONFIRMED' ? 'inconclusive' : 'failed';
    report.failureCode = code;
  } finally {
    try {
      same(await verifyBuild(), build, 'R5_SOURCE_BUILD_CHANGED');
      same(await treeManifest(source), manifest, 'R5_SOURCE_PACKAGE_CHANGED');
      same(await treeManifest(app), manifest, 'R5_RELOCATED_PACKAGE_CHANGED');
      report.identityAfter = 'passed';
    } catch (error) {
      report.identityAfter = 'failed'; report.status = 'inconclusive'; failure ??= error;
    }
    // Keep own TEMP artifacts on every result. No deletion while a tree's
    // termination may be unconfirmed; no broad process enumeration or killing.
    await save();
  }
  console.log(`Relocated app evidence: ${join(evidence, 'summary.json')}`);
  if (failure) throw new Error(report.failureCode ?? 'R5_IDENTITY_CHANGED');
  return report;
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '')).href) {
  const args = process.argv.slice(2);
  requireThat(args.length === 5 && args[0] === '--run' && args[1] === '--git-executable' && args[3] === '--report', 'R5_USAGE_EXPECTED_RUN_GIT_REPORT');
  requireThat(isAbsolute(args[2]) && isAbsolute(args[4]), 'R5_ABSOLUTE_ARGUMENTS_REQUIRED');
  // Do not overwrite any historical attempt, even before launching.
  try { await lstat(args[4]); throw new Error('R5_REPORT_ALREADY_EXISTS'); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; }
  await verifyRelocatedApp({ gitExecutable: args[2], reportFile: args[4] });
}
