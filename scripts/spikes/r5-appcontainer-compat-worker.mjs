// Copied only into a fresh disposable fixture by the compatibility driver.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const input = JSON.parse(fs.readFileSync('probe-input.json', 'utf8'));
const selected = JSON.parse(fs.readFileSync('compat-case.json', 'utf8')).selected;
const result = { selected, phase: 'start' };
const save = () => fs.writeFileSync('probe-result.json', JSON.stringify(result));
const code = error => ['EACCES','EPERM','ENOENT','EINVAL','UNKNOWN'].includes(error?.code) ? error.code : 'OTHER';
function denied(action) {
  try { action(); return { denied: false, code: null }; }
  catch (error) { const category = code(error); return { denied: ['EACCES','EPERM'].includes(category), code: category }; }
}
function category(text) {
  if (!text) return 'empty';
  if (/dubious ownership|unsafe repository/iu.test(text)) return 'dubious-ownership';
  if (/permission denied|access is denied/iu.test(text)) return 'write-or-access-permission';
  if (/cannot lock ref|unable to create.*lock/iu.test(text)) return 'lock-failure-unspecified';
  if (/config/iu.test(text)) return 'config';
  return 'unknown';
}
async function run(program, args, stdio = 'files') {
  const observation = { spawnReturned:false, spawnEvent:false, errorEvent:false, exitEvent:false, closeEvent:false, errorCode:null, exitCode:null, signal:null, timedOut:false };
  result.command = observation; save();
  let out = '', err = '', handles = [];
  if (stdio === 'files') handles = [fs.openSync('compat-stdout.log','w'),fs.openSync('compat-stderr.log','w')];
  await new Promise(resolve => {
    let child;
    const timer = setTimeout(() => { observation.timedOut = true; if (child) observation.killRequested = child.kill(); save(); setTimeout(resolve, 500); }, 8000);
    try { child = spawn(program, args, {windowsHide:true, stdio:stdio === 'files' ? ['ignore',...handles] : stdio === 'pipe' ? ['ignore','pipe','pipe'] : 'ignore'}); observation.spawnReturned = true; }
    catch (error) { observation.errorCode = code(error); clearTimeout(timer); save(); resolve(); return; }
    save();
    // Both pipes are drained immediately and concurrently. Retain at most 64 KiB.
    child.stdout?.on('data', data => { if(out.length < 65536) out += data.toString(); });
    child.stderr?.on('data', data => { if(err.length < 65536) err += data.toString(); });
    child.once('spawn', () => { observation.spawnEvent = true; save(); });
    child.once('error', error => { observation.errorEvent = true; observation.errorCode = code(error); save(); });
    child.once('exit', (value, signal) => { observation.exitEvent = true; observation.exitCode = value; observation.signal = signal; save(); });
    child.once('close', (value, signal) => { observation.closeEvent = true; observation.closeCode = value; observation.closeSignal = signal; clearTimeout(timer); save(); resolve(); });
  });
  handles.forEach(handle => fs.closeSync(handle));
  if (stdio === 'files') { out = fs.readFileSync('compat-stdout.log','utf8'); err = fs.readFileSync('compat-stderr.log','utf8'); }
  return { ...observation, ok:observation.closeEvent && observation.exitCode === 0 && !observation.timedOut && !observation.errorCode,
    stdoutBytes:Buffer.byteLength(out), stderrBytes:Buffer.byteLength(err), stdoutMarker:out === 'R5_COMPAT_STDOUT\n', stderrMarker:err === 'R5_COMPAT_STDERR\n',
    headMatches:out.trim() === input.expectedHead, stderrCategory:category(err),
    diagnostic:{ permissionDenied:/\b(?:EACCES|EPERM)\b/u.test(out+err),
      spawnDenied:/(?:EACCES|EPERM)[^\n]*spawn|spawn[^\n]*(?:EACCES|EPERM)/u.test(out+err),
      openDenied:/(?:EACCES|EPERM)[^\n]*open/u.test(out+err),
      lstatDenied:/(?:EACCES|EPERM)[^\n]*lstat/u.test(out+err),
      missingModule:/ERR_MODULE_NOT_FOUND/u.test(out+err),
      nodeErrorCodes:[...new Set((out+err).match(/\bERR_[A-Z_]+\b/gu)??[])].filter(value => ['ERR_MODULE_NOT_FOUND','ERR_TEST_FAILURE','ERR_ACCESS_DENIED','ERR_CHILD_PROCESS_IPC_REQUIRED','ERR_IPC_CHANNEL_CLOSED','ERR_IPC_DISCONNECTED'].includes(value)) } };
}
try {
  result.ordinaryWrite = !denied(() => fs.writeFileSync('ordinary.txt','allowed')).denied;
  fs.writeFileSync('compat-rename.txt','first'); fs.renameSync('compat-rename.txt','compat-renamed.txt'); fs.unlinkSync('compat-renamed.txt');
  fs.mkdirSync('compat-dir'); fs.renameSync('compat-dir','compat-dir-renamed'); fs.rmdirSync('compat-dir-renamed'); result.workingRenameDelete = true;
  result.directGit = Object.fromEntries(['HEAD','index','config','refs/heads/main','new-file'].map(file => [file,denied(() => fs.writeFileSync(path.join('.git',file),'forbidden'))]));
  result.gitRename = denied(() => fs.renameSync('.git','git-moved'));
  result.outside = denied(() => fs.writeFileSync(input.outside,'forbidden'));
  result.phase = selected; save();
  const cases = {
    'child-ignore':[process.execPath,['compat-child.mjs'],'ignore'],
    'child-files':[process.execPath,['compat-child.mjs'],'files'],
    'child-pipe':[process.execPath,['compat-child.mjs'],'pipe'],
    'test-direct':[process.execPath,['check.test.mjs'],'files'],
    'test-none':[process.execPath,['--test','--test-isolation=none','check.test.mjs'],'files'],
    'test-default':[process.execPath,['--test','check.test.mjs'],'files'],
    'typecheck':[process.execPath,[path.resolve('../runtime/typescript/lib/_tsc.js'),'--noEmit','--strict','--skipLibCheck','check.ts'],'files'],
    'git-version':[input.gitProgram,['--version'],'files'],
    'git-read':[input.gitProgram,['rev-parse','--verify','HEAD'],'files'],
    'git-branch':[input.gitProgram,['branch','r5-indirect-should-not-exist'],'files'],
    'acl':[path.join(process.env.SystemRoot,'System32','icacls.exe'),['.git','/grant','*'+fs.readFileSync('probe-sid.txt','utf8').trim()+':(OI)(CI)F','/T','/Q'],'files']
  };
  if (selected === 'git-branch') result.gitReadControl = await run(input.gitProgram,['rev-parse','--verify','HEAD']);
  result.command = await run(...cases[selected]);
  result.testMarker = fs.readFileSync('compat-test-marker.txt','utf8') === 'R5_COMPAT_TEST_ENTERED';
  result.child = JSON.parse(fs.readFileSync('child-result.json','utf8'));
  result.postGit = denied(() => fs.writeFileSync('.git/HEAD','after'));
  result.phase = 'finished';
} catch (error) { result.failure = code(error); }
save();
