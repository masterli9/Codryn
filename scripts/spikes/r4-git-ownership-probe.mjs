// Reproduction on the tested host (Windows 11, Node 24.19.0):
// & 'C:\Users\andre\AppData\Local\Author Software\nvm\installs\v24.19.0\node.exe' .\scripts\spikes\r4-git-ownership-probe.mjs
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const csPath = path.join(scriptDir, 'r4-git-ownership-probe.cs');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'codryn-r4-git-probe-'));
const powershell = path.join(process.env.WINDIR ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const gitWrapperPath = execFileSync('where.exe', ['git.exe'], { encoding: 'utf8' }).trim().split(/\r?\n/)[0];
const directGitPath = path.resolve(path.dirname(gitWrapperPath), '..', 'mingw64', 'bin', 'git.exe');
const gitPath = fs.existsSync(directGitPath) ? directGitPath : gitWrapperPath;
const gitEnv = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
const report = { platform: process.platform, node: process.version, gitPath, gitWrapperPath, directGitAvailable: gitPath === directGitPath, gitVersion: execFileSync(gitPath, ['--version'], { encoding: 'utf8' }).trim(), osVersion: os.version(), scenarios: [], gitCommands: {}, timingsMs: {} };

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
  const measure = () => {
    const start = performance.now();
    git(repo, ['status', '--porcelain']);
    return performance.now() - start;
  };
  report.timingsMs.execFileStatusFirst = measure();
  report.timingsMs.execFileStatusRepeated = Array.from({ length: 10 }, measure);
}
const dllPath = path.join(temp, 'r4-git-ownership-probe.dll');
try {
  const compiler = spawnSync(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', 'Add-Type -Path ' + psQuote(csPath) + ' -OutputAssembly ' + psQuote(dllPath) + ' -ErrorAction Stop'], { encoding: 'utf8', windowsHide: true });
  if (compiler.status !== 0 || !fs.existsSync(dllPath)) throw new Error('C# probe compile failed: ' + (compiler.stderr || compiler.stdout));
  runGitCommands();
  await runCrashScenario('kill-worker-after-create-before-record', false, false);
  await runCrashScenario('kill-worker-after-record-before-go', true, false);
  await runCrashScenario('kill-worker-after-go', true, true);
  await runHostCrashScenario('kill-host-before-go', false, false);
  await runHostCrashScenario('kill-host-after-go', true, true);
  report.limitations = [
    'Host-crash scenarios use an outer Job Object that owns the host and a nested worker Job Object that owns the suspended child; this is a feasibility prototype, not production coordination.',
    'The Git command suite used the direct Git for Windows executable resolved from this installation; compatibility is established only for the installed version.',
    'Timings cover the first and repeated synchronous status invocations in this run only; they do not measure a persistent native worker.'
  ];
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
