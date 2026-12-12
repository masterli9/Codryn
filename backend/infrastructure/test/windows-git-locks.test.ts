import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { link, mkdir, mkdtemp, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { assertActiveGitCommitLease, assertActiveGitIndexLease, GitResourceCoordinator, resolveGitResource } from '../src/git/git-resource-coordinator.js';
import { WindowsGitLocks, type GitLockEvidence, type GitLockOwnership } from '../src/git/windows-git-locks.js';

const lockMarker = (evidence: GitLockEvidence) => evidence.name + '\n' + evidence.token;

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'codryn-git-lock-test-'));
  const gitDir = join(await realpath(root), '.git');
  await mkdir(gitDir);
  const resource = await resolveGitResource(gitDir);
  const details = await stat(gitDir, { bigint: true });
  const worktreeId = { gitDir, identity: details.dev.toString(16) + ':' + details.ino.toString(16) };
  const coordinator = new GitResourceCoordinator({
    profileId: 'native-lock-test',
    getCurrentProcessIdentity: async () => ({ pid: process.pid, creationFileTime: '1' }),
    inspectProcess: async identity => identity.pid === process.pid ? 'running' : 'stopped'
  });
  const withLease = <T>(run: (ownership: GitLockOwnership) => Promise<T>) =>
    coordinator.withExclusive(resource, 'native-lock', AbortSignal.timeout(45_000),
      lease => run({ resource, lease }), { kind: 'index-only', worktreeId });
  const withCommitLease = <T>(run: (ownership: GitLockOwnership) => Promise<T>) =>
    coordinator.withExclusive(resource, 'native-ref', AbortSignal.timeout(45_000),
      lease => run({ resource, lease }), { kind: 'commit', worktreeId });
  return { gitDir, withLease, withCommitLease, cleanup: () => rm(root, { recursive: true, force: true }) };
}

describe.skipIf(process.platform !== 'win32' || process.arch !== 'x64')('Windows Git lock ownership', () => {
  it('reserves and removes only the owned lock across adapter instances and leases', async () => {
    const f = await fixture();
    try {
      const locks = new WindowsGitLocks();
      const [evidence] = await locks.prepare(f.gitDir, ['index.lock']);
      if (!evidence) throw new Error('expected lock evidence');
      const target = join(f.gitDir, 'index.lock');
      await expect(readFile(target)).rejects.toMatchObject({ code: 'ENOENT' });
      await f.withLease(async owner => {
        await expect(locks.publish(evidence, owner)).resolves.toMatchObject({ name: evidence.name, token: evidence.token });
        await expect(readFile(target, 'utf8')).resolves.toBe(lockMarker(evidence));
      });
      await f.withLease(async owner => {
        await expect(new WindowsGitLocks().cleanup(evidence, owner)).resolves.toBe('removed');
      });
      await expect(readFile(target)).rejects.toMatchObject({ code: 'ENOENT' });
    } finally { await f.cleanup(); }
  }, 60_000);

  it('rejects publication and cleanup through a released lease', async () => {
    const f = await fixture();
    try {
      const locks = new WindowsGitLocks();
      const [evidence] = await locks.prepare(f.gitDir, ['HEAD.lock']);
      if (!evidence) throw new Error('expected lock evidence');
      const owner = await f.withLease(async ownership => {
        await ownership.lease.recordNotStarted();
        return ownership;
      });
      await expect(locks.publish(evidence, owner)).rejects.toThrow('R4_GIT_LEASE_REQUIRED');
      await expect(locks.cleanup(evidence, owner)).rejects.toThrow('R4_GIT_LEASE_REQUIRED');
      await expect(readFile(join(f.gitDir, 'HEAD.lock'))).rejects.toMatchObject({ code: 'ENOENT' });
    } finally { await f.cleanup(); }
  }, 60_000);

  it('does not publish a lock before the worker identity is recorded', async () => {
    const f = await fixture();
    try {
      const locks = new WindowsGitLocks();
      const [evidence] = await locks.prepare(f.gitDir, ['HEAD.lock']);
      if (!evidence) throw new Error('expected lock evidence');
      const target = join(f.gitDir, 'HEAD.lock');
      await f.withLease(async owner => {
        const prepared = vi.spyOn(owner.lease, 'recordPrepared').mockImplementationOnce(async () => {
          await expect(readFile(target)).rejects.toMatchObject({ code: 'ENOENT' });
          throw new Error('recording was unavailable');
        });
        await expect(locks.publish(evidence, owner)).rejects.toThrow('R4_GIT_LOCK_UNAVAILABLE');
        expect(prepared).toHaveBeenCalledWith({
          pid: expect.any(Number), creationFileTime: expect.stringMatching(/^\d+$/u)
        });
        await expect(readFile(target)).rejects.toMatchObject({ code: 'ENOENT' });
        await expect(locks.cleanup(evidence, owner)).resolves.toBe('removed');
      });
    } finally { await f.cleanup(); }
  }, 60_000);

  it('keeps the resource blocked when recording the worker end fails', async () => {
    const f = await fixture();
    try {
      const locks = new WindowsGitLocks();
      const [evidence] = await locks.prepare(f.gitDir, ['index.lock']);
      if (!evidence) throw new Error('expected lock evidence');
      await expect(f.withLease(async owner => {
        const prepared = vi.spyOn(owner.lease, 'recordPrepared');
        const stopped = vi.spyOn(owner.lease, 'recordStopped').mockRejectedValueOnce(new Error('end recording unavailable'));
        const notStarted = vi.spyOn(owner.lease, 'recordNotStarted');
        await expect(locks.publish(evidence, owner)).rejects.toThrow('end recording unavailable');
        expect(stopped).toHaveBeenCalledWith(prepared.mock.calls[0]?.[0]);
        expect(notStarted).not.toHaveBeenCalled();
      })).rejects.toThrow('R4_GIT_RECOVERY_REQUIRED');
      await expect(f.withLease(async () => undefined)).rejects.toThrow('R3_PROJECT_BUSY');
      await expect(readFile(join(f.gitDir, 'index.lock'), 'utf8')).resolves.toBe(lockMarker(evidence));
    } finally { await f.cleanup(); }
  }, 60_000);

  it('records no start when the worker exits before reporting its identity', async () => {
    const f = await fixture();
    try {
      const locks = new WindowsGitLocks();
      const workerPath = join(f.gitDir, 'no-report.ps1');
      await writeFile(workerPath, 'exit 1', 'utf8');
      const [evidence] = await locks.prepare(f.gitDir, ['index.lock']);
      if (!evidence) throw new Error('expected lock evidence');

      await expect(f.withLease(async owner => {
        await expect(new WindowsGitLocks(workerPath).publish(evidence, owner))
          .rejects.toThrow('R4_GIT_LOCK_UNAVAILABLE');
      })).resolves.toBeUndefined();
      await f.withLease(async owner => {
        await expect(locks.cleanup(evidence, owner)).resolves.toBe('removed');
      });
      await expect(readFile(join(f.gitDir, 'index.lock'))).rejects.toMatchObject({ code: 'ENOENT' });
    } finally { await f.cleanup(); }
  }, 60_000);

  it('preserves recovery evidence while an owned lock is delete-pending', async () => {
    const f = await fixture();
    try {
      const locks = new WindowsGitLocks();
      const [evidence] = await locks.prepare(f.gitDir, ['HEAD.lock']);
      if (!evidence) throw new Error('expected lock evidence');
      const target = join(f.gitDir, 'HEAD.lock');
      await f.withLease(async owner => {
        await expect(locks.publish(evidence, owner)).resolves.toMatchObject({ name: evidence.name, token: evidence.token });
        const shell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
        const literal = "'" + target.replaceAll("'", "''") + "'";
        const program = '$ErrorActionPreference = "Stop"; $file = [IO.File]::Open(' + literal +
          ', [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]7); ' +
          'try { [Console]::WriteLine("ready"); [Console]::Out.Flush(); [void][Console]::ReadLine() } finally { $file.Dispose() }';
        const observer = spawn(shell,
          ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', program],
          { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
        const closed = once(observer, 'close');
        const cleanupTimeout = setTimeout(() => observer.kill(), 30_000);
        try {
          const message = await Promise.race([
            once(observer.stdout, 'data'),
            closed.then(() => { throw new Error('lock reader exited before opening'); })
          ]);
          expect(String(message[0]).trim()).toBe('ready');
          await expect(locks.cleanup(evidence, owner)).resolves.toBe('manual');
        } finally {
          observer.stdin.end();
          await closed;
          clearTimeout(cleanupTimeout);
        }
        await expect(locks.cleanup(evidence, owner)).resolves.toBe('absent');
      });
    } finally { await f.cleanup(); }
  }, 60_000);

  it('refuses to publish a prepared marker under the other lock name', async () => {
    const f = await fixture();
    try {
      const locks = new WindowsGitLocks();
      const [evidence] = await locks.prepare(f.gitDir, ['index.lock']);
      if (!evidence) throw new Error('expected lock evidence');
      await f.withLease(async owner => {
        await expect(locks.publish({ ...evidence, name: 'HEAD.lock' }, owner))
          .rejects.toThrow('R4_GIT_LOCK_UNAVAILABLE');
        await expect(readFile(join(f.gitDir, 'HEAD.lock'))).rejects.toMatchObject({ code: 'ENOENT' });
        await expect(locks.cleanup(evidence, owner)).resolves.toBe('removed');
      });
    } finally { await f.cleanup(); }
  }, 60_000);

  it('preserves a foreign lock when publishing encounters a collision', async () => {
    const f = await fixture();
    try {
      const locks = new WindowsGitLocks();
      const [evidence] = await locks.prepare(f.gitDir, ['HEAD.lock']);
      if (!evidence) throw new Error('expected lock evidence');
      const target = join(f.gitDir, 'HEAD.lock');
      await writeFile(target, 'foreign HEAD lock', { flag: 'wx' });
      await f.withLease(async owner => {
        await expect(locks.publish(evidence, owner)).resolves.toBe('occupied');
        await expect(locks.cleanup(evidence, owner)).resolves.toBe('manual');
      });
      await expect(readFile(target, 'utf8')).resolves.toBe('foreign HEAD lock');
    } finally { await f.cleanup(); }
  }, 60_000);

  it('preserves a different file even if it copies the token of the replaced lock', async () => {
    const f = await fixture();
    try {
      const locks = new WindowsGitLocks();
      const [evidence] = await locks.prepare(f.gitDir, ['HEAD.lock']);
      if (!evidence) throw new Error('expected lock evidence');
      const target = join(f.gitDir, 'HEAD.lock');
      await f.withLease(async owner => {
        await expect(locks.publish(evidence, owner)).resolves.toMatchObject({ name: evidence.name, token: evidence.token });
        await rename(target, join(f.gitDir, 'displaced'));
        await writeFile(target, lockMarker(evidence), { flag: 'wx' });
        await expect(locks.cleanup(evidence, owner)).resolves.toBe('manual');
        await expect(readFile(target, 'utf8')).resolves.toBe(lockMarker(evidence));
      });
    } finally { await f.cleanup(); }
  }, 60_000);

  it('preserves a lock with an added hard link', async () => {
    const f = await fixture();
    try {
      const locks = new WindowsGitLocks();
      const [evidence] = await locks.prepare(f.gitDir, ['index.lock']);
      if (!evidence) throw new Error('expected lock evidence');
      const target = join(f.gitDir, 'index.lock');
      await f.withLease(async owner => {
        await expect(locks.publish(evidence, owner)).resolves.toMatchObject({ name: evidence.name, token: evidence.token });
        const alias = join(f.gitDir, 'alias');
        await link(target, alias);
        await expect(locks.cleanup(evidence, owner)).resolves.toBe('manual');
        await expect(readFile(alias, 'utf8')).resolves.toBe(lockMarker(evidence));
        await expect(readFile(target, 'utf8')).resolves.toBe(lockMarker(evidence));
      });
    } finally { await f.cleanup(); }
  }, 60_000);
});


it.skipIf(process.platform !== 'win32' || process.arch !== 'x64')('removes a proven temporary index after a new lease but preserves a replacement', async () => {
  const f = await fixture();
  try {
    const locks = new WindowsGitLocks();
    const evidence = await f.withLease(async owner => {
      const created = await locks.prepareIndex(f.gitDir, owner);
      await writeFile(join(f.gitDir, created.name), 'temporary index');
      return created;
    });
    await f.withLease(async owner => {
      await expect(locks.cleanupIndex(evidence, owner)).resolves.toBe('removed');
    });
    const replacementEvidence = await f.withLease(owner => locks.prepareIndex(f.gitDir, owner));
    const target = join(f.gitDir, replacementEvidence.name);
    await rename(target, target + '.displaced');
    await writeFile(target, 'foreign');
    await f.withLease(async owner => {
      await expect(locks.cleanupIndex(replacementEvidence, owner)).resolves.toBe('manual');
    });
    await expect(readFile(target, 'utf8')).resolves.toBe('foreign');
    const linkedEvidence = await f.withLease(owner => locks.prepareIndex(f.gitDir, owner));
    const linkedTarget = join(f.gitDir, linkedEvidence.name);
    await link(linkedTarget, linkedTarget + '.link');
    await f.withLease(async owner => {
      await expect(locks.cleanupIndex(linkedEvidence, owner)).resolves.toBe('manual');
    });
    await expect(stat(linkedTarget)).resolves.toMatchObject({ nlink: 2 });
  } finally { await f.cleanup(); }
}, 90_000);


it.skipIf(process.platform !== 'win32' || process.arch !== 'x64')('retains temporary index evidence across leases until verified cleanup', async () => {
  const f = await fixture();
  try {
    const locks = new WindowsGitLocks();
    const [lock] = await locks.prepare(f.gitDir, ['index.lock']);
    if (!lock) throw new Error('expected lock evidence');
    const saved = await f.withLease(async owner => {
      const item = await locks.prepareIndex(f.gitDir, owner);
      assertActiveGitIndexLease(owner.lease, owner.resource, f.gitDir);
      await owner.lease.rememberIndex(item);
      await owner.lease.rememberLock(lock);
      return item;
    });
    await f.withLease(async owner => {
      assertActiveGitIndexLease(owner.lease, owner.resource, f.gitDir);
      expect(await owner.lease.pendingIndexes()).toEqual([saved]);
      expect(await owner.lease.pendingLocks()).toEqual([lock]);
      await owner.lease.recordNotStarted();
      await expect(owner.lease.forgetIndex(`codryn-index-${lock.token}`)).rejects.toThrow('R4_GIT_COORDINATION_UNAVAILABLE');
      await expect(owner.lease.forgetLock(saved.name.slice('codryn-index-'.length))).rejects.toThrow('R4_GIT_COORDINATION_UNAVAILABLE');
      expect(await locks.cleanup(lock, owner)).toBe('removed');
      await owner.lease.forgetLock(lock.token);
      expect(await locks.cleanupIndex(saved, owner)).toBe('removed');
      await owner.lease.forgetIndex(saved.name);
      expect(await owner.lease.pendingIndexes()).toEqual([]);
    });
  } finally { await f.cleanup(); }
}, 90_000);


it.skipIf(process.platform !== 'win32' || process.arch !== 'x64')('copies the current index only into the verified temporary file', async () => {
  const f = await fixture();
  try {
    const locks = new WindowsGitLocks();
    const bytes = Buffer.from('real index fixture');
    const hash = createHash('sha256').update(bytes).digest('hex');
    await writeFile(join(f.gitDir, 'index'), bytes);
    await f.withLease(async owner => {
      const item = await locks.prepareIndex(f.gitDir, owner);
      await expect(locks.populateIndex(item, '0'.repeat(64), owner)).rejects.toThrow();
      expect(await readFile(join(f.gitDir, item.name))).toEqual(Buffer.alloc(0));
      await locks.populateIndex(item, hash, owner);
      expect(await readFile(join(f.gitDir, item.name))).toEqual(bytes);
      await rename(join(f.gitDir, item.name), join(f.gitDir, item.name + '.old'));
      await writeFile(join(f.gitDir, item.name), 'foreign');
      await expect(locks.populateIndex(item, hash, owner)).rejects.toThrow();
      expect(await readFile(join(f.gitDir, item.name), 'utf8')).toBe('foreign');
    });
  } finally { await f.cleanup(); }
}, 90_000);


it.skipIf(process.platform !== 'win32' || process.arch !== 'x64')('does not initialize an empty index after an external index appears', async () => {
  const f = await fixture();
  try {
    const locks = new WindowsGitLocks();
    await f.withLease(async owner => {
      const item = await locks.prepareIndex(f.gitDir, owner);
      await writeFile(join(f.gitDir, 'index'), 'foreign index');
      await expect(locks.populateEmptyIndex(item, 'sha1', owner)).rejects.toThrow();
      expect(await readFile(join(f.gitDir, 'index'), 'utf8')).toBe('foreign index');
      expect(await readFile(join(f.gitDir, item.name))).toEqual(Buffer.alloc(0));
    });
  } finally { await f.cleanup(); }
}, 60_000);


it.skipIf(process.platform !== 'win32' || process.arch !== 'x64')('cleans only proven commit metadata and preserves a replaced directory', async () => {
  const f = await fixture(), locks = new WindowsGitLocks(), commit = 'a'.repeat(40);
  try {
    const item = await f.withCommitLease(owner => locks.prepareRef(f.gitDir, commit, owner));
    const directory = join(f.gitDir, item.name);
    expect(await readFile(join(directory, 'commondir'), 'utf8')).toBe('..\n');
    expect(await readFile(join(directory, 'HEAD'), 'utf8')).toBe(commit + '\n');
    await f.withCommitLease(async owner => {
      expect(await locks.cleanupRef(item, owner)).toBe('removed');
    });
    await expect(stat(directory)).rejects.toMatchObject({ code: 'ENOENT' });
    const replaced = await f.withCommitLease(owner => locks.prepareRef(f.gitDir, commit, owner));
    const target = join(f.gitDir, replaced.name);
    await rename(target, target + '.old');
    await mkdir(target);
    await writeFile(join(target, 'foreign'), 'keep');
    await f.withCommitLease(async owner => {
      expect(await locks.cleanupRef(replaced, owner)).toBe('manual');
    });
    expect(await readFile(join(target, 'foreign'), 'utf8')).toBe('keep');
    const childChanged = await f.withCommitLease(owner => locks.prepareRef(f.gitDir, commit, owner));
    const child = join(f.gitDir, childChanged.name, 'HEAD');
    await rename(child, child + '.old');
    await writeFile(child, 'foreign HEAD');
    await f.withCommitLease(async owner => {
      expect(await locks.cleanupRef(childChanged, owner)).toBe('manual');
    });
    expect(await readFile(child, 'utf8')).toBe('foreign HEAD');
  } finally { await f.cleanup(); }
}, 120_000);


it.skipIf(process.platform !== 'win32' || process.arch !== 'x64')('retains commit metadata evidence across leases until verified cleanup', async () => {
  const f = await fixture(), locks = new WindowsGitLocks();
  try {
    const [lock] = await locks.prepare(f.gitDir, ['HEAD.lock']);
    if (!lock) throw new Error('expected lock evidence');
    const saved = await f.withCommitLease(async owner => {
      const index = await locks.prepareIndex(f.gitDir, owner);
      const item = await locks.prepareRef(f.gitDir, 'a'.repeat(40), owner);
      assertActiveGitCommitLease(owner.lease, owner.resource, f.gitDir);
      await owner.lease.rememberIndex(index);
      await owner.lease.rememberLock(lock);
      await owner.lease.rememberRef(item);
      return { item, index };
    });
    await f.withCommitLease(async owner => {
      assertActiveGitCommitLease(owner.lease, owner.resource, f.gitDir);
      expect(await owner.lease.pendingRefs()).toEqual([saved.item]);
      expect(await owner.lease.pendingIndexes()).toEqual([saved.index]);
      expect(await owner.lease.pendingLocks()).toEqual([lock]);
      await owner.lease.recordNotStarted();
      await expect(owner.lease.forgetRef(`codryn-ref-${lock.token}`)).rejects.toThrow('R4_GIT_COORDINATION_UNAVAILABLE');
      await expect(owner.lease.forgetIndex(`codryn-index-${saved.item.name.slice('codryn-ref-'.length)}`)).rejects.toThrow('R4_GIT_COORDINATION_UNAVAILABLE');
      expect(await locks.cleanupRef(saved.item, owner)).toBe('removed');
      await owner.lease.forgetRef(saved.item.name);
      expect(await locks.cleanupIndex(saved.index, owner)).toBe('removed');
      await owner.lease.forgetIndex(saved.index.name);
      expect(await locks.cleanup(lock, owner)).toBe('removed');
      await owner.lease.forgetLock(lock.token);
      expect(await owner.lease.pendingRefs()).toEqual([]);
    });
  } finally { await f.cleanup(); }
}, 90_000);
