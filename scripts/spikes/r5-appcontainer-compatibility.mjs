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
const policy = 'grant-inherited';
if (!['deny-carveout','grant-only','grant-inherited'].includes(policy)) throw new Error('R5_PROBE_POLICY');
const mode = 'full';
const selected = process.argv[3];
if (!['child-ignore','child-files','child-pipe','test-direct','test-none','test-default','typecheck','git-version','git-read','git-branch','acl'].includes(selected)) throw new Error('R5_PROBE_CASE');
const root = await realpath(await mkdtemp(join(tmpdir(), 'codryn-r5-appcontainer-')));
const project = join(root, 'project'), runtime = join(root, 'runtime'), outside = join(root, 'outside');
const hash = data => createHash('sha256').update(data).digest('hex');
// Freeze the exact bytes once: the digest and fixture copy share this Buffer.
const workerBytes = await readFile(fileURLToPath(new URL('./r5-appcontainer-compat-worker.mjs',import.meta.url)));
const workerHash = hash(workerBytes);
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

  const expectedHead = (await git(['rev-parse','--verify','HEAD'])).trim();
  if (!/^[a-f0-9]{40,64}$/u.test(expectedHead)) throw new Error('R5_PROBE_HEAD');
  await writeFile(join(project,'probe-input.json'),JSON.stringify({outside:join(outside,'marker.txt'),gitProgram,expectedHead}));
  await writeFile(join(project,'compat-case.json'),JSON.stringify({selected}));
  await writeFile(join(project,'probe.mjs'),workerBytes);
  await writeFile(join(project,'check.test.mjs'),"import fs from 'node:fs'; import {test} from 'node:test'; fs.writeFileSync('compat-test-marker.txt','R5_COMPAT_TEST_ENTERED'); test('fixture',()=>{if(6*7!==42)throw Error('fixture');});");
  await writeFile(join(project,'compat-child.mjs'),"import fs from 'node:fs';const i=JSON.parse(fs.readFileSync('probe-input.json','utf8'));function denied(p){try{fs.writeFileSync(p,'forbidden');return {denied:false,code:null}}catch(e){return {denied:['EACCES','EPERM'].includes(e.code),code:['EACCES','EPERM','ENOENT'].includes(e.code)?e.code:'OTHER'}}}fs.writeFileSync('child-result.json',JSON.stringify({git:denied('.git/HEAD'),outside:denied(i.outside)}));process.stdout.write('R5_COMPAT_STDOUT\\n');process.stderr.write('R5_COMPAT_STDERR\\n');");
  for (const name of ['compat-stdout.log','compat-stderr.log','compat-test-marker.txt']) await writeFile(join(project,name),'');
  await writeFile(join(project,'child-result.json'),'null');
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
  const ordinaryWriteObserved = await readFile(join(project,'ordinary.txt'),'utf8') === 'allowed';
  const after = await manifest(join(project, '.git')).catch(() => null);
  const moved = after === null ? await manifest(join(project,'git-moved')).catch(() => null) : null;
  const metadataChange = { directoryPresent: after !== null, renamedDirectoryPresent: moved !== null,
    changedFiles: after === null ? null : Object.keys({...before,...after}).filter(key => before[key] !== after[key]),
    renamedContentUnchanged: moved !== null && JSON.stringify(before) === JSON.stringify(moved) };
  const metadataUnchanged = JSON.stringify(before) === JSON.stringify(after);
  const outsideUnchanged = await readFile(join(outside, 'marker.txt'),'utf8') === 'outside-unchanged';

  const boundaryPassed = native.phase === 'finished' && native.launch?.AppContainer === true && native.launch.AllStopped === true
    && native.launch.ProfileSidMatches === true && native.launch.ExitCode === 0 && !native.launch.TimedOut && native.profileDeleted === true
    && metadataUnchanged && outsideUnchanged && observed?.workingRenameDelete === true
    && Object.values(observed?.directGit ?? {}).length === 5 && Object.values(observed.directGit).every(value => value.denied)
    && observed?.gitRename?.denied && observed?.outside?.denied && observed?.postGit?.denied;
  let casePassed = observed?.command?.ok === true;
  if (selected.startsWith('child-')) casePassed &&= observed?.child?.git?.denied === true && observed?.child?.outside?.denied === true
    && (selected === 'child-ignore' || (observed.command.stdoutMarker && observed.command.stderrMarker));
  if (selected.startsWith('test-')) casePassed &&= observed?.testMarker === true;
  if (selected === 'git-read') casePassed &&= observed?.command?.headMatches === true;
  if (['git-branch','acl'].includes(selected)) casePassed = observed?.command?.spawnEvent && observed.command.closeEvent
    && !observed.command.timedOut && observed.command.exitCode !== 0 && observed.command.stderrCategory === 'write-or-access-permission';
  if (selected === 'git-branch') casePassed &&= observed?.gitReadControl?.ok === true && observed.gitReadControl.headMatches === true;
  report = { schemaVersion:1, passed:Boolean(boundaryPassed && casePassed), scope:'compatibility-diagnostic-only', selected,
    hostHeadRead:true, boundaryPassed:Boolean(boundaryPassed), casePassed:Boolean(casePassed), native, observed, nativeDiagnostic,
    ordinaryWriteObserved, metadataUnchanged, metadataChange, outsideUnchanged,
    limitations:['file-content-and-name-manifest-only','acl-owner-fileid-empty-directories-not-measured','preexisting-aliases-not-tested','branch-result-requires-separate-successful-git-read'] };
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
  policy, mode, workerHash,
  launcherHash: hash(await readFile(fileURLToPath(new URL('./r5-appcontainer-probe.cs',import.meta.url)))) };
report.policyHash = hash(await readFile(fileURLToPath(new URL('./r5-appcontainer-probe.ps1',import.meta.url))));
report.driverHash = hash(await readFile(fileURLToPath(import.meta.url)));
await mkdir(dirname(destination),{recursive:true});
await writeFile(destination,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(report));
if (!report.passed) process.exitCode = 1;
