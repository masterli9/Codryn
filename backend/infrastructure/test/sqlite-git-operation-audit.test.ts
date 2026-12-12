import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { openR0Database, runMigrations, SqliteWorkspaceStore } from '../src/index.js';
import { GitResourceCoordinator, resolveGitResource, type GitResource } from '../src/git/git-resource-coordinator.js';
import { SqliteGitOperationAudit } from '../src/persistence/sqlite-git-operation-audit.js';

const now = '2026-12-07T10:00:00.000Z';
const snapshotId = 'a'.repeat(64);
const fixtures: Array<{ database: DatabaseSync; directory: string }> = [];
const resourceDirectories: string[] = [];

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), 'codryn-git-audit-'));
  const database = openR0Database(join(directory, 'audit.sqlite'));
  fixtures.push({ database, directory });
  runMigrations(database, now);
  const projectId = randomUUID();
  const workspace = new SqliteWorkspaceStore(database, () => now);
  workspace.open(`root-${projectId}`, projectId);
  const ids = { next: () => randomUUID() };
  const audit = new SqliteGitOperationAudit(database, ids, () => now);
  return { database, projectId, workspace, audit };
}

afterEach(async () => {
  for (const { database, directory } of fixtures.splice(0)) {
    database.close();
    await rm(directory, { recursive: true, force: true });
  }
  for (const directory of resourceDirectories.splice(0)) await rm(directory, { recursive: true, force: true });
});

async function localResource(): Promise<{ readonly directory: string; readonly resource: GitResource; readonly coordinator: GitResourceCoordinator }> {
  const directory = await mkdtemp(join(tmpdir(), 'codryn-git-resource-'));
  resourceDirectories.push(directory);
  const commonDir = join(directory, 'repo.git');
  execFileSync('git', ['init', '--bare', commonDir], { windowsHide: true, stdio: 'ignore' });
  const resource = await resolveGitResource(commonDir);
  const coordinator = new GitResourceCoordinator({
    profileId: randomUUID(),
    getCurrentProcessIdentity: async () => ({ pid: process.pid, creationFileTime: '1' })
  });
  return { directory, resource, coordinator };
}

function boundAudit(f: Awaited<ReturnType<typeof fixture>>, resource: GitResource) {
  return new SqliteGitOperationAudit(f.database, { next: () => randomUUID() }, () => now, {
    resolveResourceForProject: async (projectId: string) => projectId === f.projectId ? resource : null
  });
}

describe('SqliteGitOperationAudit', () => {
  it('records queued, started, and applied exactly once with the revision in one transaction', async () => {
    const f = await fixture();
    const requestId = randomUUID();

    await f.audit.queue({ projectId: f.projectId, requestId, action: 'commit', snapshotId });
    await f.audit.start(f.projectId, requestId);
    const result = await f.audit.finish(f.projectId, requestId, 'applied');

    expect(result.revision).toBe(1);
    expect(await f.workspace.current(f.projectId)).toMatchObject({ revision: 1, complete: false, changeSource: 'git' });
    expect(f.database.prepare('SELECT status FROM local_git_actions WHERE project_id=? AND request_id=?').get(f.projectId, requestId)).toEqual({ status: 'applied' });
    expect(f.database.prepare("SELECT json_extract(payload_json,'$.status') AS status FROM events WHERE event_type='git.operation' AND correlation_id=? ORDER BY sequence").all(requestId))
      .toEqual([{ status: 'queued' }, { status: 'started' }, { status: 'applied' }]);
    expect(f.database.prepare('SELECT revision, change_source FROM workspace_mutations WHERE project_id=? AND mutation_id=?').get(f.projectId, requestId))
      .toEqual({ revision: 1, change_source: 'git' });
  });

  it('rejects request reuse and illegal transitions instead of replaying Git work', async () => {
    const f = await fixture();
    const requestId = randomUUID();
    const request = { projectId: f.projectId, requestId, action: 'stage' as const, snapshotId };

    await f.audit.queue(request);
    await expect(f.audit.queue(request)).rejects.toThrow('R3_REQUEST_MISMATCH');
    await expect(f.audit.finish(f.projectId, requestId, 'applied')).rejects.toThrow('R4_GIT_AUDIT_TRANSITION_INVALID');
    expect(f.database.prepare("SELECT count(*) AS count FROM events WHERE event_type='git.operation' AND correlation_id=?").get(requestId))
      .toEqual({ count: 1 });
  });

  it('recovers queued requests as rejected and started requests as indeterminate without replay', async () => {
    const f = await fixture();
    const { resource, coordinator } = await localResource();
    const audit = boundAudit(f, resource);
    const queuedId = randomUUID();
    const startedId = randomUUID();
    await f.audit.queue({ projectId: f.projectId, requestId: queuedId, action: 'stage', snapshotId });
    await f.audit.queue({ projectId: f.projectId, requestId: startedId, action: 'switch', snapshotId });
    await f.audit.start(f.projectId, startedId);

    const recovered = await coordinator.withExclusive(resource, randomUUID(), AbortSignal.timeout(10_000), async lease => {
      await lease.recordNotStarted();
      return audit.recover(f.projectId, resource, lease);
    });

    expect(recovered).toEqual({ rejected: [queuedId], indeterminate: [startedId], legacyBlocked: [] });
    expect(await f.workspace.current(f.projectId)).toMatchObject({ revision: 1, complete: false, changeSource: 'git' });
    expect(f.database.prepare('SELECT request_id, status FROM local_git_actions WHERE project_id=?').all(f.projectId))
      .toEqual(expect.arrayContaining([
        { request_id: queuedId, status: 'rejected' },
        { request_id: startedId, status: 'indeterminate' }
      ]));
    await expect(coordinator.withExclusive(resource, randomUUID(), AbortSignal.timeout(10_000), async lease => {
      await lease.recordNotStarted();
      return audit.recover(f.projectId, resource, lease);
    }))
      .resolves.toEqual({ rejected: [], indeterminate: [], legacyBlocked: [] });
    expect(f.database.prepare("SELECT correlation_id, json_extract(payload_json,'$.status') AS status FROM events WHERE event_type='git.operation' AND correlation_id IN (?,?) ORDER BY sequence").all(queuedId, startedId))
      .toEqual([
        { correlation_id: queuedId, status: 'queued' },
        { correlation_id: startedId, status: 'queued' },
        { correlation_id: startedId, status: 'started' },
        { correlation_id: queuedId, status: 'rejected' },
        { correlation_id: startedId, status: 'indeterminate' }
      ]);
  });

  it('requires an active coordinator lease and the resource bound to the project', async () => {
    const f = await fixture();
    const { resource: resourceA, coordinator } = await localResource();
    const { resource: resourceB } = await localResource();
    const audit = boundAudit(f, resourceB);

    await expect(coordinator.withExclusive(resourceA, randomUUID(), AbortSignal.timeout(10_000), async lease => {
      await lease.recordNotStarted();
      await f.audit.recover(f.projectId, resourceA, lease);
    })).rejects.toThrow('R4_GIT_AUDIT_RESOURCE_BINDING_REQUIRED');
    await expect(audit.recover(f.projectId, resourceB, undefined)).rejects.toThrow('R4_GIT_LEASE_REQUIRED');
    await expect(audit.recover(f.projectId, resourceB, { operationId: randomUUID() })).rejects.toThrow('R4_GIT_LEASE_REQUIRED');
    await expect(coordinator.withExclusive(resourceA, randomUUID(), AbortSignal.timeout(10_000), async lease => {
      await lease.recordNotStarted();
      return audit.recover(f.projectId, resourceB, lease);
    }))
      .rejects.toThrow('R4_GIT_LEASE_RESOURCE_MISMATCH');
    expect(await f.workspace.current(f.projectId)).toMatchObject({ revision: 0 });
  });

  it('rejects a coordinator lease after its callback resolves or rejects', async () => {
    const f = await fixture();
    const { resource, coordinator } = await localResource();
    const audit = boundAudit(f, resource);
    let resolvedLease: unknown;
    await coordinator.withExclusive(resource, randomUUID(), AbortSignal.timeout(10_000), async lease => {
      await lease.recordNotStarted();
      resolvedLease = lease;
    });
    await expect(audit.recover(f.projectId, resource, resolvedLease)).rejects.toThrow('R4_GIT_LEASE_REQUIRED');

    let rejectedLease: unknown;
    await expect(coordinator.withExclusive(resource, randomUUID(), AbortSignal.timeout(10_000), async lease => {
      await lease.recordNotStarted();
      rejectedLease = lease;
      throw new Error('injected callback failure');
    })).rejects.toThrow('injected callback failure');
    await expect(audit.recover(f.projectId, resource, rejectedLease)).rejects.toThrow('R4_GIT_LEASE_REQUIRED');
  });

  it('keeps legacy started rows blocked because they have no queued protocol provenance', async () => {
    const f = await fixture();
    const { resource, coordinator } = await localResource();
    const audit = boundAudit(f, resource);
    const legacyId = randomUUID();
    const interruptedStartId = randomUUID();
    f.database.prepare(`INSERT INTO local_git_actions
      (project_id,request_id,action,snapshot_id,status,occurred_at) VALUES(?,?,?,?,?,?)`)
      .run(f.projectId, legacyId, 'commit', snapshotId, 'started', now);
    await audit.queue({ projectId: f.projectId, requestId: interruptedStartId, action: 'stage', snapshotId });
    f.database.prepare(`UPDATE local_git_actions SET status='started' WHERE project_id=? AND request_id=?`)
      .run(f.projectId, interruptedStartId);

    const result = await coordinator.withExclusive(resource, randomUUID(), AbortSignal.timeout(10_000), async lease => {
      await lease.recordNotStarted();
      return audit.recover(f.projectId, resource, lease);
    });

    expect(result).toEqual({ rejected: [], indeterminate: [], legacyBlocked: [legacyId, interruptedStartId] });
    expect(f.database.prepare('SELECT status FROM local_git_actions WHERE project_id=? AND request_id=?').get(f.projectId, legacyId))
      .toEqual({ status: 'started' });
    expect(await f.workspace.current(f.projectId)).toMatchObject({ revision: 0 });
    expect(f.database.prepare("SELECT count(*) AS count FROM events WHERE event_type='git.operation' AND correlation_id=?").get(legacyId))
      .toEqual({ count: 0 });
    expect(f.database.prepare('SELECT status FROM local_git_actions WHERE project_id=? AND request_id=?').get(f.projectId, interruptedStartId))
      .toEqual({ status: 'started' });
  });

  it('keeps started recovery evidence and the old revision if the terminal audit write fails', async () => {
    const f = await fixture();
    const requestId = randomUUID();
    await f.audit.queue({ projectId: f.projectId, requestId, action: 'commit', snapshotId });
    await f.audit.start(f.projectId, requestId);
    f.database.exec(`CREATE TRIGGER fail_applied_audit BEFORE INSERT ON events
      WHEN NEW.event_type='git.operation' AND json_extract(NEW.payload_json,'$.status')='applied'
      BEGIN SELECT RAISE(FAIL, 'injected terminal audit failure'); END;`);

    await expect(f.audit.finish(f.projectId, requestId, 'applied')).rejects.toThrow();

    expect(await f.workspace.current(f.projectId)).toMatchObject({ revision: 0 });
    expect(f.database.prepare('SELECT status FROM local_git_actions WHERE project_id=? AND request_id=?').get(f.projectId, requestId)).toEqual({ status: 'started' });
    expect(f.database.prepare("SELECT json_extract(payload_json,'$.status') AS status FROM events WHERE event_type='git.operation' AND correlation_id=? ORDER BY sequence").all(requestId))
      .toEqual([{ status: 'queued' }, { status: 'started' }]);
  });
});
