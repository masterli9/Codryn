import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { getCurrentProcessIdentity, getProcessIdentity, inspectProcess, verifyGitInstallation } from '../src/git/windows-git-mutation-executor.js';
import type { VerifiedGitInstallation } from '../src/git/windows-git-mutation-executor.js';
import { GitResourceCoordinator, resolveGitResource } from '../src/git/git-resource-coordinator.js';

const systemRoot = process.env.SystemRoot ?? 'C:\\Windows';
const powershell = join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const candidates = [
  'C:\\Program Files\\Git\\mingw64\\bin\\git.exe',
  'C:\\Program Files\\Git\\ucrt64\\bin\\git.exe',
  ...(['ProgramFiles', 'ProgramW6432'].flatMap((key) => {
    const root = process.env[key];
    return root ? [join(root, 'WindowsApps', 'OpenAI.CodexPrimaryRuntime.v26-1201-1055-0_26.1201.1055.0_x64__3k8sg7r9htsxt', 'dependencies', 'native', 'git', 'ucrt64', 'bin', 'git.exe')] : [];
  }))
];

async function waitForFile(path: string, timeoutMs: number, hasExited?: () => boolean): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try { return await readFile(path, 'utf8'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    if (hasExited?.()) throw new Error('probe_process_exited_before_file');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error('probe_file_timeout');
}

async function withDeadline<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(label)), timeoutMs);
      })
    ]);
  } finally { clearTimeout(timer); }
}

async function readOptional(path: string): Promise<string | null> {
  try { return (await readFile(path)).toString('base64'); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
}

async function gitState(git: string, repo: string): Promise<unknown> {
  const metadata = join(repo, '.git');
  return {
    status: execFileSync(git, ['status', '--porcelain=v1', '--untracked-files=all'], { cwd: repo, encoding: 'utf8', windowsHide: true, timeout: 10_000 }),
    head: await readOptional(join(metadata, 'HEAD')),
    index: await readOptional(join(metadata, 'index')),
    workFile: await readOptional(join(repo, 'file.txt'))
  };
}

it.skipIf(process.platform !== 'win32')('kills and observes the exact suspended child when its worker dies before prepared, and keeps coordinator fail-closed without identity', async () => {
  let installation: Awaited<ReturnType<typeof verifyGitInstallation>> = null;
  for (const candidate of candidates) { if (!installation) installation = await verifyGitInstallation(candidate); }
  if (!installation) throw new Error('test_git_installation_unavailable');

  const temporaryRoot = await mkdtemp(join(tmpdir(), 'codryn-r4-before-prepared-'));
  const started = Date.now();
  const phases: string[] = [];
  const remaining = (limitMs: number) => Math.max(1, Math.min(limitMs, started + 70_000 - Date.now()));
  const phase = (name: string) => {
    phases.push(name + '=' + (Date.now() - started) + 'ms');
    if (remaining(2) <= 1) throw new Error('probe_budget_exhausted');
  };
  const repo = join(temporaryRoot, 'repo');


  const reportPath = join(temporaryRoot, 'created-child.txt');
  const neverReleasePath = join(temporaryRoot, 'release-never-created');
  const markerPath = join(repo, 'child-entered.txt');
  const outcomePath = join(temporaryRoot, 'host-outcome.json');
  const workerPath = join(temporaryRoot, 'r4-git-worker.ps1');
  const workerIdentityPath = join(temporaryRoot, 'worker-identity.txt');
  const sourceJobPath = join(process.cwd(), 'backend', 'infrastructure', 'src', 'process', 'r4-git-job.cs');
  const sourceWorkerPath = join(process.cwd(), 'backend', 'infrastructure', 'src', 'process', 'r4-git-worker.ps1');
  const jobPath = join(temporaryRoot, 'r4-git-job.test-hook.cs');
  const observerPath = join(temporaryRoot, 'independent-observer.ps1');
  const readyPath = join(temporaryRoot, 'observer-ready.txt');
  const observerResultPath = join(temporaryRoot, 'observer-result.txt');
  const fakeInstallRoot = join(temporaryRoot, 'controlled-git');
  const fakeBin = join(fakeInstallRoot, 'mingw64', 'bin');
  const fakeExecutable = join(fakeBin, 'git.exe');
  const spec = {
    executable: fakeExecutable,
    expectedVersion: installation.version,
    args: ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `[IO.File]::WriteAllText('${markerPath.replaceAll("'", "''")}', 'started'); Start-Sleep -Seconds 30`],
    cwd: repo,
    environment: { SystemRoot: systemRoot, PATH: process.env.PATH ?? '' },
    timeoutMs: 35_000,
    maxOutputBytes: 64 * 1024
  };

  let host: ReturnType<typeof spawn> | undefined;
  let hostClosed: Promise<void> | undefined;
  let observer: ReturnType<typeof spawn> | undefined;
  let observerClosed: Promise<void> | undefined;
  let workerPid: number | undefined;
  const hostErrorChunks: Buffer[] = [];
  const observerErrorChunks: Buffer[] = [];
  let stoppedWorker = false;
  const stopExactWorker = (identity: { pid: number; creationFileTime: string }, timeout: number) => {
    const command = '$process = Get-Process -Id ' + identity.pid + ' -ErrorAction SilentlyContinue; ' +
      'if (!$process -or $process.StartTime.ToFileTimeUtc().ToString() -cne ' +
      "'" + identity.creationFileTime + "'" + ') { exit 7 }; Stop-Process -InputObject $process -Force -ErrorAction Stop';
    execFileSync(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command],
      { windowsHide: true, stdio: 'ignore', timeout });
    stoppedWorker = true;
  };

  let workerIdentity: { pid: number; creationFileTime: string } | undefined;
  const readWorkerIdentity = async () => {
    const [pid, creation] = (await readFile(workerIdentityPath, 'utf8')).trim().split('|');
    if (!pid || !creation || !/^[1-9]\d*$/u.test(pid) || !/^\d{1,20}$/u.test(creation)) {
      throw new Error('probe_worker_identity_invalid');
    }
    return { pid: Number(pid), creationFileTime: creation };
  };
  try {
    phase('repository_setup');
    await mkdir(repo);
    execFileSync(installation.executable, ['init', '--quiet', repo], { windowsHide: true, timeout: remaining(10_000) });
    await writeFile(join(repo, 'file.txt'), 'unchanged until resumed\n', 'utf8');
    const before = await gitState(installation.executable, repo);
    phase('probe_setup');
    await mkdir(fakeBin, { recursive: true });
    await copyFile(powershell, fakeExecutable);
    const canonicalFakeExecutable = await realpath(fakeExecutable);
    const fakeHash = createHash('sha256').update(await readFile(canonicalFakeExecutable)).digest('hex');
    const fakeInstallation: VerifiedGitInstallation = {
      executable: canonicalFakeExecutable,
      installRoot: fakeInstallRoot,
      layout: 'mingw64',
      version: installation.version,
      sha256: fakeHash
    };
    spec.executable = canonicalFakeExecutable;

    const workerSource = await readFile(sourceWorkerPath, 'utf8');
    const firstWorkerStatement = "$ErrorActionPreference = 'Stop'";
    expect(workerSource).toContain(firstWorkerStatement);
    const workerIdentityLiteral = "'" + workerIdentityPath.replaceAll("'", "''") + "'";
    await writeFile(workerPath, workerSource.replace(firstWorkerStatement, [
      firstWorkerStatement,
      '$creation = (Get-Process -Id $PID).StartTime.ToFileTimeUtc()',
      '$identityPath = ' + workerIdentityLiteral,
      '[IO.File]::WriteAllText($identityPath + ".tmp", "$PID|$creation")',
      '[IO.File]::Move($identityPath + ".tmp", $identityPath)'
    ].join('\n')), 'utf8');
    const originalJob = await readFile(sourceJobPath, 'utf8');
    const insertionPoint = 'ProcessCreated=true; } finally';
    if (originalJob.split(insertionPoint).length !== 2) throw new Error('probe_createprocess_insertion_point_changed');
    const reportLiteral = JSON.stringify(reportPath);
    const releaseLiteral = JSON.stringify(neverReleasePath);
    const testOnlyBarrier = `ProcessCreated=true; long probeCreation,probeExit,probeKernel,probeUser; if(!GetProcessTimes(pi.hProcess,out probeCreation,out probeExit,out probeKernel,out probeUser))throw new Win32Exception(Marshal.GetLastWin32Error()); File.WriteAllText(${reportLiteral},pi.dwProcessId.ToString()+"|"+probeCreation.ToString()); while(!File.Exists(${releaseLiteral}))Thread.Sleep(10); } finally`;
    await writeFile(jobPath, originalJob.replace(insertionPoint, testOnlyBarrier), 'utf8');

    const observerInterop = [
      'using System;',
      'using System.Runtime.InteropServices;',
      'public static class R4CrashProbeObserver {',
      ' [DllImport("kernel32.dll", SetLastError=true)] public static extern IntPtr OpenProcess(uint access, bool inherit, int pid);',
      ' [DllImport("kernel32.dll", SetLastError=true)] public static extern bool GetProcessTimes(IntPtr process, out long creation, out long exit, out long kernel, out long user);',
      ' [DllImport("kernel32.dll", SetLastError=true)] public static extern uint WaitForSingleObject(IntPtr handle, uint timeout);',
      ' [DllImport("kernel32.dll", SetLastError=true)] public static extern bool CloseHandle(IntPtr handle);',
      '}'
    ].join('\n');
    const observerSource = `param([Parameter(Mandatory=$true)][string]$ProcessId,[Parameter(Mandatory=$true)][string]$ExpectedCreation,[Parameter(Mandatory=$true)][string]$ReadyPath,[Parameter(Mandatory=$true)][string]$ResultPath)
$ErrorActionPreference = 'Stop'
$interop = @"
${observerInterop}
"@
Add-Type -TypeDefinition $interop
$handle = [R4CrashProbeObserver]::OpenProcess(0x00100000 -bor 0x1000, $false, [int]$ProcessId)
if ($handle -eq [IntPtr]::Zero) { throw 'observer_open_process_failed' }
try {
  [long]$creation = 0; [long]$exit = 0; [long]$kernel = 0; [long]$user = 0
  if (-not [R4CrashProbeObserver]::GetProcessTimes($handle, [ref]$creation, [ref]$exit, [ref]$kernel, [ref]$user)) { throw 'observer_get_process_times_failed' }
  if ($creation.ToString() -cne $ExpectedCreation) { throw 'observer_identity_mismatch' }
  [IO.File]::WriteAllText($ReadyPath, $creation.ToString())
  $wait = [R4CrashProbeObserver]::WaitForSingleObject($handle, 30000)
  [IO.File]::WriteAllText($ResultPath, $wait.ToString())
  if ($wait -ne 0) { exit 3 }
} finally { [void][R4CrashProbeObserver]::CloseHandle($handle) }
`;
    await writeFile(observerPath, observerSource, 'utf8');

    const moduleUrl = new URL('../src/git/windows-git-mutation-executor.ts', import.meta.url).href;
    const coordinatorUrl = new URL('../src/git/git-resource-coordinator.ts', import.meta.url).href;
    const hostScript = `
      import { writeFile } from 'node:fs/promises';
      const request = JSON.parse(Buffer.from(process.argv[1], 'base64').toString('utf8'));
      const { WindowsGitMutationExecutor, getCurrentProcessIdentity, inspectProcess } = await import(request.moduleUrl);
      const { GitResourceCoordinator, resolveGitResource } = await import(request.coordinatorUrl);
      const executor = new WindowsGitMutationExecutor({ verifyExecutable: async () => request.installation, workerPath: request.workerPath, jobPath: request.jobPath });
      const coordinator = new GitResourceCoordinator({ profileId: request.profileId, getCurrentProcessIdentity, inspectProcess });
      const resource = await resolveGitResource(request.commonDir);
      let result;
      try {
        await coordinator.withExclusive(resource, 'crash-before-prepared', new AbortController().signal, async (lease) => {
          result = await executor.run(request.spec, lease, new AbortController().signal);
          await writeFile(request.outcomePath, JSON.stringify({ status: result.status, failureCode: result.failureCode, hasIdentity: Boolean(result.processIdentity), terminationConfirmed: result.terminationConfirmed }));
          return result;
        });
      } catch (error) {
        await writeFile(request.outcomePath, JSON.stringify({ status: result?.status ?? null, failureCode: result?.failureCode ?? null, hasIdentity: Boolean(result?.processIdentity), coordinatorError: error instanceof Error ? error.message : 'unknown' }));
      }
    `;
    const encodedRequest = Buffer.from(JSON.stringify({
      moduleUrl,
      coordinatorUrl,
      commonDir: join(repo, '.git'),
      workerPath,
      jobPath,
      installation: fakeInstallation,
      spec,
      outcomePath,
      profileId: `create-before-prepared-${Date.now()}`
    }), 'utf8').toString('base64');
    phase('launch_host');
    host = spawn(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', hostScript, encodedRequest], { cwd: process.cwd(), windowsHide: true, shell: false, stdio: ['ignore', 'ignore', 'pipe'] });
    host.stderr?.on('data', (chunk: Buffer) => hostErrorChunks.push(chunk));
    hostClosed = new Promise<void>((resolve, reject) => { host?.once('error', reject); host?.once('close', () => resolve()); });

    phase('wait_for_worker_launch');
    const hasHostExited = () => host?.exitCode != null || host?.signalCode != null;
    await waitForFile(workerIdentityPath, remaining(25_000), hasHostExited);
    workerIdentity = await readWorkerIdentity();
    phase('wait_for_child_creation');
    const report = await waitForFile(reportPath, remaining(30_000), hasHostExited);
    const [pidText, creationFileTime] = report.trim().split('|');
    const childIdentity = { pid: Number(pidText), creationFileTime: creationFileTime ?? '' };
    expect(Number.isInteger(childIdentity.pid) && childIdentity.pid > 0).toBe(true);
    expect(/^\d{1,20}$/u.test(childIdentity.creationFileTime)).toBe(true);

    phase('launch_observer');
    observer = spawn(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', observerPath, String(childIdentity.pid), childIdentity.creationFileTime, readyPath, observerResultPath], { cwd: temporaryRoot, windowsHide: true, shell: false, stdio: ['ignore', 'ignore', 'pipe'] });
    observerClosed = new Promise<void>((resolve, reject) => { observer?.once('error', reject); observer?.once('close', () => resolve()); });
    observer.stderr?.on('data', (chunk: Buffer) => observerErrorChunks.push(chunk));
    phase('wait_for_observer_ready');
    await waitForFile(readyPath, remaining(10_000), () => observer?.exitCode != null || observer?.signalCode != null);
    phase('verify_process_identities');
    const observerIdentity = await getProcessIdentity(childIdentity.pid);
    expect(observerIdentity.creationFileTime).toBe(childIdentity.creationFileTime);
    expect(await inspectProcess(observerIdentity)).toBe('running');

    const hostPid = host.pid;
    expect(hostPid).toBeDefined();
    let workerText = '';
    const findWorker = `$worker = Get-CimInstance Win32_Process -Filter 'ParentProcessId = ${hostPid}' | Where-Object { $_.Name -ieq 'powershell.exe' -and $_.CommandLine -like '*r4-git-worker.ps1*' } | Select-Object -First 1; if ($worker) { $worker.ProcessId }`;
    const workerDeadline = Date.now() + 10_000;
    while (!workerText && Date.now() < workerDeadline) {
      workerText = execFileSync(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', findWorker], { encoding: 'utf8', windowsHide: true, timeout: 5_000 }).trim();
      if (!workerText) await new Promise((resolve) => setTimeout(resolve, 50));
    }
    expect(workerText).toMatch(/^\d+$/u);
    workerPid = Number(workerText);
    expect(workerPid).toBe(workerIdentity.pid);
    expect(await getProcessIdentity(workerPid)).toEqual(workerIdentity);
    expect(await inspectProcess(workerIdentity)).toBe('running');
    phase('terminate_observed_worker');
    stopExactWorker(workerIdentity, remaining(5_000));

    phase('wait_for_suspended_child_exit');
    await waitForFile(observerResultPath, remaining(20_000), () => observer?.exitCode != null || observer?.signalCode != null);
    expect((await readFile(observerResultPath, 'utf8')).trim()).toBe('0');
    phase('wait_for_host_exit');
    await withDeadline(hostClosed, remaining(10_000), 'probe_host_close_timeout');
    phase('wait_for_observer_exit');
    await withDeadline(observerClosed, remaining(5_000), 'probe_observer_close_timeout');
    phase('validate_recovery');
    const outcome = JSON.parse(await readFile(outcomePath, 'utf8')) as Record<string, unknown>;
    expect(outcome.status).toBe('indeterminate');
    expect(outcome.hasIdentity).toBe(false);
    expect(outcome.coordinatorError).toBe('R4_GIT_RECOVERY_REQUIRED');
    expect(await readOptional(markerPath)).toBeNull();
    expect(await gitState(installation.executable, repo)).toEqual(before);

    const resource = await resolveGitResource(join(repo, '.git'));
    const recovery = new GitResourceCoordinator({ profileId: 'independent-recovery', getCurrentProcessIdentity, inspectProcess }).withExclusive(resource, 'must-remain-blocked', new AbortController().signal, async (lease) => {
      await lease.recordNotStarted();
      return true;
    });
    await expect(recovery).rejects.toThrow('R3_PROJECT_BUSY');
  } catch (error) {
    const outcomeText = await readFile(outcomePath, 'utf8').catch(() => 'no-host-outcome');
    const hostErrors = Buffer.concat(hostErrorChunks).toString('utf8').slice(0, 1000);
    const observerErrors = Buffer.concat(observerErrorChunks).toString('utf8').slice(0, 1000);
    throw new Error(['probe_failed', phases.join(', '), outcomeText, hostErrors, observerErrors].filter(Boolean).join('\n'), { cause: error });
  } finally {
    if (host && host.exitCode === null && host.signalCode === null) host.kill();
    if (observer && observer.exitCode === null && observer.signalCode === null) observer.kill();
    workerIdentity ??= await readWorkerIdentity().catch(() => undefined);
    if (workerIdentity && !stoppedWorker) {
      try { stopExactWorker(workerIdentity, 5_000); }
      catch { /* Cleanup is best effort after process termination. */ }
    }
    await Promise.all([
      hostClosed && withDeadline(hostClosed, 5_000, 'probe_cleanup_host_timeout').catch(() => undefined),
      observerClosed && withDeadline(observerClosed, 5_000, 'probe_cleanup_observer_timeout').catch(() => undefined)
    ]);
    await withDeadline(rm(temporaryRoot, { recursive: true, force: true }), 5_000, 'probe_cleanup_files_timeout');
  }
}, 90_000);
