import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, realpath, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { assertActiveGitIndexLease, GitResourceCoordinator, resolveGitResource } from '../src/git/git-resource-coordinator.js';

it.skipIf(process.platform !== 'win32')('persists lock evidence across successive worktree leases', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'codryn-git-lock-evidence-')));
  try {
    execFileSync('git', ['init', '--quiet', root], { windowsHide: true, timeout: 5000 });
    const gitDir = await realpath(join(root, '.git'));
    const details = await stat(gitDir, { bigint: true });
    const worktreeId = { gitDir, identity: details.dev.toString(16) + ':' + details.ino.toString(16) };
    const resource = await resolveGitResource(gitDir);
    const coordinator = new GitResourceCoordinator({ profileId: 'evidence-test' });
    const evidence = { gitDir, name: 'index.lock' as const, token: randomUUID(),
      directoryId: '0000000000000001:0000000000000002:0000000000000003:0000000000000004',
      fileId: '0000000000000001:0000000000000005:0000000000000006:0000000000000007' };
    const updated = { ...evidence, fileId: '0000000000000001:0000000000000005:0000000000000006:0000000000000008' };
    const signal = AbortSignal.timeout(90_000);
    await coordinator.withExclusive(resource, randomUUID(), signal, async lease => {
      await lease.recordNotStarted();
      assertActiveGitIndexLease(lease, resource, gitDir);
      await lease.rememberLock(evidence);
      await lease.updateLock(updated);
      await expect(lease.updateLock({ ...updated, fileId: '0000000000000001:0000000000000009:0000000000000006:0000000000000008' })).rejects.toThrow('R4_GIT_COORDINATION_UNAVAILABLE');
      expect(await lease.pendingLocks()).toEqual([updated]);
    }, { kind: 'index-only', worktreeId });
    await coordinator.withExclusive(resource, randomUUID(), signal, async lease => {
      await lease.recordNotStarted();
      assertActiveGitIndexLease(lease, resource, gitDir);
      expect(await lease.pendingLocks()).toEqual([updated]);
      await lease.forgetLock(evidence.token);
      expect(await lease.pendingLocks()).toEqual([]);
    }, { kind: 'index-only', worktreeId });
  } finally { await rm(root, { recursive: true, force: true }); }
}, 120_000);
