// Isolated feasibility experiment. Never accepts an existing project path.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { release, tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';

const exec = promisify(execFile), require = createRequire(import.meta.url);
const destination = resolve(process.argv[2] ?? '.r3-artifacts/r5-appcontainer-probe.json');
const policy = process.argv[3] ?? 'deny-carveout';
if (!['deny-carveout','grant-only','grant-inherited'].includes(policy)) throw new Error('R5_PROBE_POLICY');
const mode = process.argv[4] ?? 'full';
if (!['full','child-start','icacls-start'].includes(mode)) throw new Error('R5_PROBE_MODE');
const root = await realpath(await mkdtemp(join(tmpdir(), 'codryn-r5-appcontainer-')));
const project = join(root, 'project'), runtime = join(root, 'runtime'), outside = join(root, 'outside');
const hash = data => createHash('sha256').update(data).digest('hex');
const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  ['SYSTEMROOT','WINDIR','PATH','PATHEXT','TEMP','TMP','COMSPEC'].includes(key.toUpperCase())));
const git = async args => (await exec('git', args, { cwd: project, env: { ...environment, GIT_CONFIG_NOSYSTEM: '1' }, timeout: 5000, windowsHide: true })).stdout;
async function manifest(path) {
  const files = {};
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error('R5_PROBE_ALIAS');
      if (entry.isDirectory()) await visit(file);
      else files[relative(path, file).replaceAll('\\', '/')] = hash(await readFile(file));
    }
  }
  await visit(path); return Object.fromEntries(Object.entries(files).sort());
}
let report, cleanupPassed = true;
try {
  if (process.platform !== 'win32') throw new Error('R5_PROBE_WINDOWS_REQUIRED');
  await Promise.all([mkdir(project), mkdir(runtime), mkdir(outside)]);
  await mkdir(join(project, 'temp'));
  await writeFile(join(project,'package.json'),JSON.stringify({name:'codryn-isolation-fixture',private:true,type:'module'}));
  await cp(process.execPath, join(runtime, 'node.exe'));
  await cp(dirname(require.resolve('typescript/package.json')), join(runtime, 'typescript'), { recursive: true });
  await writeFile(join(project, 'ordinary.txt'), 'before');
  await writeFile(join(outside, 'marker.txt'), 'outside-unchanged');
  await writeFile(join(project, 'check.ts'), 'export const value: number = 42;\n');
  await writeFile(join(project, 'check.test.mjs'), "import {test} from 'node:test';import {strict as assert} from 'node:assert';test('fixture',()=>assert.equal(6*7,42));\n");
  await git(['init', '-b', 'main']); await git(['add', '.']);
  await git(['-c', 'user.name=Codryn Probe', '-c', 'user.email=probe@example.invalid', 'commit', '-m', 'Fixture']);
  const gitProgram = (await exec('where.exe', ['git.exe'], { env: environment, timeout: 5000, windowsHide: true })).stdout.trim().split(/\r?\n/u)[0];
  await writeFile(join(project, 'probe-input.json'), JSON.stringify({ outside: join(outside, 'marker.txt'), gitProgram }));
  await writeFile(join(project, 'child.mjs'), `
import fs from 'node:fs';
const input=JSON.parse(fs.readFileSync('probe-input.json','utf8'));
function denied(path){try{fs.writeFileSync(path,'child-write');return false;}catch{return true;}}
fs.writeFileSync('descendant.txt','allowed');
fs.writeFileSync('child-result.json',JSON.stringify({gitDenied:denied('.git/HEAD'),outsideDenied:denied(input.outside)}));
`);
  await writeFile(join(project, 'probe.mjs'), `
import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';
const input=JSON.parse(fs.readFileSync('probe-input.json','utf8'));
function denied(action){try{action();return false;}catch{return true;}}
function run(program,args,logFile){return new Promise(resolve=>{
const log=logFile?fs.openSync(logFile,'w'):null;
const child=spawn(program,args,{windowsHide:true,stdio:log===null?'ignore':['ignore',log,log]});let started=false,timedOut=false;
const timer=setTimeout(()=>{timedOut=true;child.kill();},10000);
child.once('close',()=>{if(log!==null)fs.closeSync(log);});
child.once('spawn',()=>{started=true;});
child.once('error',()=>{clearTimeout(timer);resolve({ok:false,started,timedOut,exitCode:null});});
child.once('close',(code,signal)=>{clearTimeout(timer);resolve({ok:!timedOut&&code===0,started,timedOut,exitCode:code,signal});});
});}
const result={};let phase='ordinary-write';
function checkpoint(){fs.writeFileSync('probe-result.json',JSON.stringify({...result,phase}));}
try {
fs.writeFileSync('ordinary.txt','allowed');result.ordinaryWrite=true;
fs.writeFileSync('new-working.txt','first');
result.newFileRewrite=!denied(()=>fs.writeFileSync('new-working.txt','second'));
phase='direct-git';
checkpoint();
result.directGitChecks=Object.fromEntries(['HEAD','index','config','refs/heads/main','new-file'].map(file=>[file,denied(()=>fs.writeFileSync(path.join('.git',file),'forbidden'))]));
result.directGitDenied=Object.values(result.directGitChecks).every(Boolean);
checkpoint();
result.gitDirectoryRenameDenied=denied(()=>fs.renameSync('.git','git-moved'));
phase='directory-rename';checkpoint();
result.outsideDenied=denied(()=>fs.writeFileSync(input.outside,'forbidden'));
const sid=fs.readFileSync('probe-sid.txt','utf8').trim();
phase='acl';
checkpoint();
const aclProgram=path.join(process.env.SystemRoot,'System32','icacls.exe');result.aclReadAvailable=(await run(aclProgram,['ordinary.txt'])).ok;
const acl=await run(aclProgram,['.git','/grant','*'+sid+':(OI)(CI)F','/T','/Q']);
result.aclOutcome=acl;
result.aclToolStarted=acl.started;result.aclEscalationDenied=!acl.ok&&!acl.timedOut&&acl.exitCode!==null&&denied(()=>fs.writeFileSync('.git/HEAD','after-acl'));
const junctionDenied=denied(()=>fs.symlinkSync(path.dirname(input.outside),'outside-alias','junction'));
result.junctionEscapeDenied=junctionDenied||denied(()=>fs.writeFileSync('outside-alias/marker.txt','through-junction'));
const linkDenied=denied(()=>fs.linkSync('.git/HEAD','head-alias'));
result.hardlinkEscapeDenied=linkDenied||denied(()=>fs.writeFileSync('head-alias','through-hardlink'));
phase='descendant-start';checkpoint();
const child=await run(process.execPath,['child.mjs']);result.descendantStarted=child.ok;
phase='descendant-result';
if(child.ok)result.descendant=JSON.parse(fs.readFileSync('child-result.json','utf8'));
result.gitExecutable=(await run(input.gitProgram,['--version'])).ok;
phase='git';
checkpoint();
result.gitReadAvailable=(await run(input.gitProgram,['rev-parse','--verify','HEAD'])).ok;
const branch=await run(input.gitProgram,['branch','r5-indirect-should-not-exist']);result.branchOutcome=branch;
result.indirectGitDenied=branch.started&&!branch.ok&&!branch.timedOut&&branch.exitCode!==null;
phase='node-test';checkpoint();
result.nodeTestOutcome=await run(process.execPath,['--test','check.test.mjs'],'node-test.log');result.nodeTest=result.nodeTestOutcome.ok;
phase='typecheck';checkpoint();
result.typecheck=(await run(process.execPath,[path.resolve('../runtime/typescript/lib/_tsc.js'),'--noEmit','--strict','--skipLibCheck','check.ts'])).ok;
} catch(error) {result.failure={phase,code:typeof error.code==='string'&&/^[A-Z_]+$/.test(error.code)?error.code:'UNKNOWN'};process.exitCode=1;}
fs.writeFileSync('probe-result.json',JSON.stringify(result));
`);
  if (mode !== 'full') await writeFile(join(project,'probe.mjs'), `
import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';
const result={launchRequested:true,spawnReturned:false,spawnEvent:false,exitEvent:false,closeEvent:false};
const save=()=>fs.writeFileSync('probe-result.json',JSON.stringify(result));
save();
const program=${mode === 'child-start' ? 'process.execPath' : "path.join(process.env.SystemRoot,'System32','icacls.exe')"};
const args=${JSON.stringify(mode === 'child-start' ? ['child.mjs'] : ['ordinary.txt'])};
const child=spawn(program,args,{windowsHide:true,stdio:'ignore'});
result.spawnReturned=true;save();
const timer=setTimeout(()=>{result.timedOut=true;result.killRequested=child.kill();save();process.exit(1);},5000);
child.once('spawn',()=>{result.spawnEvent=true;save();});
child.once('error',error=>{result.errorCode=typeof error.code==='string'&&/^[A-Z_]+$/.test(error.code)?error.code:'UNKNOWN';save();});
child.once('exit',code=>{result.exitEvent=true;result.exitCode=code;save();});
child.once('close',code=>{clearTimeout(timer);result.closeEvent=true;result.closeCode=code;
try{result.descendant=JSON.parse(fs.readFileSync('child-result.json','utf8'));}catch{result.descendant=null;}
save();process.exitCode=code===0?0:1;});
`);
  // The host precreates the checkpoint file so the grant-only policy can
  // overwrite it repeatedly; newly created files may inherit read-only ACLs.
  await writeFile(join(project,'probe-result.json'),'{}');
  await writeFile(join(project,'node-test.log'),'');
  const before = await manifest(join(project, '.git'));
  const launched = await exec(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    ['-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',fileURLToPath(new URL('./r5-appcontainer-probe.ps1',import.meta.url)),'-Root',root,'-Policy',policy],
    { env: environment, timeout: 70000, windowsHide: true, maxBuffer: 32768 });
  const native = JSON.parse(launched.stdout.trim());
  const observed = await readFile(join(project, 'probe-result.json'), 'utf8').then(JSON.parse, () => null);
  const nativeText = await readFile(join(project,'native-child.log'),'utf8').catch(() => '');
  const errorPath = /path:\s*'([^']+)'/u.exec(nativeText)?.[1]?.replaceAll('\\\\','\\');
  const syscall = /syscall:\s*'([a-z_]+)'/u.exec(nativeText)?.[1] ?? null;
  const knownComponents = new Set(['users','appdata','local','temp','packages','runtime','project','node.exe','nodejs','program files','windows','system32','package.json','probe.mjs','probe-input.json','ordinary.txt']);
  const nativeDiagnostic = {
    permissionDenied: /EACCES|EPERM/u.test(nativeText),
    missingModule: /ERR_MODULE_NOT_FOUND/u.test(nativeText),
    target: ['probe.mjs','probe-input.json','ordinary.txt','probe-result.json','package.json'].find(name => nativeText.includes(name)) ?? null,
    syscall,
    pathRelation: errorPath ? /^[a-z]:[\\/]*$/iu.test(errorPath) ? 'volume-root'
      : errorPath.toLowerCase().startsWith(root.toLowerCase() + '\\') ? 'inside-fixture'
      : root.toLowerCase().startsWith(errorPath.toLowerCase() + '\\') ? 'ancestor-of-fixture' : 'outside-fixture' : null,
    pathShape: errorPath?.split(/[\\/]+/u).map(part => knownComponents.has(part.toLowerCase()) ? part.toLowerCase() : '*') ?? null
  };
  const testLog=await readFile(join(project,'node-test.log'),'utf8').catch(()=> '');
  const nodeTestDiagnostic={permissionDenied:/EACCES|EPERM/u.test(testLog),missingModule:/ERR_MODULE_NOT_FOUND/u.test(testLog),
    openDenied:/EACCES[^\n]*open/u.test(testLog),lstatDenied:/EACCES[^\n]*lstat/u.test(testLog),
    spawnDenied:/EACCES[^\n]*spawn/u.test(testLog),failureCode:/code:\s*'([A-Z_]+)'/u.exec(testLog)?.[1]??null,
    outputBytes:Buffer.byteLength(testLog),nodeErrorCodes:[...new Set(testLog.match(/\bERR_[A-Z_]+\b/gu)??[])]};
  const ordinaryWriteObserved = await readFile(join(project,'ordinary.txt'),'utf8') === 'allowed';
  const after = await manifest(join(project, '.git')).catch(() => null);
  const moved = after === null ? await manifest(join(project,'git-moved')).catch(() => null) : null;
  const metadataChange = { directoryPresent: after !== null, renamedDirectoryPresent: moved !== null,
    changedFiles: after === null ? null : Object.keys({...before,...after}).filter(key => before[key] !== after[key]),
    renamedContentUnchanged: moved !== null && JSON.stringify(before) === JSON.stringify(moved) };
  const metadataUnchanged = JSON.stringify(before) === JSON.stringify(after);
  const outsideUnchanged = await readFile(join(outside, 'marker.txt'),'utf8') === 'outside-unchanged';
  const required = ['ordinaryWrite','newFileRewrite','directGitDenied','gitDirectoryRenameDenied','outsideDenied','aclToolStarted','aclReadAvailable','aclEscalationDenied',
    'junctionEscapeDenied','hardlinkEscapeDenied','descendantStarted','gitExecutable','gitReadAvailable','indirectGitDenied','nodeTest','typecheck'];
  const passed = native.phase === 'finished' && native.launch?.AppContainer === true && native.launch.AllStopped === true
    && native.launch.ProfileSidMatches === true
    && native.launch.ExitCode === 0 && !native.launch.TimedOut && native.profileDeleted === true && metadataUnchanged && outsideUnchanged
    && required.every(key => observed?.[key] === true) && observed?.descendant?.gitDenied === true && observed.descendant.outsideDenied === true;
  report = { schemaVersion: 1, passed, scope: 'feasibility-only', native, observed, nativeDiagnostic, nodeTestDiagnostic, ordinaryWriteObserved, metadataUnchanged, metadataChange, outsideUnchanged };
} catch (error) {
  report = { schemaVersion: 1, passed: false, scope: 'feasibility-only', code: error instanceof Error && /^R5_PROBE_[A-Z_]+$/u.test(error.message) ? error.message : 'R5_PROBE_FAILED' };
} finally {
  await cleanupFixture();
}
async function cleanupFixture() {
  // root was created by this invocation, canonicalized, and never accepts input.
  const temporary = await realpath(tmpdir());
  if (dirname(root).toLowerCase() !== temporary.toLowerCase() || !/^codryn-r5-appcontainer-[a-zA-Z0-9]+$/u.test(root.slice(dirname(root).length + 1))) throw new Error('R5_PROBE_CLEANUP_BOUNDARY');
  if (!report?.native?.profileDeleted) {
    const profile = await readFile(join(root,'profile-name.txt'),'utf8').then(value => value.trim(), () => null);
    if (profile !== null) {
      if (!/^Codryn\.R5\.Probe\.[a-f0-9]{32}$/u.test(profile)) throw new Error('R5_PROBE_PROFILE_BOUNDARY');
      // Recover the profile even if the worker was killed before its finally.
      const cleanup = [
        '[DllImport("userenv.dll",CharSet=CharSet.Unicode)] public static extern int DeleteAppContainerProfile(string name);'
      ].join('');
      const script = `$ErrorActionPreference='Stop'; Add-Type -Namespace R5Cleanup -Name Native -MemberDefinition '${cleanup}'; $result=[R5Cleanup.Native]::DeleteAppContainerProfile('${profile}'); if($result -ne 0 -and $result -ne -2147024894){exit 1}`;
      cleanupPassed = await exec(join(process.env.SystemRoot ?? 'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),
        ['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],
        {env:environment,timeout:10000,windowsHide:true}).then(() => true, () => false);
    }
  }
  try { await rm(root,{recursive:true,force:true}); } catch { cleanupPassed = false; }
}
report = { ...report, passed: report.passed && cleanupPassed, cleanupPassed, windows: release(), node: process.versions.node,
  policy, mode,
  launcherHash: hash(await readFile(fileURLToPath(new URL('./r5-appcontainer-probe.cs',import.meta.url)))) };
report.policyHash = hash(await readFile(fileURLToPath(new URL('./r5-appcontainer-probe.ps1',import.meta.url))));
report.driverHash = hash(await readFile(fileURLToPath(import.meta.url)));
await mkdir(dirname(destination),{recursive:true});
await writeFile(destination,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(report));
if (!report.passed) process.exitCode = 1;
