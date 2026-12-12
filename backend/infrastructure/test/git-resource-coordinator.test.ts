import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { renameSync, symlinkSync } from 'node:fs';
import { mkdtemp, mkdir, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { verifyGitInstallation, WindowsGitMutationExecutor } from '../src/git/windows-git-mutation-executor.js';

const modulePromise = import('../src/git/git-resource-coordinator.js').catch(() => null);

interface TestProcessIdentity {
  readonly pid: number;
  readonly creationFileTime: string;
}

interface TestCoordinatorOptions {
  readonly profileId: string;
  readonly getCurrentProcessIdentity?: () => Promise<TestProcessIdentity>;
  readonly inspectProcess?: (identity: TestProcessIdentity) => Promise<'running' | 'stopped' | 'reused' | 'unknown'>;
  readonly databasePathForResource?: (resource: TestResource) => string;
}

interface TestResource {
  readonly commonDir: string;
  readonly identity: string;
}

interface TestLease {
  readonly operationId: string;
  recordNotStarted(identity?: TestProcessIdentity): Promise<void>;
  recordPrepared(identity: TestProcessIdentity): Promise<void>;
  recordStopped(identity: TestProcessIdentity): Promise<void>;
}

interface TestApi {
  resolveGitResource(path: string): Promise<TestResource>;
  GitResourceCoordinator: new (options: TestCoordinatorOptions) => {
    withExclusive<T>(
      resource: TestResource,
      operationId: string,
      signal: AbortSignal,
      run: (lease: TestLease) => Promise<T>,
    ): Promise<T>;
  };
}

interface TestCoordinatorInstance {
  withExclusive<T>(resource: TestResource, operationId: string, signal: AbortSignal, run: (lease: TestLease) => Promise<T>): Promise<T>;
}

async function loadApi(): Promise<TestApi> {
  const module = await modulePromise;
  expect(module?.GitResourceCoordinator).toBeTypeOf('function');
  expect(module?.resolveGitResource).toBeTypeOf('function');
  return module as unknown as TestApi;
}

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'codryn-r4-git-coordinator-'));
  const commonDir = join(root, 'common');
  await mkdir(commonDir);
  await writeFile(join(commonDir, 'HEAD'), 'ref: refs/heads/main\n');
  return { root, commonDir };
}

const firstHost = { pid: 41001, creationFileTime: '134411200000000001' };
const secondHost = { pid: 41002, creationFileTime: '134411200000000002' };
const child = { pid: 41003, creationFileTime: '134411200000000003' };
const stopped = async () => 'stopped' as const;
const running = async () => 'running' as const;
const unknown = async () => 'unknown' as const;

function coordinator(api: TestApi, profileId: string, host: TestProcessIdentity, inspectProcess: NonNullable<TestCoordinatorOptions['inspectProcess']>): TestCoordinatorInstance {
  return new api.GitResourceCoordinator({ profileId, getCurrentProcessIdentity: async () => host, inspectProcess });
}

function gitExecutable(): string {
  const wrappers = execFileSync('where.exe', ['git.exe'], { encoding: 'utf8' }).trim().split(/\r?\n/u);
  const candidates = wrappers.flatMap((wrapper) => {
    const root = resolve(dirname(wrapper), '..');
    return ['mingw64', 'ucrt64'].map((runtime) => join(root, runtime, 'bin', 'git.exe'));
  });
  for (const candidate of candidates) {
    try {
      const version = execFileSync(candidate, ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
      if (version === 'git version 2.55.0.windows.5' || version === 'git version 2.56.0.windows.4') return candidate;
    } catch { /* An unverified or unavailable installation is ignored. */ }
  }
  throw new Error('R4_GIT_INSTALL_UNVERIFIED');
}

function runGit(executable: string, cwd: string, args: readonly string[]): string {
  return execFileSync(executable, [...args], {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 5_000,
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' },
  }).trim();
}

async function waitForOutput(child: ReturnType<typeof spawn>, output: string): Promise<string> {
  let contents = '';
  const found = new Promise<string>((resolveOutput, reject) => {
    child.stdout?.on('data', (chunk: Buffer) => {
      contents += chunk.toString('utf8');
      if (contents.includes(output)) resolveOutput(contents);
    });
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`Worker exited before ${output}: ${code}; ${contents}`)));
  });
  return Promise.race([
    found,
    new Promise<string>((_, reject) => setTimeout(() => reject(new Error(`Timed out waiting for ${output}; ${contents}`)), 30_000)),
  ]);
}

describe('GitResourceCoordinator', () => {
  it('serializes two profiles that open aliases to the same physical Git common directory', async () => {
    const api = await loadApi();
    const current = await fixture();
    const git = gitExecutable();
    const mainWorktree = join(current.root, 'repo-main');
    const linkedWorktree = join(current.root, 'repo-linked');
    await mkdir(mainWorktree);
    runGit(git, mainWorktree, ['init', '-q']);
    runGit(git, mainWorktree, ['config', 'user.name', 'Codryn coordinator test']);
    runGit(git, mainWorktree, ['config', 'user.email', 'coordinator@example.invalid']);
    await writeFile(join(mainWorktree, 'file.txt'), 'initial\n');
    runGit(git, mainWorktree, ['add', '--', 'file.txt']);
    runGit(git, mainWorktree, ['commit', '-m', 'initial']);
    runGit(git, mainWorktree, ['worktree', 'add', '-q', '-b', 'linked', linkedWorktree]);
    const mainCommon = runGit(git, mainWorktree, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
    const linkedCommon = runGit(git, linkedWorktree, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
    expect(linkedCommon.toLowerCase()).toBe(mainCommon.toLowerCase());
    const alias = join(current.root, 'common-alias');
    await symlink(mainCommon, alias, 'junction');
    try {
      const realResource = await api.resolveGitResource(mainCommon);
      const aliasResource = await api.resolveGitResource(alias);
      expect(aliasResource.identity).toBe(realResource.identity);

      const moduleUrl = pathToFileURL(resolve('backend/infrastructure/src/git/git-resource-coordinator.ts')).href;
      const loaderUrl = pathToFileURL(resolve('apps/cli/src/typescript-resolution-loader.mjs')).href;
      const code = `import { GitResourceCoordinator, resolveGitResource } from ${JSON.stringify(moduleUrl)};
        const resource = await resolveGitResource(process.argv[1]);
        const coordinator = new GitResourceCoordinator({ profileId: 'profile-a' });
        await coordinator.withExclusive(resource, 'operation-owner', AbortSignal.timeout(45000), async () => {
          console.log('LEASE_ENTERED');
          await new Promise(resolve => process.stdin.once('data', resolve));
          return 'released';
        }).catch(error => { console.log('OWNER_RESULT ' + error.message); });`;
      const owner = spawn(process.execPath, [
        '--no-warnings', '--experimental-loader', loaderUrl, '--experimental-transform-types', '--input-type=module',
        '-e', code, mainCommon,
      ], { cwd: resolve('.'), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      await waitForOutput(owner, 'LEASE_ENTERED');

      const contender = new api.GitResourceCoordinator({ profileId: 'profile-b' });
      await expect(contender.withExclusive(aliasResource, 'operation-contender', AbortSignal.timeout(1_000), async () => undefined))
        .rejects.toThrow('R3_PROJECT_BUSY');

      const ownerExit = once(owner, 'exit');
      owner.kill();
      await ownerExit;
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('keeps a prepared child blocked while its exact PID and creation time are alive', async () => {
    const api = await loadApi();
    const current = await fixture();
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const owner = coordinator(api, 'profile-owner', firstHost, running);
      const observer = coordinator(api, 'profile-observer', secondHost, running);
      let rejectOwner!: (reason: Error) => void;
      const abandoned = new Promise<never>((_, reject) => { rejectOwner = reject; });
      let prepared!: () => void;
      const isPrepared = new Promise<void>((resolve) => { prepared = resolve; });
      const ownerRun = owner.withExclusive(resource, 'operation-alive', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordPrepared(child);
        prepared();
        return abandoned;
      });
      await isPrepared;
      await expect(observer.withExclusive(resource, 'operation-contender', AbortSignal.timeout(1_000), async () => undefined))
        .rejects.toThrow('R3_PROJECT_BUSY');
      rejectOwner(new Error('owner fixture stopped without recordStopped'));
      await expect(ownerRun).rejects.toThrow('owner fixture stopped without recordStopped');
      await expect(observer.withExclusive(resource, 'operation-still-blocked', AbortSignal.timeout(1_000), async () => undefined))
        .rejects.toThrow('R3_PROJECT_BUSY');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('fails closed when the owner process identity cannot be determined', async () => {
    const api = await loadApi();
    const current = await fixture();
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const owner = coordinator(api, 'profile-owner', firstHost, unknown);
      const contender = coordinator(api, 'profile-contender', secondHost, unknown);
      let rejectOwner!: (reason: Error) => void;
      const abandoned = new Promise<never>((_, reject) => { rejectOwner = reject; });
      let entered!: () => void;
      const isEntered = new Promise<void>((resolve) => { entered = resolve; });
      const ownerRun = owner.withExclusive(resource, 'operation-uncertain', AbortSignal.timeout(10_000), async () => {
        entered();
        return abandoned;
      });
      await isEntered;
      await expect(contender.withExclusive(resource, 'operation-contender', AbortSignal.timeout(1_000), async () => undefined))
        .rejects.toThrow('R3_PROJECT_BUSY');
      rejectOwner(new Error('stop test owner'));
      await expect(ownerRun).rejects.toThrow('stop test owner');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('rejects a junction at the coordination directory before opening its database', async () => {
    const api = await loadApi();
    const current = await fixture();
    const outside = join(current.root, 'outside');
    await mkdir(outside);
    await symlink(outside, join(current.commonDir, 'codryn'), 'junction');
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const contender = coordinator(api, 'profile-junction', firstHost, stopped);
      await expect(contender.withExclusive(resource, 'operation-junction', AbortSignal.timeout(10_000), async () => undefined))
        .rejects.toThrow('R4_GIT_COORDINATION_UNAVAILABLE');
      await expect(readdir(outside)).resolves.toEqual([]);
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('fails closed if the coordination directory is replaced after resource preflight', async () => {
    const api = await loadApi();
    const current = await fixture();
    const outside = join(current.root, 'outside');
    const coordinationDirectory = join(current.commonDir, 'codryn');
    await mkdir(outside);
    await mkdir(coordinationDirectory);
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const replacingCoordinator = new api.GitResourceCoordinator({
        profileId: 'profile-moved-target',
        getCurrentProcessIdentity: async () => firstHost,
        inspectProcess: stopped,
        databasePathForResource: (resolved) => {
          // This callback runs after the common directory was resolved. Swap the lock directory
          // for a junction before the coordinator opens its database path.
          renameSync(coordinationDirectory, join(current.commonDir, 'codryn-original'));
          symlinkSync(outside, join(current.commonDir, 'codryn'), 'junction');
          return join(resolved.commonDir, 'codryn', 'git-coordination.sqlite');
        },
      });
      await expect(replacingCoordinator.withExclusive(resource, 'operation-moved-target', AbortSignal.timeout(10_000), async () => undefined))
        .rejects.toThrow('R4_GIT_COORDINATION_UNAVAILABLE');
      await expect(readdir(outside)).resolves.toEqual([]);
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('refuses recordStopped unless the exact identity was durably prepared', async () => {
    const api = await loadApi();
    const current = await fixture();
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const owner = coordinator(api, 'profile-unprepared-stop', firstHost, stopped);
      await expect(owner.withExclusive(resource, 'operation-unprepared-stop', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordStopped(child);
      })).rejects.toThrow('R4_GIT_COORDINATION_UNAVAILABLE');
      const observer = coordinator(api, 'profile-observer', secondHost, running);
      await expect(observer.withExclusive(resource, 'operation-still-reserved', AbortSignal.timeout(1_000), async () => undefined))
        .rejects.toThrow('R3_PROJECT_BUSY');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('releases a reservation when the executor proves no worker was spawned', async () => {
    const api = await loadApi();
    const current = await fixture();
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const owner = coordinator(api, 'profile-preflight-refused', firstHost, running);
      await expect(owner.withExclusive(resource, 'operation-preflight-refused', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordNotStarted();
        return 'released';
      })).resolves.toBe('released');

      const next = coordinator(api, 'profile-next', secondHost, running);
      await expect(next.withExclusive(resource, 'operation-after-preflight-refusal', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordNotStarted();
        return 'acquired';
      }))
        .resolves.toBe('acquired');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('recovers only a durable stopped row after the exact owner process exits', async () => {
    const api = await loadApi();
    const current = await fixture();
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const moduleUrl = pathToFileURL(resolve('backend/infrastructure/src/git/git-resource-coordinator.ts')).href;
      const loaderUrl = pathToFileURL(resolve('apps/cli/src/typescript-resolution-loader.mjs')).href;
      const code = `import { GitResourceCoordinator, resolveGitResource } from ${JSON.stringify(moduleUrl)};
        const resource = await resolveGitResource(process.argv[1]);
        const coordinator = new GitResourceCoordinator({ profileId: 'stopped-row-owner' });
        await coordinator.withExclusive(resource, 'operation-stopped-row-owner', AbortSignal.timeout(15000), async (lease) => {
          await lease.recordNotStarted();
          await new Promise(resolve => process.stdout.write('NO_START_COMMITTED\\n', resolve));
          process.exit(0);
        });`;
      const owner = spawn(process.execPath, [
        '--no-warnings', '--experimental-loader', loaderUrl, '--experimental-transform-types', '--input-type=module',
        '-e', code, current.commonDir,
      ], { cwd: resolve('.'), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      const ownerExit = once(owner, 'exit');
      await waitForOutput(owner, 'NO_START_COMMITTED');
      await ownerExit;

      const recovery = new api.GitResourceCoordinator({ profileId: 'stopped-row-recovery' });
      await expect(recovery.withExclusive(resource, 'operation-stopped-row-recovery', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordNotStarted();
        return 'recovered';
      })).resolves.toBe('recovered');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('releases the real coordinator lease when the real executor rejects verification before spawning a worker', async () => {
    const api = await loadApi();
    const current = await fixture();
    const git = gitExecutable();
    const repository = join(current.root, 'actual-repository');
    await mkdir(repository);
    runGit(git, repository, ['init', '-q']);
    runGit(git, repository, ['config', 'user.name', 'Codryn coordinator test']);
    runGit(git, repository, ['config', 'user.email', 'coordinator@example.invalid']);
    await writeFile(join(repository, 'file.txt'), 'uncommitted\n');
    const commonDir = runGit(git, repository, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
    try {
      const resource = await api.resolveGitResource(commonDir);
      const executor = new WindowsGitMutationExecutor({ verifyExecutable: async () => null });
      const owner = new api.GitResourceCoordinator({ profileId: 'preflight-owner' });
      const signal = AbortSignal.timeout(10_000);
      const result = await owner.withExclusive(resource, 'operation-verifier-refusal', signal, async (lease) => executor.run({
        executable: git,
        expectedVersion: execFileSync(git, ['--version'], { encoding: 'utf8' }).trim(),
        args: ['add', '--', 'file.txt'],
        cwd: repository,
        environment: { SystemRoot: process.env.SystemRoot ?? 'C:\\Windows', PATH: process.env.PATH ?? '' },
        timeoutMs: 5_000,
        maxOutputBytes: 64 * 1024,
      }, lease, signal));

      expect(result.status).toBe('unsupported');
      expect(result.failureCode).toBe('installation_unverified');
      const contender = new api.GitResourceCoordinator({ profileId: 'preflight-contender' });
      await expect(contender.withExclusive(resource, 'operation-after-verifier-refusal', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordNotStarted();
        return 'acquired';
      })).resolves.toBe('acquired');
      expect(runGit(git, repository, ['status', '--porcelain'])).toContain('?? file.txt');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('releases the real coordinator lease after an asynchronous worker spawn error', async () => {
    const api = await loadApi();
    const current = await fixture();
    const git = gitExecutable();
    const repository = join(current.root, 'actual-repository');
    await mkdir(repository);
    runGit(git, repository, ['init', '-q']);
    runGit(git, repository, ['config', 'user.name', 'Codryn coordinator test']);
    runGit(git, repository, ['config', 'user.email', 'coordinator@example.invalid']);
    await writeFile(join(repository, 'file.txt'), 'uncommitted\n');
    const commonDir = runGit(git, repository, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
    try {
      const resource = await api.resolveGitResource(commonDir);
      const proof = await verifyGitInstallation(git);
      expect(proof).not.toBeNull();
      if (!proof) throw new Error('R4_GIT_INSTALL_UNVERIFIED');
      const executor = new WindowsGitMutationExecutor({ verifyExecutable: async () => proof, shellPath: join(current.root, 'missing-powershell.exe') });
      const owner = new api.GitResourceCoordinator({ profileId: 'spawn-failure-owner' });
      const signal = AbortSignal.timeout(10_000);
      const result = await owner.withExclusive(resource, 'operation-worker-spawn-failure', signal, async (lease) => executor.run({
        executable: git,
        expectedVersion: proof.version,
        args: ['add', '--', 'file.txt'],
        cwd: repository,
        environment: { SystemRoot: process.env.SystemRoot ?? 'C:\\Windows', PATH: process.env.PATH ?? '' },
        timeoutMs: 5_000,
        maxOutputBytes: 64 * 1024,
      }, lease, signal));

      expect(result.status).toBe('failed');
      expect(result.failureCode).toBe('worker_start_failed');
      expect(result.terminationConfirmed).toBe(true);
      const contender = new api.GitResourceCoordinator({ profileId: 'spawn-failure-contender' });
      await expect(contender.withExclusive(resource, 'operation-after-worker-spawn-failure', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordNotStarted();
        return 'acquired';
      })).resolves.toBe('acquired');
      expect(runGit(git, repository, ['status', '--porcelain'])).toContain('?? file.txt');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it.each(['running', 'unknown'] as const)('keeps a never-resumed child reservation when process stop is %s', async (observation) => {
    const api = await loadApi();
    const current = await fixture();
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const owner = coordinator(api, 'profile-never-started', firstHost, async () => observation);
      await expect(owner.withExclusive(resource, 'operation-never-started', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordNotStarted(child);
      })).rejects.toThrow('R4_GIT_COORDINATION_UNAVAILABLE');
      const observer = coordinator(api, 'profile-observer', secondHost, running);
      await expect(observer.withExclusive(resource, 'operation-still-blocked', AbortSignal.timeout(1_000), async () => undefined))
        .rejects.toThrow('R3_PROJECT_BUSY');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it.each(['stopped', 'reused'] as const)('releases a never-resumed child reservation only after exact identity is proved %s', async (observation) => {
    const api = await loadApi();
    const current = await fixture();
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const owner = coordinator(api, 'profile-never-started', firstHost, async () => observation);
      await expect(owner.withExclusive(resource, 'operation-never-started', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordNotStarted(child);
        return 'released';
      })).resolves.toBe('released');
      const observer = coordinator(api, 'profile-observer', secondHost, running);
      await expect(observer.withExclusive(resource, 'operation-after-stop-proof', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordNotStarted();
        return 'acquired';
      }))
        .resolves.toBe('acquired');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('does not terminate a reused PID and can recover after both old identities are proven gone', async () => {
    const api = await loadApi();
    const current = await fixture();
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const owner = coordinator(api, 'profile-old', firstHost, stopped);
      await expect(owner.withExclusive(resource, 'operation-before-crash', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordPrepared(child);
        throw new Error('simulated host crash');
      })).rejects.toThrow('simulated host crash');

      const observations: TestProcessIdentity[] = [];
      const reused = async (identity: TestProcessIdentity) => {
        observations.push(identity);
        return 'reused' as const;
      };
      const recovery = coordinator(api, 'profile-new', secondHost, reused);
      await expect(recovery.withExclusive(resource, 'operation-after-recovery', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordPrepared({ pid: 41004, creationFileTime: '134411200000000004' });
        await lease.recordStopped({ pid: 41004, creationFileTime: '134411200000000004' });
        return 'recovered';
      })).resolves.toBe('recovered');
      expect(observations).toEqual(expect.arrayContaining([firstHost, child]));
      expect(observations.every((identity) => identity.pid !== secondHost.pid)).toBe(true);
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('allows sequential prepared processes under one lease after no-start and stopped proofs', async () => {
    const api = await loadApi();
    const current = await fixture();
    const nextChild = { pid: 41006, creationFileTime: '134411200000000006' };
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const owner = coordinator(api, 'profile-sequential', firstHost, stopped);
      let firstToken: unknown;
      let secondToken: unknown;
      await expect(owner.withExclusive(resource, 'operation-sequential', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordNotStarted();
        await lease.recordPrepared(child);
        await lease.recordStopped(child);
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(join(current.commonDir, 'codryn', 'git-coordination.sqlite'), { readOnly: true });
        try {
          firstToken = db.prepare('SELECT owner_token FROM git_resource_owner WHERE singleton=1').get()?.owner_token;
        } finally {
          db.close();
        }
        await lease.recordPrepared(nextChild);
        const verify = new DatabaseSync(join(current.commonDir, 'codryn', 'git-coordination.sqlite'), { readOnly: true });
        try {
          const row = verify.prepare('SELECT owner_token, phase, process_pid, process_creation_file_time FROM git_resource_owner WHERE singleton=1').get();
          secondToken = row?.owner_token;
          expect(row).toMatchObject({ phase: 'prepared', process_pid: nextChild.pid, process_creation_file_time: nextChild.creationFileTime });
        } finally {
          verify.close();
        }
        await expect(lease.recordStopped(child)).rejects.toThrow('R4_GIT_COORDINATION_UNAVAILABLE');
        await lease.recordStopped(nextChild);
        return 'sequential';
      })).resolves.toBe('sequential');
      expect(secondToken).toBe(firstToken);
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('accepts a later no-start result while retaining the prior stopped identity', async () => {
    const api = await loadApi();
    const current = await fixture();
    const nextChild = { pid: 41008, creationFileTime: '134411200000000008' };
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const owner = coordinator(api, 'profile-sequential-no-start', firstHost, stopped);
      await expect(owner.withExclusive(resource, 'operation-sequential-no-start', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordPrepared(child);
        await lease.recordStopped(child);
        await lease.recordNotStarted(nextChild);
        return 'stopped';
      })).resolves.toBe('stopped');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('does not release an earlier stopped identity if its next preparation cannot prove it stopped', async () => {
    const api = await loadApi();
    const current = await fixture();
    const nextChild = { pid: 41009, creationFileTime: '134411200000000009' };
    let previousStatus: 'stopped' | 'running' = 'stopped';
    const inspect = async (identity: TestProcessIdentity) => identity.pid === child.pid ? previousStatus : 'stopped' as const;
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const owner = coordinator(api, 'profile-sequential-uncertain', firstHost, inspect);
      await expect(owner.withExclusive(resource, 'operation-sequential-uncertain', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordPrepared(child);
        await lease.recordStopped(child);
        previousStatus = 'running';
        await expect(lease.recordPrepared(nextChild)).rejects.toThrow('R4_GIT_COORDINATION_UNAVAILABLE');
      })).rejects.toThrow('R4_GIT_RECOVERY_REQUIRED');

      const contender = coordinator(api, 'profile-sequential-uncertain-contender', secondHost, inspect);
      await expect(contender.withExclusive(resource, 'operation-sequential-uncertain-contender', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordNotStarted();
      })).rejects.toThrow('R3_PROJECT_BUSY');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });
  it('keeps the lease blocked if a later prepared process exits its owner without stop proof', async () => {
    const api = await loadApi();
    const current = await fixture();
    const nextChild = { pid: 41007, creationFileTime: '134411200000000007' };
    const inspect = async (identity: TestProcessIdentity) => identity.pid === nextChild.pid ? 'running' as const : 'stopped' as const;
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const owner = coordinator(api, 'profile-sequential-crash', firstHost, inspect);
      await expect(owner.withExclusive(resource, 'operation-sequential-crash', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordPrepared(child);
        await lease.recordStopped(child);
        await lease.recordPrepared(nextChild);
      })).rejects.toThrow('R4_GIT_RECOVERY_REQUIRED');

      const contender = coordinator(api, 'profile-sequential-contender', secondHost, inspect);
      await expect(contender.withExclusive(resource, 'operation-sequential-contender', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordNotStarted();
      })).rejects.toThrow('R3_PROJECT_BUSY');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });
  it('does not complete recordPrepared until the FULL commit is visible, and requires recordStopped to release', async () => {
    const api = await loadApi();
    const current = await fixture();
    try {
      const resource = await api.resolveGitResource(current.commonDir);
      const owner = coordinator(api, 'profile-a', firstHost, stopped);
      let preparedPhase: unknown;
      const result = await owner.withExclusive(resource, 'operation-durable', AbortSignal.timeout(10_000), async (lease) => {
        await lease.recordPrepared(child);
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(join(current.commonDir, 'codryn', 'git-coordination.sqlite'), { readOnly: true });
        try {
          preparedPhase = db.prepare('SELECT phase FROM git_resource_owner WHERE singleton=1').get()?.phase;
        } finally {
          db.close();
        }
        await lease.recordStopped(child);
        return 'committed';
      });
      expect(result).toBe('committed');
      expect(preparedPhase).toBe('prepared');
    } finally {
      await rm(current.root, { recursive: true, force: true });
    }
  });

  it('allows independent common directories to hold leases concurrently', async () => {
    const api = await loadApi();
    const first = await fixture();
    const second = await fixture();
    try {
      const [firstResource, secondResource] = await Promise.all([
        api.resolveGitResource(first.commonDir),
        api.resolveGitResource(second.commonDir),
      ]);
      const firstCoordinator = coordinator(api, 'profile-a', firstHost, stopped);
      const secondCoordinator = coordinator(api, 'profile-b', secondHost, stopped);
      let release!: () => void;
      const gate = new Promise<void>((resolve) => { release = resolve; });
      let bothEntered!: () => void;
      const both = new Promise<void>((resolve) => { bothEntered = resolve; });
      let entries = 0;
      const enter = () => { entries += 1; if (entries === 2) bothEntered(); };
      const run = (coordinatorValue: TestCoordinatorInstance, resource: TestResource, id: string, identity: TestProcessIdentity) =>
        coordinatorValue.withExclusive(resource, id, AbortSignal.timeout(10_000), async (lease) => {
          await lease.recordPrepared(identity);
          enter();
          await gate;
          await lease.recordStopped(identity);
        });
      const firstRun = run(firstCoordinator, firstResource, 'operation-one', child);
      const secondRun = run(secondCoordinator, secondResource, 'operation-two', { pid: 41005, creationFileTime: '134411200000000005' });
      await both;
      release();
      await Promise.all([firstRun, secondRun]);
      expect(entries).toBe(2);
    } finally {
      await Promise.all([
        rm(first.root, { recursive: true, force: true }),
        rm(second.root, { recursive: true, force: true }),
      ]);
    }
  });
});
