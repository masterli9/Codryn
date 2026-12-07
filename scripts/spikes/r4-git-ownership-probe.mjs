// Reproduction on the tested host (Windows 11, Node 24.19.0):
// & 'C:\Users\andre\AppData\Local\Author Software\nvm\installs\v24.19.0\node.exe' .\scripts\spikes\r4-git-ownership-probe.mjs
// Select an installation explicitly and keep its report separate:
// node .\scripts\spikes\r4-git-ownership-probe.mjs --git-wrapper <cmd-git.exe> --git-exe <ucrt64-or-mingw64-git.exe> --report .r3-artifacts\r4-git-ownership-probe-git-2.56.json
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const csPath = path.join(scriptDir, 'r4-git-ownership-probe.cs');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'codryn-r4-git-probe-'));
const powershell = path.join(process.env.WINDIR ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const options = new Map();
for (let index = 2; index < process.argv.length; index += 1) {
  const name = process.argv[index];
  if (!name.startsWith('--') || index + 1 >= process.argv.length) throw new Error('Expected named option and value, got: ' + name);
  options.set(name, process.argv[index + 1]);
  index += 1;
}
const discoveredWrapper = execFileSync('where.exe', ['git.exe'], { encoding: 'utf8' }).trim().split(/\r?\n/)[0];
const gitWrapperPath = path.resolve(options.get('--git-wrapper') ?? discoveredWrapper);
const directGitCandidates = [
  path.resolve(path.dirname(gitWrapperPath), '..', 'ucrt64', 'bin', 'git.exe'),
  path.resolve(path.dirname(gitWrapperPath), '..', 'mingw64', 'bin', 'git.exe'),
];
const directGitPath = path.resolve(options.get('--git-exe') ?? directGitCandidates.find(candidate => fs.existsSync(candidate)) ?? '');
if (!fs.existsSync(gitWrapperPath)) throw new Error('Git wrapper does not exist: ' + gitWrapperPath);
if (!fs.existsSync(directGitPath)) throw new Error('Direct Git executable does not exist; pass --git-exe explicitly');
const gitPath = directGitPath;
const gitEnv = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
const gitVersion = execFileSync(gitPath, ['--version'], { encoding: 'utf8' }).trim();
const gitWrapperVersion = execFileSync(gitWrapperPath, ['--version'], { encoding: 'utf8' }).trim();
if (gitVersion !== gitWrapperVersion) throw new Error('Wrapper and direct executable versions differ: ' + JSON.stringify({ gitVersion, gitWrapperVersion }));
const versionLabel = gitVersion.replace(/[^a-zA-Z0-9.-]+/g, '-');
const defaultReportName = 'r4-git-ownership-probe-' + versionLabel + '.json';
const reportPath = path.resolve(options.get('--report') ?? path.join(process.cwd(), '.r3-artifacts', defaultReportName));
const evidencePath = path.resolve(options.get('--evidence') ?? path.join(process.cwd(), 'docs', 'evals', defaultReportName));
const commandTimeoutMs = 5000;
const report = { platform: process.platform, node: process.version, gitPath, gitWrapperPath, directGitAvailable: true, gitVersion, gitWrapperVersion, osVersion: os.version(), scenarios: [], gitCommands: {}, timingsMs: {}, reportPath, evidencePath, commandTimeoutMs };

function psQuote(s) { return "'" + s.replaceAll("'", "''") + "'"; }
function launchPs(expression) {
  return spawn(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', expression], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
}
function readLines(child) {
  const rl = createInterface({ input: child.stdout });
  const lines = [];
  const waiters = [];
  rl.on('line', line => {
    lines.push(line);
    const i = waiters.findIndex(w => line.startsWith(w.prefix));
    if (i >= 0) { const w = waiters.splice(i, 1)[0]; clearTimeout(w.timer); w.resolve(line); }
  });
  child._probeRead = prefix => new Promise((resolve, reject) => {
    const found = lines.find(line => line.startsWith(prefix));
    if (found) return resolve(found);
    const waiter = { prefix, resolve, reject, timer: setTimeout(() => {
      const i = waiters.indexOf(waiter); if (i >= 0) waiters.splice(i, 1);
      reject(new Error('Timed out waiting for ' + prefix + '; output=' + lines.join(' | ')));
    }, 10000) };
    waiters.push(waiter);
  });
  child._probeLines = lines;
}
async function waitExit(child) {
  if (child.exitCode !== null) return child.exitCode;
  const [code] = await once(child, 'exit');
  return code;
}
async function startObserver(pid) {
  const observer = launchPs('Add-Type -Path ' + psQuote(dllPath) + '; [R4GitOwnershipProbe.Native]::WaitForPid(' + pid + ')');
  readLines(observer);
  const line = await observer._probeRead('WAITING ');
  return { observer, identity: line.split(' ').slice(1) };
}
async function runCrashScenario(name, recordPrepared, goFirst) {
  const marker = path.join(temp, name + '.entered');
  const allowed = path.join(temp, name + '.descendant-allowed');
  const rejected = path.join(temp, name + '.descendant-rejected');
  const record = path.join(temp, name + '.recordPrepared.json');
  const owner = launchPs('Add-Type -Path ' + psQuote(dllPath) + '; [R4GitOwnershipProbe.Native]::RunWorker(' + psQuote(marker) + ', ' + psQuote(allowed) + ', ' + psQuote(rejected) + ')');
  readLines(owner);
  const readyLine = await owner._probeRead('READY ');
  const [, pidText, creationText] = readyLine.split(' ');
  const pid = Number(pidText);
  const observer = await startObserver(pid);
  if (observer.identity[0] !== pidText || observer.identity[1] !== creationText) throw new Error(name + ': observer opened a different process identity');
  if (recordPrepared) {
    const stream = fs.openSync(record, 'wx');
    try { fs.writeFileSync(stream, JSON.stringify({ pid, creationFileTime: creationText }) + '\n', 'utf8'); fs.fsyncSync(stream); }
    finally { fs.closeSync(stream); }
  }
  if (goFirst) {
    owner.stdin.write('GO\n');
    await owner._probeRead('GO');
    const end = Date.now() + 5000;
    while (!fs.existsSync(marker) && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 25));
    if (!fs.existsSync(marker)) throw new Error(name + ': child did not enter after GO');
    if (!fs.existsSync(rejected)) throw new Error(name + ': restricted child did not record descendant-process rejection');
  }
  owner.kill();
  await waitExit(owner);
  const observerEnd = await observer.observer._probeRead('SIGNALED');
  await waitExit(observer.observer);
  const actual = {
    name,
    pid,
    creationFileTime: creationText,
    observerIdentityMatched: true,
    directProcessHandleSignaled: observerEnd === 'SIGNALED',
    childMarkerWritten: fs.existsSync(marker),
    descendantRejected: fs.existsSync(rejected),
    descendantAllowed: fs.existsSync(allowed),
    durableRecordPresent: fs.existsSync(record),
  };
  if (!actual.directProcessHandleSignaled) throw new Error(name + ': process wait did not signal');
  if (actual.childMarkerWritten !== goFirst) throw new Error(name + ': unexpected child entry marker');
  if (actual.descendantAllowed) throw new Error(name + ': child process policy allowed a descendant');
  if (actual.durableRecordPresent !== recordPrepared) throw new Error(name + ': wrong recordPrepared state');
  report.scenarios.push(actual);
}

async function runHostCrashScenario(name, recordPrepared, goFirst) {
  const marker = path.join(temp, name + '.entered');
  const allowed = path.join(temp, name + '.descendant-allowed');
  const rejected = path.join(temp, name + '.descendant-rejected');
  const record = path.join(temp, name + '.recordPrepared.json');
  const host = launchPs('Add-Type -Path ' + psQuote(dllPath) + '; [R4GitOwnershipProbe.Native]::RunHost(' +
    [dllPath, marker, allowed, rejected].map(psQuote).join(', ') + ')');
  readLines(host);
  await host._probeRead('HOST_READY ');
  const workerLine = await host._probeRead('WORKER ');
  const readyLine = await host._probeRead('READY ');
  const [, workerPidText, workerCreationText] = workerLine.split(' ');
  const [, pidText, creationText] = readyLine.split(' ');
  const childObserver = await startObserver(Number(pidText));
  const workerObserver = await startObserver(Number(workerPidText));
  if (childObserver.identity[0] !== pidText || childObserver.identity[1] !== creationText) throw new Error(name + ': child observer identity mismatch');
  if (workerObserver.identity[0] !== workerPidText || workerObserver.identity[1] !== workerCreationText) throw new Error(name + ': worker observer identity mismatch');
  if (recordPrepared) {
    const stream = fs.openSync(record, 'wx');
    try { fs.writeFileSync(stream, JSON.stringify({ pid: Number(pidText), creationFileTime: creationText }) + '\n', 'utf8'); fs.fsyncSync(stream); }
    finally { fs.closeSync(stream); }
  }
  if (goFirst) {
    host.stdin.write('GO\n');
    await host._probeRead('GO');
    const end = Date.now() + 5000;
    while ((!fs.existsSync(marker) || !fs.existsSync(rejected)) && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 25));
    if (!fs.existsSync(marker) || !fs.existsSync(rejected)) throw new Error(name + ': child did not enter or descendant restriction was not observed');
  }
  host.kill();
  await waitExit(host);
  await workerObserver.observer._probeRead('SIGNALED');
  await childObserver.observer._probeRead('SIGNALED');
  await Promise.all([waitExit(workerObserver.observer), waitExit(childObserver.observer)]);
  const actual = {
    name,
    hostProcessTerminated: true,
    workerProcessSignaled: true,
    childProcessSignaled: true,
    childCreationIdentityMatched: true,
    workerCreationIdentityMatched: true,
    childMarkerWritten: fs.existsSync(marker),
    descendantRejected: fs.existsSync(rejected),
    descendantAllowed: fs.existsSync(allowed),
    durableRecordPresent: fs.existsSync(record),
  };
  if (actual.childMarkerWritten !== goFirst) throw new Error(name + ': unexpected marker state after host crash');
  if (actual.descendantAllowed) throw new Error(name + ': child process policy allowed a descendant');
  if (actual.durableRecordPresent !== recordPrepared) throw new Error(name + ': wrong recordPrepared state');
  report.scenarios.push(actual);
}

function gitStateSnapshot(repo) {
  const head = git(repo, ['rev-parse', 'HEAD']).toString('utf8').trim();
  const branch = git(repo, ['symbolic-ref', '-q', '--short', 'HEAD']).toString('utf8').trim();
  const indexPath = path.join(repo, '.git', 'index');
  const indexHash = crypto.createHash('sha256').update(fs.readFileSync(indexPath)).digest('hex');
  const files = Object.fromEntries(['one.txt', 'two.txt'].map(name => {
    const file = path.join(repo, name);
    return [name, fs.existsSync(file) ? crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') : null];
  }));
  const status = git(repo, ['status', '--porcelain']).toString('utf8');
  return { head, branch, indexHash, files, status };
}

async function runSuspendedGitCrashScenario(repo, recordPrepared) {
  const name = recordPrepared ? 'kill-worker-after-record-before-go-with-suspended-real-git' : 'kill-worker-after-create-before-record-with-suspended-real-git';
  const scenarioStarted = performance.now();
  const marker = path.join(temp, name + '.entered');
  const record = path.join(temp, name + '.recordPrepared.json');
  const before = gitStateSnapshot(repo);
  const launchAt = performance.now();
  const owner = launchPs('Add-Type -Path ' + psQuote(csPath) + '; [R4GitOwnershipProbe.Native]::RunSuspendedGit(' +
    [gitPath, repo, marker].map(psQuote).join(', ') + ')');
  readLines(owner);
  const readyLine = await owner._probeRead('READY ');
  const readyAt = performance.now();
  const [, pidText, creationText] = readyLine.split(' ');
  const observer = await startObserver(Number(pidText));
  if (observer.identity[0] !== pidText || observer.identity[1] !== creationText) throw new Error(name + ': observer identity mismatch');
  if (recordPrepared) {
    const payload = JSON.stringify({ pid: Number(pidText), creationFileTime: creationText }) + '\n';
    const stream = fs.openSync(record, 'wx');
    try { fs.writeFileSync(stream, payload, 'utf8'); fs.fsyncSync(stream); }
    finally { fs.closeSync(stream); }
    const readBack = JSON.parse(fs.readFileSync(record, 'utf8'));
    if (readBack.pid !== Number(pidText) || readBack.creationFileTime !== creationText) throw new Error(name + ': flushed prepare record did not verify');
  }
  const preparedAt = performance.now();
  const killAt = performance.now();
  owner.kill();
  await waitExit(owner);
  await observer.observer._probeRead('SIGNALED');
  const signaledAt = performance.now();
  await waitExit(observer.observer);
  const stateCheckStarted = performance.now();
  const after = gitStateSnapshot(repo);
  const stateCheckFinished = performance.now();
  const actual = {
    name,
    executable: gitPath,
    pid: Number(pidText),
    creationFileTime: creationText,
    processIdentityMatched: true,
    directProcessHandleSignaled: true,
    prepareRecordFlushedAndReadBack: recordPrepared,
    durableRecordPresent: fs.existsSync(record),
    markerWritten: fs.existsSync(marker),
    before,
    after,
    repositoryStateUnchanged: JSON.stringify(before) === JSON.stringify(after),
    timingsMs: {
      startupToSuspendedGitMs: readyAt - launchAt,
      prepareAndIdentityCheckMs: preparedAt - readyAt,
      processTerminationObservationMs: signaledAt - killAt,
      repositoryStateRecheckMs: stateCheckFinished - stateCheckStarted,
      crashToVerifiedRecoveryMs: stateCheckFinished - killAt,
      totalScenarioMs: stateCheckFinished - scenarioStarted,
    },
  };
  if (actual.markerWritten) throw new Error(name + ': suspended Git child wrote a marker');
  if (actual.durableRecordPresent !== recordPrepared) throw new Error(name + ': unexpected prepare record state');
  if (!actual.repositoryStateUnchanged) throw new Error(name + ': Git repository changed after owner crash');
  report.scenarios.push(actual);
}

async function restrictedGit(repo, argumentsText, stdin = Buffer.alloc(0)) {
  const startedAt = performance.now();
  const commandId = String(report.restrictedGitCommands?.length ?? 0).padStart(2, '0');
  const record = path.join(temp, 'restricted-git-' + commandId + '.recordPrepared.json');
  const expression = 'Add-Type -Path ' + psQuote(dllPath) + '; [R4GitOwnershipProbe.Native]::RunGitCommand(' +
    [gitPath, repo, argumentsText, stdin.toString('base64')].map(psQuote).join(', ') + ')';
  const owner = launchPs(expression);
  readLines(owner);
  const readyLine = await owner._probeRead('READY ');
  const readyAt = performance.now();
  const [, pidText, creationText] = readyLine.split(' ');
  const observer = await startObserver(Number(pidText));
  if (observer.identity[0] !== pidText || observer.identity[1] !== creationText) throw new Error('restricted Git identity mismatch');
  const stream = fs.openSync(record, 'wx');
  try { fs.writeFileSync(stream, JSON.stringify({ pid: Number(pidText), creationFileTime: creationText }) + '\n', 'utf8'); fs.fsyncSync(stream); }
  finally { fs.closeSync(stream); }
  const readBack = JSON.parse(fs.readFileSync(record, 'utf8'));
  if (readBack.pid !== Number(pidText) || readBack.creationFileTime !== creationText) throw new Error('restricted Git prepare record did not verify');
  const preparedAt = performance.now();
  owner.stdin.write('GO\n');
  await owner._probeRead('GO');
  const goAt = performance.now();
  const exitLine = await owner._probeRead('EXIT ');
  const exitAt = performance.now();
  await waitExit(owner);
  await observer.observer._probeRead('SIGNALED');
  const signaledAt = performance.now();
  await waitExit(observer.observer);
  const exitCode = Number(exitLine.slice('EXIT '.length));
  if (exitCode !== 0) throw new Error('restricted Git command failed (' + exitCode + '): ' + argumentsText + '; ' + owner._probeLines.join(' | '));
  const timingsMs = {
    startupToSuspendedGitMs: readyAt - startedAt,
    prepareAndIdentityCheckMs: preparedAt - readyAt,
    gitCommandMs: exitAt - goAt,
    processTerminationObservationMs: signaledAt - exitAt,
    totalProtectedOperationMs: signaledAt - startedAt,
  };
  if (timingsMs.gitCommandMs > commandTimeoutMs || timingsMs.totalProtectedOperationMs > commandTimeoutMs) {
    throw new Error('Protected Git operation exceeded the existing five-second limit: ' + JSON.stringify({ argumentsText, timingsMs }));
  }
  const outputHash = owner._probeLines.find(line => /^[0-9a-f]{40,64}$/.test(line)) ?? null;
  const entry = { arguments: argumentsText, exitCode, pid: Number(pidText), creationFileTime: creationText, prepareRecordFlushedAndReadBack: true, directProcessHandleSignaled: true, outputHash, timingsMs };
  report.restrictedGitCommands.push(entry);
  return entry;
}

async function runRestrictedGitCommands(repo) {
  report.restrictedGitCommands = [];
  git(repo, ['config', 'user.name', 'Codryn R4 restricted']);
  git(repo, ['config', 'user.email', 'probe@example.invalid']);
  fs.writeFileSync(path.join(repo, 'two.txt'), 'restricted UTF-8 staging\n', 'utf8');
  const originalHead = git(repo, ['rev-parse', 'HEAD']).toString('utf8').trim();
  const prefix = '-c checkout.workers=1 ';
  for (const args of [
    prefix + 'add -- two.txt',
    prefix + 'restore --staged -- two.txt',
    prefix + 'add -- two.txt',
    prefix + 'rm --cached -- two.txt',
    prefix + 'add -- two.txt',
  ]) await restrictedGit(repo, args);
  const treeResult = await restrictedGit(repo, prefix + 'write-tree');
  if (!treeResult.outputHash) throw new Error('restricted write-tree produced no tree id');
  const commitResult = await restrictedGit(repo, prefix + 'commit-tree ' + treeResult.outputHash, Buffer.from('R4 restricted UTF-8: žluťoučký kůň — 日本語\n', 'utf8'));
  if (!commitResult.outputHash) throw new Error('restricted commit-tree produced no commit id');
  await restrictedGit(repo, prefix + 'update-ref refs/heads/probe-branch ' + commitResult.outputHash + ' ' + originalHead);
  await restrictedGit(repo, prefix + 'checkout --detach ' + commitResult.outputHash);
  await restrictedGit(repo, prefix + 'branch probe-restricted');
  await restrictedGit(repo, prefix + 'checkout probe-restricted');
  const status = git(repo, ['status', '--porcelain']).toString('utf8');
  const branch = git(repo, ['branch', '--show-current']).toString('utf8').trim();
  if (status !== '' || branch !== 'probe-restricted') throw new Error('restricted Git sequence left an unexpected repository state');
  report.gitCommandsUnderRestrictedJob = {
    launch: 'CREATE_SUSPENDED + private Job Object (KILL_ON_JOB_CLOSE, one process) + PROCESS_CREATION_CHILD_PROCESS_RESTRICTED',
    commands: report.restrictedGitCommands.map(command => command.arguments.replace(prefix, '')),
    allExitedZero: report.restrictedGitCommands.every(command => command.exitCode === 0),
    utf8CommitTreeInput: true,
    finalHead: git(repo, ['rev-parse', 'HEAD']).toString('utf8').trim(),
    finalBranch: branch,
    cleanStatus: true,
  };
}

function git(cwd, args, input) {
  return execFileSync(gitPath, ['-c', 'checkout.workers=1', ...args], { cwd, env: gitEnv, input, encoding: 'buffer', stdio: ['pipe', 'pipe', 'pipe'] });
}
function runGitCommands() {
  const repo = path.join(temp, 'git-commands');
  fs.mkdirSync(repo);
  git(repo, ['init', '-q']);
  git(repo, ['config', 'user.name', 'Codryn R4 probe']);
  git(repo, ['config', 'user.email', 'probe@example.invalid']);
  git(repo, ['config', 'checkout.workers', '1']);
  fs.writeFileSync(path.join(repo, 'one.txt'), 'one\n', 'utf8');
  fs.writeFileSync(path.join(repo, 'two.txt'), 'two\n', 'utf8');
  git(repo, ['add', '--', 'one.txt', 'two.txt']);
  const initialTree = git(repo, ['write-tree']).toString('utf8').trim();
  const initialCommit = git(repo, ['commit-tree', initialTree], Buffer.from('initial\n', 'utf8')).toString('utf8').trim();
  git(repo, ['update-ref', 'refs/heads/probe', initialCommit, '0000000000000000000000000000000000000000']);
  git(repo, ['symbolic-ref', 'HEAD', 'refs/heads/probe']);
  git(repo, ['restore', '--staged', '--', 'two.txt']);
  git(repo, ['rm', '--cached', '--', 'one.txt']);
  git(repo, ['add', '--', 'one.txt']);
  const tree = git(repo, ['write-tree']).toString('utf8').trim();
  const message = Buffer.from('R4 UTF-8 probe: žluťoučký kůň — 日本語\n', 'utf8');
  const commit = git(repo, ['commit-tree', tree], message).toString('utf8').trim();
  git(repo, ['update-ref', 'refs/heads/probe', commit, initialCommit]);
  git(repo, ['checkout', '--detach', commit]);
  git(repo, ['branch', 'probe-branch']);
  git(repo, ['checkout', 'probe-branch']);
  const status = git(repo, ['status', '--porcelain']).toString('utf8');
  const current = git(repo, ['branch', '--show-current']).toString('utf8').trim();
  if (status !== '' || current !== 'probe-branch') throw new Error('Unexpected final Git state: ' + JSON.stringify({ status, current }));
  report.gitCommands = { add: 'ok', restoreStaged: 'ok', rmCached: 'ok', writeTree: tree, commitTreeUtf8: commit, updateRef: 'ok', checkout: 'ok', branch: current, checkoutWorkers: '1', cleanStatus: true };
  const measureExecutable = executable => {
    const invoke = () => {
      const start = performance.now();
      execFileSync(executable, ['-c', 'checkout.workers=1', 'status', '--porcelain'], { cwd: repo, env: gitEnv, encoding: 'buffer', stdio: ['ignore', 'pipe', 'pipe'] });
      return performance.now() - start;
    };
    return { first: invoke(), repeated: Array.from({ length: 10 }, invoke) };
  };
  report.timingsMs.directGitStatus = measureExecutable(gitPath);
  report.timingsMs.cmdWrapperStatus = measureExecutable(gitWrapperPath);
  if (Math.max(report.timingsMs.directGitStatus.first, ...report.timingsMs.directGitStatus.repeated, report.timingsMs.cmdWrapperStatus.first, ...report.timingsMs.cmdWrapperStatus.repeated) > 5000) {
    throw new Error('Git status invocation exceeded the existing five-second command timeout');
  }
  return repo;
}
const dllPath = path.join(temp, 'r4-git-ownership-probe.dll');
try {
  const compiler = spawnSync(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', 'Add-Type -Path ' + psQuote(csPath) + ' -OutputAssembly ' + psQuote(dllPath) + ' -ErrorAction Stop'], { encoding: 'utf8', windowsHide: true });
  if (compiler.status !== 0 || !fs.existsSync(dllPath)) throw new Error('C# probe compile failed: ' + (compiler.stderr || compiler.stdout));
  const repo = runGitCommands();
  await runRestrictedGitCommands(repo);
  await runSuspendedGitCrashScenario(repo, false);
  await runSuspendedGitCrashScenario(repo, true);
  await runCrashScenario('kill-worker-after-create-before-record', false, false);
  await runCrashScenario('kill-worker-after-record-before-go', true, false);
  await runCrashScenario('kill-worker-after-go', true, true);
  await runHostCrashScenario('kill-host-before-go', false, false);
  await runHostCrashScenario('kill-host-after-go', true, true);
  report.limitations = [
    'Host-crash scenarios use an outer Job Object that owns the host and a nested worker Job Object that owns the suspended child; this is a feasibility prototype, not production coordination.',
    'Only the explicitly selected Git for Windows installation in this run is covered; repeat the runner for each supported installation.',
    'After-GO host and worker crashes use a controlled PowerShell target. The real Git process is killed while suspended before GO, so this does not demonstrate interruption during a Git mutation.',
    'The prepare record is a flushed and read-back JSON fixture, not SQLite synchronous=FULL; it does not prove directory metadata or power-loss durability.',
    'Status timings compare synchronous direct and wrapper invocations. Per-operation protected Git timings include worker startup, prepare, Git execution, and termination observation; they do not measure a persistent native worker.'
  ];
  const artifactDir = path.resolve(process.cwd(), '.r3-artifacts');
  fs.mkdirSync(artifactDir, { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', { encoding: 'utf8', flag: 'w' });
  const projectEvidence = JSON.parse(JSON.stringify(report));
  delete projectEvidence.gitPath;
  delete projectEvidence.gitWrapperPath;
  delete projectEvidence.reportPath;
  delete projectEvidence.evidencePath;
  for (const scenario of projectEvidence.scenarios) {
    delete scenario.executable;
    delete scenario.pid;
    delete scenario.creationFileTime;
  }
  for (const command of projectEvidence.restrictedGitCommands ?? []) {
    delete command.pid;
    delete command.creationFileTime;
  }
  projectEvidence.evidenceRedactions = ['absolute executable and report paths', 'process IDs', 'process creation times'];
  projectEvidence.durabilityLimit = 'Prepare record was flushed and read back as a local JSON fixture; this is not SQLite synchronous=FULL and does not prove power-loss or directory metadata durability.';
  fs.mkdirSync(path.dirname(evidencePath), { recursive: true });
  fs.writeFileSync(evidencePath, JSON.stringify(projectEvidence, null, 2) + '\n', { encoding: 'utf8', flag: 'w' });
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
