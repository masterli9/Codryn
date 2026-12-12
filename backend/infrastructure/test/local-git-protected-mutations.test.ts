import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GitResourceCoordinator, resolveGitResource, type GitResourceLease } from '../src/git/git-resource-coordinator.js';
import { gitExecutable } from '../src/git/local-git-command.js';
import { runProtectedGitCommand } from '../src/git/local-git-operations.js';
import { verifyGitInstallation, WindowsGitMutationExecutor, type GitMutationResult, type VerifiedGitInstallation } from '../src/git/windows-git-mutation-executor.js';

const directories: string[] = [];

async function fixture(bare = true) {
  const root = await mkdtemp(join(tmpdir(), 'codryn-protected-git-'));
  directories.push(root);
  const commonDir = join(root, bare ? 'repo.git' : '.git');
  execFileSync('git', ['init', ...(bare ? ['--bare', commonDir] : [root])], { encoding: 'utf8', windowsHide: true, stdio: 'ignore' });
  const resource = await resolveGitResource(commonDir);
  const coordinator = new GitResourceCoordinator({
    profileId: randomUUID(),
    getCurrentProcessIdentity: async () => ({ pid: process.pid, creationFileTime: '1' }),
    inspectProcess: async () => 'stopped'
  });
  return { root, commonDir, resource, coordinator };
}

async function approvedInstallation() {
  const pathGit = await gitExecutable();
  const pathFolder = dirname(pathGit);
  const installRoot = basename(pathFolder).toLowerCase() === 'cmd' ? dirname(pathFolder) : dirname(dirname(pathFolder));
  const installation = (await Promise.all([
    pathGit,
    join(installRoot, 'ucrt64', 'bin', 'git.exe'),
    join(installRoot, 'mingw64', 'bin', 'git.exe')
  ].map(candidate => verifyGitInstallation(candidate)))).find((candidate): candidate is VerifiedGitInstallation => candidate !== null);
  if (!installation) throw new Error('test Git installation is not in an approved installation root');
  return installation;
}

afterEach(async () => {
  for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('LocalGitOperations protected command seam', () => {
  it('requires an active lease bound to the exact Git resource before verifying or spawning', async () => {
    const f = await fixture();
    const verifyInstallation = vi.fn(async (): Promise<VerifiedGitInstallation | null> => null);
    const executor = { run: vi.fn() };

    await expect(runProtectedGitCommand({ executable: join(f.root, 'git.exe'), cwd: f.commonDir, args: ['checkout', 'other'],
      signal: AbortSignal.timeout(1_000), resource: f.resource, lease: { operationId: randomUUID() }, executor,
      verifyInstallation })).rejects.toThrow('R4_GIT_LEASE_REQUIRED');
    expect(verifyInstallation).not.toHaveBeenCalled();
    expect(executor.run).not.toHaveBeenCalled();
  });

  it('builds a bounded Git command and uses the coordinator lease exactly once', async () => {
    const f = await fixture();
    const installation = await approvedInstallation();
    const executable = installation.executable;
    const calls: Array<{ args: readonly string[]; cwd: string; timeoutMs: number; lease: GitResourceLease }> = [];
    const completed: GitMutationResult = {
      status: 'completed', exitCode: 0, stdout: Buffer.from('ok\n'), stderr: Buffer.alloc(0),
      truncated: false, durationMs: 2, terminationConfirmed: true
    };
    const executor = { async run(spec: { args: readonly string[]; cwd: string; timeoutMs: number }, lease: GitResourceLease) {
      calls.push({ args: spec.args, cwd: spec.cwd, timeoutMs: spec.timeoutMs, lease });
      const identity = { pid: 12345, creationFileTime: '100' };
      await lease.recordPrepared(identity);
      await lease.recordStopped(identity);
      return completed;
    } };
    const verifyInstallation = vi.fn(async () => installation);

    const output = await f.coordinator.withExclusive(f.resource, randomUUID(), AbortSignal.timeout(10_000), async lease => {
      const result = await runProtectedGitCommand({ executable, cwd: f.commonDir,
        args: ['checkout', '--no-overwrite-ignore', '--no-recurse-submodules', 'other'],
        signal: AbortSignal.timeout(1_000), resource: f.resource, lease, executor, verifyInstallation });
      return result.stdout.toString('utf8');
    });

    expect(output).toBe('ok\n');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args.slice(-4)).toEqual(['checkout', '--no-overwrite-ignore', '--no-recurse-submodules', 'other']);
    expect(calls[0]?.args).toContain('-c');
    expect(calls[0]?.cwd).toBe(f.commonDir);
    expect(calls[0]?.timeoutMs).toBeLessThanOrEqual(30_000);
    expect(calls[0]?.lease.operationId).toBeDefined();
    expect(verifyInstallation).toHaveBeenCalledOnce();
  });

  it('stages into a private worktree index while leaving the active index absent', async () => {
    const { root, commonDir, resource, coordinator } = await fixture(false);
    const installation = await approvedInstallation();
    const executor = new WindowsGitMutationExecutor({ verifyExecutable: verifyGitInstallation });
    const signal = AbortSignal.timeout(30_000);
    const index = join(commonDir, 'codryn-index-' + randomUUID());
    await writeFile(join(root, 'example.txt'), 'tracked by the private index');
    const details = await stat(commonDir, { bigint: true });
    const reservation = { kind: 'index-only', worktreeId: {
      gitDir: commonDir, identity: details.dev.toString(16) + ':' + details.ino.toString(16)
    } } as const;


    await coordinator.withExclusive(resource, randomUUID(), signal, async lease => {
      await runProtectedGitCommand({
        executable: installation.executable, cwd: root, args: ['add', '--', 'example.txt'],
        signal, resource, lease, executor, index
      });
    }, reservation);

    await expect(readFile(index)).resolves.toEqual(expect.any(Buffer));
    await expect(readFile(join(commonDir, 'index'))).rejects.toMatchObject({ code: 'ENOENT' });
  }, 35_000);

  it('publishes two sequential changes using the real Windows executor with a normal user environment', async () => {
    vi.stubEnv('HOMEDRIVE', 'C:');
    vi.stubEnv('HOMEPATH', '\\Users\\Codryn');
    const { commonDir, resource } = await fixture();
    const installation = await approvedInstallation();
    const coordinator = new GitResourceCoordinator({ profileId: randomUUID() });
    const executor = new WindowsGitMutationExecutor({ verifyExecutable: verifyGitInstallation });
    const signal = AbortSignal.timeout(45_000);

    await coordinator.withExclusive(resource, randomUUID(), signal, async lease => {
      for (const branch of ['first', 'second']) {
        await runProtectedGitCommand({
          executable: installation.executable,
          cwd: commonDir,
          args: ['symbolic-ref', 'HEAD', 'refs/heads/' + branch],
          signal, resource, lease, executor
        });
        expect((await readFile(join(commonDir, 'HEAD'), 'utf8')).trim()).toBe('ref: refs/heads/' + branch);
      }
    });
  }, 50_000);
});
