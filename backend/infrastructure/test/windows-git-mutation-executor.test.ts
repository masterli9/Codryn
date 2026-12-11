import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { getCurrentProcessIdentity, getProcessIdentity, inspectProcess, verifyGitInstallation, WindowsGitMutationExecutor } from '../src/git/windows-git-mutation-executor.js';
import type { VerifiedGitInstallation } from '../src/git/windows-git-mutation-executor.js';
import { GitResourceCoordinator, resolveGitResource } from '../src/git/git-resource-coordinator.js';

const candidates = [
  'C:\\Program Files\\Git\\mingw64\\bin\\git.exe',
  'C:\\Program Files\\Git\\ucrt64\\bin\\git.exe',
  ...(process.env.PATH ?? '').split(delimiter).flatMap(folder => ['mingw64', 'ucrt64'].map(layout => join(folder, '..', layout, 'bin', 'git.exe'))),
  ...(['ProgramFiles', 'ProgramW6432'].flatMap((key) => {
    const root = process.env[key];
    return root ? [join(root, 'WindowsApps', 'OpenAI.CodexPrimaryRuntime.v26-1201-1055-0_26.1201.1055.0_x64__3k8sg7r9htsxt', 'dependencies', 'native', 'git', 'ucrt64', 'bin', 'git.exe')] : [];
  }))
];

function terminateWorkerAndWaitForTarget(shell: string, worker: { pid: number; creationFileTime: string }, target: { pid: number; creationFileTime: string }) {
  const source = `using System; using System.Runtime.InteropServices; public static class R4CrashObserver {
    const uint QUERY=0x1000, SYNCHRONIZE=0x00100000, TERMINATE=0x0001, WAIT_OBJECT_0=0;
    [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint access,bool inherit,uint pid);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool GetProcessTimes(IntPtr process,out long creation,out long exit,out long kernel,out long user);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool TerminateProcess(IntPtr process,uint code);
    [DllImport("kernel32.dll", SetLastError=true)] static extern uint WaitForSingleObject(IntPtr handle,uint milliseconds);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    static bool Match(IntPtr handle,string expected) { long c,e,k,u; return GetProcessTimes(handle,out c,out e,out k,out u) && c.ToString()==expected; }
    public static string StopWorkerAndWaitForTarget(int workerPid,string workerCreation,int targetPid,string targetCreation,int timeoutMs) {
      IntPtr target=OpenProcess(QUERY|SYNCHRONIZE,false,(uint)targetPid); IntPtr worker=OpenProcess(QUERY|SYNCHRONIZE|TERMINATE,false,(uint)workerPid);
      try { bool targetMatch=target!=IntPtr.Zero && Match(target,targetCreation); bool workerMatch=worker!=IntPtr.Zero && Match(worker,workerCreation);
        bool terminated=workerMatch && targetMatch && TerminateProcess(worker,0xdead); bool workerStopped=terminated && WaitForSingleObject(worker,(uint)timeoutMs)==WAIT_OBJECT_0;
        bool targetStopped=workerStopped && WaitForSingleObject(target,(uint)timeoutMs)==WAIT_OBJECT_0;
        char quote=(char)34;return "{"+quote+"workerIdentityMatched"+quote+":"+(workerMatch?"true":"false")+","+quote+"targetIdentityMatched"+quote+":"+(targetMatch?"true":"false")+","+quote+"workerStopped"+quote+":"+(workerStopped?"true":"false")+","+quote+"targetStopped"+quote+":"+(targetStopped?"true":"false")+"}";
      } finally { if(worker!=IntPtr.Zero)CloseHandle(worker);if(target!=IntPtr.Zero)CloseHandle(target); }
    }
  }`;
  const encoded = Buffer.from(source, 'utf8').toString('base64');
  const command = `$source=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encoded}')); Add-Type -TypeDefinition $source | Out-Null; [R4CrashObserver]::StopWorkerAndWaitForTarget(${worker.pid},'${worker.creationFileTime}',${target.pid},'${target.creationFileTime}',15000)`;
  const output = execFileSync(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8', windowsHide: true }).trim();
  try { return JSON.parse(output) as {
    workerIdentityMatched: boolean; targetIdentityMatched: boolean; workerStopped: boolean; targetStopped: boolean;
  }; } catch { throw new Error(`observer_invalid_json:${output}`); }
}

async function fixture(knownInstallation?: Awaited<ReturnType<typeof verifyGitInstallation>>) {
  let installation = knownInstallation ?? null;
  for (const candidate of candidates) { if (!installation) installation = await verifyGitInstallation(candidate); }
  if (!installation) throw new Error('test_git_installation_unavailable');
  const directory = await mkdtemp(join(tmpdir(), 'codryn-r4-mutation-'));
  execFileSync(installation.executable, ['init', '--quiet', directory], { windowsHide: true });
  await writeFile(join(directory, 'file.txt'), 'staged by protected Git\n', 'utf8');
  return {
    installation,
    directory,
    spec: {
      executable: installation.executable,
      expectedVersion: installation.version,
      args: ['add', '--', 'file.txt'],
      cwd: directory,
      environment: { SystemRoot: process.env.SystemRoot ?? 'C:\\Windows', PATH: process.env.PATH ?? '' },
      timeoutMs: 10_000,
      maxOutputBytes: 64 * 1024
    } as const
  };
}

describe('WindowsGitMutationExecutor', () => {
  it('fails closed before process creation when the installation proof is absent', async () => {
    const current = await fixture();
    const verifyExecutable = vi.fn(async () => null);
    const executor = new WindowsGitMutationExecutor({ verifyExecutable });
    const lease = { operationId: 'test', recordPrepared: vi.fn(), recordStopped: vi.fn(), recordNotStarted: vi.fn() };

    const result = await executor.run(current.spec, lease, AbortSignal.timeout(2_000));

    expect(result.status).toBe('unsupported');
    expect(verifyExecutable).toHaveBeenCalledWith(current.installation.executable);
    expect(lease.recordPrepared).not.toHaveBeenCalled();
    expect(lease.recordStopped).not.toHaveBeenCalled();
    expect(lease.recordNotStarted).toHaveBeenCalledTimes(1);
    await rm(current.directory, { recursive: true, force: true });
  });

  it('rejects invalid limits and unsafe environment before verification', async () => {
    const verifyExecutable = vi.fn(async () => null);
    const executor = new WindowsGitMutationExecutor({ verifyExecutable });
    const lease = { operationId: 'test', recordPrepared: vi.fn(), recordStopped: vi.fn(), recordNotStarted: vi.fn() };

    const result = await executor.run({ executable: 'C:\\Git\\bin\\git.exe', expectedVersion: 'git version 2.56.0', args: ['add'], cwd: 'C:\\repo', timeoutMs: 0, maxOutputBytes: 64, environment: { PATH: 'x', GIT_CONFIG_COUNT: '1' } }, lease, new AbortController().signal);

    expect(result.status).toBe('failed');
    expect(result.failureCode).toBe('invalid_request');
    expect(verifyExecutable).not.toHaveBeenCalled();
  });

  it('does not authorize start if durable lease preparation fails', async () => {
    const current = await fixture();
    const verifyExecutable = vi.fn(async () => current.installation);
    const executor = new WindowsGitMutationExecutor({ verifyExecutable });
    const lease = { operationId: 'test', recordPrepared: vi.fn(async () => { throw new Error('store unavailable'); }), recordStopped: vi.fn(), recordNotStarted: vi.fn() };

    const result = await executor.run(current.spec, lease, new AbortController().signal);

    expect(['failed', 'indeterminate']).toContain(result.status);
    expect(result.terminationConfirmed).toBe(true);
    expect(lease.recordPrepared).toHaveBeenCalledTimes(1);
    expect(lease.recordStopped).not.toHaveBeenCalled();
    expect(lease.recordNotStarted).toHaveBeenCalledTimes(1);
    expect(execFileSync(current.installation.executable, ['status', '--porcelain'], { cwd: current.directory, encoding: 'utf8' })).toContain('?? file.txt');
    await rm(current.directory, { recursive: true, force: true });
  });

  it('reports indeterminate if the stopped transition cannot be durably recorded', async () => {
    const current = await fixture();
    const verifyExecutable = vi.fn(async () => current.installation);
    const executor = new WindowsGitMutationExecutor({ verifyExecutable });
    const lease = { operationId: 'test', recordPrepared: vi.fn(async () => undefined), recordStopped: vi.fn(async () => { throw new Error('store unavailable'); }), recordNotStarted: vi.fn() };

    const result = await executor.run(current.spec, lease, new AbortController().signal);

    expect(result.status).toBe('indeterminate');
    expect(execFileSync(current.installation.executable, ['status', '--porcelain'], { cwd: current.directory, encoding: 'utf8' })).toContain('A  file.txt');
    await rm(current.directory, { recursive: true, force: true });
  });

  it('preserves maximum-sized binary stdin and raw stdout bytes through the real protected Git process', async () => {
    const current = await fixture();
    const payload = Buffer.alloc(16 * 1024 + 1);
    for (let index = 0; index < payload.length; index++) payload[index] = (index + (index >>> 12)) % 256;
    const executor = new WindowsGitMutationExecutor({ verifyExecutable: async () => current.installation });
    const result = await executor.run({ ...current.spec, args: ['hash-object', '--stdin'], stdin: payload }, {
      operationId: 'bytes',
      recordPrepared: async () => undefined,
      recordStopped: async () => undefined,
      recordNotStarted: async () => undefined
    }, new AbortController().signal);
    const expected = execFileSync(current.installation.executable, ['hash-object', '--stdin'], { input: payload, encoding: 'buffer', windowsHide: true });
    expect(result.status).toBe('completed');
    expect(result.stdout).toEqual(expected);
    expect(result.terminationConfirmed).toBe(true);
    await rm(current.directory, { recursive: true, force: true });
  });

  it('fails delivery when Git exits normally before receiving stdin', async () => {
    const current = await fixture();
    const jobSource = join(process.cwd(), 'backend', 'infrastructure', 'src', 'process', 'r4-git-job.cs');
    const jobPath = join(current.directory, 'r4-git-job.test-hook.cs');
    const writerEntry = 'var buffer=new byte[4096];';
    const source = await readFile(jobSource, 'utf8');
    expect(source).toContain(writerEntry);
    try {
      // Git exits without reading stdin. Start the writer only after that exit.
      await writeFile(jobPath, source.replace(writerEntry,
        'if (WaitForSingleObject(pi.hProcess, 5000) != WAIT_OBJECT_0) throw new InvalidOperationException("test_exit_unobserved"); ' + writerEntry));
      const executor = new WindowsGitMutationExecutor({ verifyExecutable: async () => current.installation, jobPath });
      const lease = {
        operationId: 'incomplete-input',
        recordPrepared: vi.fn(async () => undefined),
        recordStopped: vi.fn(async () => undefined),
        recordNotStarted: vi.fn(async () => undefined)
      };

      const result = await executor.run({
        ...current.spec, args: ['--version'], stdin: Buffer.alloc(16 * 1024 + 1, 0x78)
      }, lease, new AbortController().signal);

      expect(result).toMatchObject({ status: 'failed', failureCode: 'input_failed', exitCode: 0, terminationConfirmed: true });
      expect(lease.recordStopped).toHaveBeenCalledOnce();
      expect(lease.recordNotStarted).not.toHaveBeenCalled();
    } finally { await rm(current.directory, { recursive: true, force: true }); }
  });

  it('passes a private index as a dedicated parameter to the real protected Git process', async () => {
    const current = await fixture();
    const index = join(current.directory, '.git', 'codryn-index-ba0ea661-e47c-4043-a31b-035b00882783');
    const executor = new WindowsGitMutationExecutor({ verifyExecutable: async () => current.installation });
    try {
      const result = await executor.run({ ...current.spec, index }, {
        operationId: 'private-index',
        recordPrepared: async () => undefined,
        recordStopped: async () => undefined,
        recordNotStarted: async () => undefined
      }, new AbortController().signal);
      expect(result.status).toBe('completed');
      await expect(readFile(index)).resolves.toEqual(expect.any(Buffer));
      await expect(readFile(join(current.directory, '.git', 'index'))).rejects.toMatchObject({ code: 'ENOENT' });
    } finally { await rm(current.directory, { recursive: true, force: true }); }
  });

  it('reports the current Node process identity and does not confuse it with the PowerShell helper', async () => {
    const identity = await getCurrentProcessIdentity();
    expect(identity.pid).toBe(process.pid);
    expect(identity.creationFileTime).toMatch(/^\d+$/);
    expect(await inspectProcess(identity)).toBe('running');
  });

  it('retains raw stderr bytes for a Git command failure', async () => {
    const current = await fixture();
    const executor = new WindowsGitMutationExecutor({ verifyExecutable: async () => current.installation });
    const result = await executor.run({ ...current.spec, args: ['not-a-real-git-subcommand'] }, {
      operationId: 'stderr', recordPrepared: async () => undefined, recordStopped: async () => undefined, recordNotStarted: async () => undefined
    }, new AbortController().signal);
    expect(result.status).toBe('failed');
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr.toString('utf8')).toContain('not-a-real-git-subcommand');
    expect(result.terminationConfirmed).toBe(true);
    await rm(current.directory, { recursive: true, force: true });
  });

  it('runs a protected mutation with each available direct Git installation', async () => {
    const installations: VerifiedGitInstallation[] = [];
    for (const candidate of candidates) {
      const installation = await verifyGitInstallation(candidate);
      if (installation && !installations.some((existing) => existing.version === installation.version && existing.executable === installation.executable)) installations.push(installation);
    }
    expect(installations.length).toBeGreaterThanOrEqual(2);
    for (const installation of installations) {
      const current = await fixture(installation);
      const executor = new WindowsGitMutationExecutor({ verifyExecutable: async () => installation });
      const result = await executor.run(current.spec, {
        operationId: `direct-${installation.version}`,
        recordPrepared: async () => undefined,
        recordStopped: async () => undefined,
        recordNotStarted: async () => undefined
      }, new AbortController().signal);
      expect(result.status).toBe('completed');
      expect(result.terminationConfirmed).toBe(true);
      expect(execFileSync(installation.executable, ['status', '--porcelain'], { cwd: current.directory, encoding: 'utf8' })).toContain('A  file.txt');
      await rm(current.directory, { recursive: true, force: true });
    }
  });

  it('handles an asynchronous worker spawn error without leaving the lease prepared', async () => {
    const current = await fixture();
    const executor = new WindowsGitMutationExecutor({ verifyExecutable: async () => current.installation, shellPath: join(current.directory, 'missing-powershell.exe') });
    const lease = { operationId: 'spawn-failure', recordPrepared: vi.fn(), recordStopped: vi.fn(), recordNotStarted: vi.fn() };
    const result = await executor.run(current.spec, lease, new AbortController().signal);
    expect(result.status).toBe('failed');
    expect(result.failureCode).toBe('worker_start_failed');
    expect(result.terminationConfirmed).toBe(true);
    expect(lease.recordPrepared).not.toHaveBeenCalled();
    expect(lease.recordStopped).not.toHaveBeenCalled();
    expect(lease.recordNotStarted).toHaveBeenCalledTimes(1);
    await rm(current.directory, { recursive: true, force: true });
  });

  it('enforces timeout during a blocked stdin write under Job Object and child-process policy', async () => {
    const root = process.env.SystemRoot ?? 'C:\\Windows';
    const shell = join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const helper = join(process.cwd(), 'backend', 'infrastructure', 'src', 'process', 'r4-git-worker.ps1');
    const job = join(process.cwd(), 'backend', 'infrastructure', 'src', 'process', 'r4-git-job.cs');
    const childAttemptMarker = join(tmpdir(), `codryn-r4-child-policy-${Date.now()}.txt`);
    const proof = { sha256: createHash('sha256').update(await readFile(shell)).digest('hex') };
    const command = Buffer.from(JSON.stringify({
      mode: 'test-probe', executable: shell, proof,
      args: ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `$marker='${childAttemptMarker.replaceAll("'", "''")}'; try { [Diagnostics.Process]::Start($env:ComSpec) | Out-Null; [IO.File]::WriteAllText($marker,'child_allowed') } catch { [IO.File]::WriteAllText($marker,'child_blocked') }; [Threading.Thread]::Sleep(30000)`],
      cwd: process.cwd(), environment: { SystemRoot: root, ComSpec: process.env.ComSpec ?? join(root, 'System32', 'cmd.exe'), PATH: process.env.PATH ?? '' },
      stdin: Buffer.alloc(8 * 1024, 0x78).toString('base64'), timeoutMs: 1_500, maxOutputBytes: 4096
    }), 'utf8').toString('base64');
    const child = spawn(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', helper, '-JobPath', job, '-CommandJson', command], { cwd: process.cwd(), windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'pipe'] });
    let pending = '';
    const errors: Buffer[] = [];
    child.stderr.on('data', (chunk: Buffer) => errors.push(chunk));
    const protocol: string[] = [];
    const resultPromise = new Promise<Record<string, unknown>>((resolveResult, rejectResult) => {
      child.once('error', rejectResult);
      child.stdout.on('data', (chunk: Buffer) => {
        pending += chunk.toString('utf8');
        for (;;) {
          const index = pending.indexOf('\n'); if (index < 0) break;
          const line = pending.slice(0, index); pending = pending.slice(index + 1);
          let message: Record<string, unknown>; try { message = JSON.parse(line) as Record<string, unknown>; } catch { rejectResult(new Error('worker_probe_invalid_json')); return; }
          protocol.push(String(message.type ?? 'no_type'));
          if (message.type === 'prepared') child.stdin.write('start\n', 'utf8');
          if (message.type === 'result') resolveResult(message);
          if (message.type === 'error') rejectResult(new Error(String(message.code)));
        }
      });
      child.once('close', () => rejectResult(new Error(`worker_probe_closed_without_result:${protocol.join(',')}`)));
    });
    const response = await Promise.race([resultPromise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`worker_probe_timeout:${protocol.join(',')}:${Buffer.concat(errors).toString('utf8').slice(0, 400)}`)), 15_000))]).catch((error: unknown) => { child.kill(); throw error; });
    await new Promise<void>((resolveClose) => child.once('close', () => resolveClose()));
    expect(response.stopReason).toBe('timed_out');
    expect(response.terminationConfirmed).toBe(true);
    expect(await readFile(childAttemptMarker, 'utf8')).toBe('child_blocked');
    await rm(childAttemptMarker, { force: true });
  }, 60_000);

  it.each(['before-record', 'after-record'] as const)('stops the suspended Git process after a hard host exit %s', async (phase) => {
    const current = await fixture();
    const identityPath = join(current.directory, 'host-crash-identity.json');
    const recordPath = join(current.directory, 'host-crash-recorded');
    const releasePath = join(current.directory, 'host-crash-release');
    const moduleUrl = pathToFileURL(join(process.cwd(), 'backend', 'infrastructure', 'src', 'git', 'windows-git-mutation-executor.ts')).href;
    const coordinatorUrl = pathToFileURL(join(process.cwd(), 'backend', 'infrastructure', 'src', 'git', 'git-resource-coordinator.ts')).href;
    const profileId = `crash-${phase}-${Date.now()}`;
    const request = Buffer.from(JSON.stringify({
      moduleUrl,
      coordinatorUrl,
      installation: current.installation,
      spec: current.spec,
      identityPath,
      recordPath,
      releasePath,
      profileId,
      phase
    }), 'utf8').toString('base64');
    const script = `
      import { readFile, writeFile } from 'node:fs/promises';
      const request = JSON.parse(Buffer.from(process.argv[1], 'base64').toString('utf8'));
      const { WindowsGitMutationExecutor, getCurrentProcessIdentity, inspectProcess } = await import(request.moduleUrl);
      const { GitResourceCoordinator, resolveGitResource } = await import(request.coordinatorUrl);
      const executor = new WindowsGitMutationExecutor({ verifyExecutable: async () => request.installation });
      const coordinator = new GitResourceCoordinator({ profileId: request.profileId, getCurrentProcessIdentity, inspectProcess });
      const resource = await resolveGitResource(request.spec.cwd);
      const waitForRelease = async () => {
        while (true) { try { await readFile(request.releasePath); return; } catch { await new Promise((resolve) => setTimeout(resolve, 25)); } }
      };
      await coordinator.withExclusive(resource, 'host-crash', new AbortController().signal, async (lease) => {
        const wrappedLease = {
          operationId: lease.operationId,
          recordPrepared: async (identity) => {
            await writeFile(request.identityPath, JSON.stringify(identity));
            if (request.phase === 'after-record') {
              await lease.recordPrepared(identity);
              await writeFile(request.recordPath, 'prepared');
            }
            await waitForRelease();
            if (request.phase === 'before-record') throw new Error('test killed worker before durable record');
          },
          recordStopped: (identity) => lease.recordStopped(identity),
          recordNotStarted: (identity) => lease.recordNotStarted(identity)
        };
        await executor.run(request.spec, wrappedLease, new AbortController().signal);
      });
    `;
    const child = spawn(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', script, request], { cwd: process.cwd(), windowsHide: true, shell: false, stdio: 'ignore' });
    const stopped = new Promise<void>((resolve) => child.once('close', () => resolve()));
    let identity: { pid: number; creationFileTime: string } | undefined;
    const deadline = Date.now() + 10_000;
    while (!identity && Date.now() < deadline) {
      try { identity = JSON.parse(await readFile(identityPath, 'utf8')) as typeof identity; }
      catch { await new Promise((resolve) => setTimeout(resolve, 50)); }
    }
    expect(identity).toBeDefined();
    if (!identity) { child.kill(); await stopped; await rm(current.directory, { recursive: true, force: true }); return; }
    const recorded = await access(recordPath).then(() => true, () => false);
    if (phase === 'before-record') expect(recorded).toBe(false);
    if (phase === 'after-record') {
      const recordDeadline = Date.now() + 10_000;
      while (Date.now() < recordDeadline && !(await access(recordPath).then(() => true, () => false))) await new Promise((resolve) => setTimeout(resolve, 25));
      expect(await access(recordPath).then(() => true, () => false)).toBe(true);
    }
    const shell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const workerIdText = execFileSync(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `$worker = Get-CimInstance Win32_Process -Filter 'ParentProcessId = ${child.pid}' | Where-Object { $_.Name -ieq 'powershell.exe' -and $_.CommandLine -like '*r4-git-worker.ps1*' } | Select-Object -First 1; if ($worker) { $worker.ProcessId }`], { encoding: 'utf8', windowsHide: true }).trim();
    expect(workerIdText).toMatch(/^\d+$/);
    const workerIdentity = await getProcessIdentity(Number(workerIdText));
    expect(await inspectProcess(workerIdentity)).toBe('running');
    const stopObservation = terminateWorkerAndWaitForTarget(shell, workerIdentity, identity);
    await writeFile(releasePath, 'released');
    expect(stopObservation).toEqual({ workerIdentityMatched: true, targetIdentityMatched: true, workerStopped: true, targetStopped: true });
    await stopped;
    const coordinator = new GitResourceCoordinator({ profileId, getCurrentProcessIdentity, inspectProcess });
    const resource = await resolveGitResource(current.directory);
    const recovery = coordinator.withExclusive(resource, `recover-${phase}`, new AbortController().signal, async (lease) => {
      await lease.recordNotStarted();
      return true;
    });
    await expect(recovery).resolves.toBe(true);
    expect(execFileSync(current.installation.executable, ['status', '--porcelain'], { cwd: current.directory, encoding: 'utf8' })).toContain('?? file.txt');
    await rm(current.directory, { recursive: true, force: true });
  }, 60_000);
});
