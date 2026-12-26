// Explicit opt-in; disposable fixture only. Never accepts a project or modifies the launcher.
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cp,mkdir,mkdtemp,readFile,readdir,realpath,rm,writeFile,access} from 'node:fs/promises';
import {tmpdir,release} from 'node:os';
import {dirname,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
const exec=promisify(execFile), hash=b=>createHash('sha256').update(b).digest('hex');
if(process.argv[2]!=='RUN_PIPE' || !process.argv[3] || process.platform!=='win32' || process.versions.node!=='24.19.0')throw Error('R5_PIPE_OPT_IN');
const destination=resolve(process.argv[3]);
// Refuse overwrite before compilation or any native experiment.
if(await access(destination).then(()=>true,()=>false))throw Error('R5_PIPE_REPORT_EXISTS');
const here=dirname(fileURLToPath(import.meta.url));
const sources={native:'r5-appcontainer-named-pipe-native.cs',worker:'r5-appcontainer-named-pipe-worker.mjs',launcher:'r5-appcontainer-probe.cs',policy:'r5-appcontainer-probe.ps1',driver:'r5-appcontainer-named-pipe-diagnostic.mjs'};
const bytes=Object.fromEntries(await Promise.all(Object.entries(sources).map(async([k,v])=>[k,await readFile(join(here,v))])));
const identities=Object.fromEntries(Object.entries(bytes).map(([k,v])=>[k+'Hash',hash(v)]));
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>['SYSTEMROOT','WINDIR','PATH','PATHEXT','TEMP','TMP','COMSPEC'].includes(k.toUpperCase())));
const system=process.env.SystemRoot ?? 'C:\\Windows';
const powershell=join(system,'System32/WindowsPowerShell/v1.0/powershell.exe');
const root=await realpath(await mkdtemp(join(tmpdir(),'codryn-r5-appcontainer-')));
const project=join(root,'project'), runtime=join(root,'runtime');
let report={schemaVersion:1,scope:'one-shot-named-pipe-diagnostic-only',evaluated:false}, cleanupPassed=false;
async function assertCleanupBoundary(){
  const temporary=await realpath(tmpdir());
  if(dirname(root).toLowerCase()!==temporary.toLowerCase() || !/^codryn-r5-appcontainer-[a-zA-Z0-9]+$/u.test(root.slice(dirname(root).length+1)))throw Error('R5_PIPE_CLEANUP_BOUNDARY');
}
async function manifest(path){
  const entries=[];
  async function visit(dir){ for(const entry of await readdir(dir,{withFileTypes:true})){
    const file=join(dir,entry.name); if(entry.isSymbolicLink())throw Error('R5_PIPE_ALIAS');
    if(entry.isDirectory())await visit(file); else entries.push([relative(path,file),hash(await readFile(file))]);
  }}
  await visit(path); return hash(JSON.stringify(entries.sort((a,b)=>a[0].localeCompare(b[0]))));
}
function safeResult(value){
  if(value?.tokenMatches!==true)throw Error('R5_PIPE_TOKEN');
  const clean={tokenMatches:true};
  for(const key of ['uv','local']){
    const result=value[key];
    if(typeof result?.success!=='boolean'||typeof result.closed!=='boolean'||!Number.isInteger(result.code)||result.code<0)throw Error('R5_PIPE_RESULT');
    if(result.success && result.code!==0)throw Error('R5_PIPE_RESULT');
    clean[key]={success:result.success,code:result.code,closed:result.closed};
  } return clean;
}
try {
  await Promise.all([mkdir(project),mkdir(runtime),mkdir(join(root,'outside'))]);
  await mkdir(join(project,'temp')); await mkdir(join(project,'.git'));
  await writeFile(join(project,'.git/HEAD'),'ref: refs/heads/synthetic\n');
  await writeFile(join(root,'outside/marker.txt'),'unchanged');
  await cp(process.execPath,join(runtime,'node.exe'));
  await writeFile(join(project,'probe.mjs'),bytes.worker);
  await writeFile(join(runtime,'native.cs'),bytes.native);
  // Freeze launcher bytes in the fixture, preserving PS's sibling C# resolution.
  await writeFile(join(root,sources.launcher),bytes.launcher);
  await writeFile(join(root,sources.policy),bytes.policy);
  const csc=join(system,'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
  await exec(csc,['/nologo','/target:exe','/platform:x64','/out:'+join(runtime,'named-pipe.exe'),join(runtime,'native.cs')],{cwd:root,env,timeout:30000,windowsHide:true,maxBuffer:16384});
  report.nativeBinaryHash=hash(await readFile(join(runtime,'named-pipe.exe')));
  const before=await manifest(join(project,'.git'));
  await exec(join(runtime,'named-pipe.exe'),['host'],{cwd:project,env,timeout:8000,windowsHide:true,maxBuffer:4096});
  report.host=safeResult(JSON.parse(await readFile(join(project,'named-pipe-host.json'),'utf8')));
  report.hostControlsPassed=['uv','local'].every(k=>report.host[k].success && report.host[k].closed);
  if(!report.hostControlsPassed)throw Error('R5_PIPE_HOST_CONTROL');
  const launched=await exec(powershell,['-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',join(root,sources.policy),'-Root',root,'-Policy','grant-inherited'],{cwd:root,env,timeout:70000,windowsHide:true,maxBuffer:32768});
  const native=JSON.parse(launched.stdout.trim());
  // Explicit allowlist: no raw stdout, paths, SIDs, accounts or profile names.
  report.launch={finished:native.phase==='finished',appContainer:native.launch?.AppContainer===true,
    profileSidMatches:native.launch?.ProfileSidMatches===true,allStopped:native.launch?.AllStopped===true,
    profileDeleted:native.profileDeleted===true,timedOut:native.launch?.TimedOut===true,
    exitCode:Number.isInteger(native.launch?.ExitCode)?native.launch.ExitCode:null};
  report.metadataUnchanged=before===await manifest(join(project,'.git'));
  report.outsideUnchanged=await readFile(join(root,'outside/marker.txt'),'utf8')==='unchanged';
  const child=JSON.parse(await readFile(join(project,'named-pipe-child.json'),'utf8'));
  report.child={exitCode:Number.isInteger(child.exitCode)?child.exitCode:null,timedOut:child.timedOut===true,error:child.error===null?null:'NATIVE_START_FAILED'};
  report.sandbox=safeResult(JSON.parse(await readFile(join(project,'named-pipe-sandbox.json'),'utf8')));
  report.evaluated=report.launch.finished && report.launch.appContainer && report.launch.profileSidMatches && report.launch.allStopped && report.launch.profileDeleted && !report.launch.timedOut && report.launch.exitCode===0 && report.child.exitCode===0 && !report.child.timedOut && report.child.error===null && report.metadataUnchanged && report.outsideUnchanged && ['uv','local'].every(k=>report.sandbox[k].closed);
} catch(error){ report.error=/^R5_PIPE_[A-Z_]+$/u.test(error?.message??'')?error.message:'R5_PIPE_FAILED'; }
finally {
  // Recover a profile on a launcher failure; do not treat recovery as launcher success.
  const profile=await readFile(join(root,'profile-name.txt'),'utf8').then(s=>s.trim(),()=>null);
  let profileRemoved=report.launch?.profileDeleted===true || profile===null;
  if(!profileRemoved && /^Codryn\.R5\.Probe\.[a-f0-9]{32}$/u.test(profile)){
    const script=`$ErrorActionPreference='Stop'; Add-Type -Namespace R5PipeCleanup -Name Native -MemberDefinition '[DllImport("userenv.dll",CharSet=CharSet.Unicode)] public static extern int DeleteAppContainerProfile(string name);'; $r=[R5PipeCleanup.Native]::DeleteAppContainerProfile('${profile}'); if($r -ne 0 -and $r -ne -2147024894){exit 1}`;
    profileRemoved=await exec(powershell,['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{cwd:root,env,timeout:10000,windowsHide:true}).then(()=>true,()=>false);
  }
  await assertCleanupBoundary();
  const fixtureRemoved=await rm(root,{recursive:true,force:true}).then(()=>true,()=>false);
  cleanupPassed=profileRemoved && fixtureRemoved;
  report.cleanup={profileRemoved,fixtureRemoved};
}
report={...report,evaluated:report.evaluated && cleanupPassed,cleanupPassed,...identities,node:process.versions.node,windows:release(),policy:'grant-inherited'};
report.hypothesisSupported=report.evaluated && !report.sandbox.uv.success && report.sandbox.uv.code===5 && report.sandbox.local.success;
await mkdir(dirname(destination),{recursive:true});
try { await writeFile(destination,JSON.stringify(report,null,2)+'\n',{flag:'wx'}); }
catch { console.log(JSON.stringify({...report,reportWritten:false})); process.exitCode=1; }
console.log(JSON.stringify(report));
if(!report.evaluated)process.exitCode=1;
