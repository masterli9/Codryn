import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import type { IdGenerator } from '@codryn/core';
import { gitSnapshotIdSchema, uuidSchema, type EventEnvelope, type Uuid } from '@codryn/shared';
import { assertActiveGitResourceLease, type GitResource } from '../git/git-resource-coordinator.js';
import { insertEvent, validateEvent } from './sqlite-event-store.js';

export type GitAuditAction = 'stage' | 'unstage' | 'switch' | 'commit' | 'createBranch';
export type GitAuditTerminalStatus = 'applied' | 'rejected' | 'indeterminate';

export interface GitAuditRequest {
  readonly projectId: string;
  readonly requestId: string;
  readonly action: GitAuditAction;
  readonly snapshotId: string;
}

export interface GitAuditRevisionResult {
  readonly revision: number | null;
}

export interface GitAuditRecoveryResult {
  readonly rejected: readonly string[];
  readonly indeterminate: readonly string[];
  readonly legacyBlocked: readonly string[];
}

export interface GitAuditRecoveryOptions {
  /** Must resolve the project's verified Git common directory, not renderer input. */
  readonly resolveResourceForProject?: (projectId: string) => Promise<GitResource | null>;
}

interface ActionRow {
  readonly action: SQLOutputValue;
  readonly snapshot_id: SQLOutputValue;
  readonly status: SQLOutputValue;
}

interface WorkspaceRow {
  readonly revision: SQLOutputValue;
}

function safeTimestamp(value: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value)
    || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) {
    throw new TypeError('R4_GIT_AUDIT_TIMESTAMP_INVALID');
  }
  return value;
}

function request(input: GitAuditRequest): GitAuditRequest {
  if (typeof input !== 'object' || input === null) throw new TypeError('R4_GIT_AUDIT_REQUEST_INVALID');
  const projectId = uuidSchema.parse(input.projectId);
  const requestId = uuidSchema.parse(input.requestId);
  if (!['stage', 'unstage', 'switch', 'commit', 'createBranch'].includes(input.action)) throw new TypeError('R4_GIT_AUDIT_REQUEST_INVALID');
  const snapshotId = gitSnapshotIdSchema.parse(input.snapshotId);
  return { projectId, requestId, action: input.action, snapshotId };
}

function requireAction(row: ActionRow | undefined, expected: 'queued' | 'started'): ActionRow {
  if (!row || typeof row.action !== 'string' || typeof row.snapshot_id !== 'string' || typeof row.status !== 'string') {
    throw new Error('R4_GIT_AUDIT_OPERATION_NOT_FOUND');
  }
  if (row.status !== expected) throw new Error('R4_GIT_AUDIT_TRANSITION_INVALID');
  return row;
}

/**
 * Records Git request transitions and their workspace revisions in the profile database.
 */
export class SqliteGitOperationAudit {
  constructor(
    private readonly database: DatabaseSync,
    private readonly ids: IdGenerator,
    private readonly now: () => string = () => new Date().toISOString(),
    private readonly recoveryOptions: GitAuditRecoveryOptions = {}
  ) {}

  async queue(input: GitAuditRequest): Promise<void> {
    const item = request(input);
    const occurredAt = safeTimestamp(this.now());
    this.inTransaction(() => {
      if (this.database.prepare('SELECT 1 FROM local_git_actions WHERE project_id=? AND request_id=?')
        .get(item.projectId, item.requestId) !== undefined) {
        throw new Error('R3_REQUEST_MISMATCH');
      }
      this.database.prepare(`INSERT INTO local_git_actions
        (project_id, request_id, action, snapshot_id, status, occurred_at)
        VALUES (?, ?, ?, ?, 'queued', ?)`).run(
        item.projectId, item.requestId, item.action, item.snapshotId, occurredAt
      );
      this.appendEvent(item, 'queued', occurredAt);
    });
  }

  async rejectQueued(projectIdInput: string, requestIdInput: string): Promise<void> {
    const projectId = uuidSchema.parse(projectIdInput);
    const requestId = uuidSchema.parse(requestIdInput);
    const occurredAt = safeTimestamp(this.now());
    this.inTransaction(() => {
      const current = requireAction(this.action(projectId, requestId), 'queued');
      this.updateStatus(projectId, requestId, 'queued', 'rejected');
      this.appendEvent(this.eventRequest(projectId, requestId, current), 'rejected', occurredAt);
    });
  }

  async start(projectIdInput: string, requestIdInput: string): Promise<void> {
    const projectId = uuidSchema.parse(projectIdInput);
    const requestId = uuidSchema.parse(requestIdInput);
    const occurredAt = safeTimestamp(this.now());
    this.inTransaction(() => {
      const current = requireAction(this.action(projectId, requestId), 'queued');
      this.updateStatus(projectId, requestId, 'queued', 'started');
      this.appendEvent(this.eventRequest(projectId, requestId, current), 'started', occurredAt);
    });
  }

  async finish(projectIdInput: string, requestIdInput: string, status: GitAuditTerminalStatus): Promise<GitAuditRevisionResult> {
    const projectId = uuidSchema.parse(projectIdInput);
    const requestId = uuidSchema.parse(requestIdInput);
    if (!['applied', 'rejected', 'indeterminate'].includes(status)) throw new TypeError('R4_GIT_AUDIT_STATUS_INVALID');
    const occurredAt = safeTimestamp(this.now());
    return this.inTransaction(() => {
      const current = requireAction(this.action(projectId, requestId), 'started');
      const auditRequest = this.eventRequest(projectId, requestId, current);
      const revision = status === 'applied' || status === 'indeterminate'
        ? this.invalidateWorkspace(projectId, requestId, occurredAt)
        : null;
      this.updateStatus(projectId, requestId, 'started', status);
      this.appendEvent(auditRequest, status, occurredAt, revision ?? undefined);
      return { revision };
    });
  }

  /**
   * Recover only inside a live coordinator lease bound to the project's verified Git
   * common directory. Queued work is rejected; started work is indeterminate; legacy
   * rows without queued-event provenance stay blocked and untouched.
   */
  async recover(projectIdInput: string, resourceInput: GitResource, lease: unknown): Promise<GitAuditRecoveryResult> {
    const projectId = uuidSchema.parse(projectIdInput);
    assertActiveGitResourceLease(lease, resourceInput);
    const resolveResource = this.recoveryOptions.resolveResourceForProject;
    if (!resolveResource) throw new Error('R4_GIT_AUDIT_RESOURCE_BINDING_REQUIRED');
    const boundResource = await resolveResource(projectId);
    if (!boundResource) throw new Error('R4_GIT_AUDIT_RESOURCE_BINDING_REQUIRED');
    if (boundResource.identity !== resourceInput?.identity
      || boundResource.commonDir.toLocaleLowerCase('en-US') !== resourceInput?.commonDir?.toLocaleLowerCase('en-US')) {
      throw new Error('R4_GIT_AUDIT_RESOURCE_MISMATCH');
    }
    assertActiveGitResourceLease(lease, boundResource);
    const occurredAt = safeTimestamp(this.now());
    return this.inTransaction(() => {
      const rows = this.database.prepare(`SELECT request_id, action, snapshot_id, status
        FROM local_git_actions WHERE project_id=? AND status IN ('queued','started') ORDER BY rowid`).all(projectId);
      const rejected: string[] = [];
      const indeterminate: string[] = [];
      const legacyBlocked: string[] = [];
      for (const raw of rows) {
        if (typeof raw.request_id !== 'string' || typeof raw.action !== 'string'
          || typeof raw.snapshot_id !== 'string' || (raw.status !== 'queued' && raw.status !== 'started')) {
          throw new TypeError('R4_GIT_AUDIT_ROW_INVALID');
        }
        const requestId = uuidSchema.parse(raw.request_id);
        const hasQueuedEvidence = this.hasProtocolEvent(projectId, requestId, 'queued');
        const hasStartedEvidence = raw.status === 'started' && this.hasProtocolEvent(projectId, requestId, 'started');
        if (!hasQueuedEvidence || (raw.status === 'started' && !hasStartedEvidence)) {
          legacyBlocked.push(requestId);
          continue;
        }
        const current = requireAction({ action: raw.action, snapshot_id: raw.snapshot_id, status: raw.status }, raw.status);
        const status = raw.status === 'queued' ? 'rejected' : 'indeterminate';
        const auditRequest = this.eventRequest(projectId, requestId, current);
        const revision = status === 'indeterminate' ? this.invalidateWorkspace(projectId, requestId, occurredAt) : null;
        this.updateStatus(projectId, requestId, current.status as 'queued' | 'started', status);
        this.appendEvent(auditRequest, status, occurredAt, revision ?? undefined);
        (status === 'rejected' ? rejected : indeterminate).push(requestId);
      }
      return { rejected, indeterminate, legacyBlocked };
    });
  }

  private hasProtocolEvent(projectId: string, requestId: string, status: 'queued' | 'started'): boolean {
    return this.database.prepare(`SELECT 1 FROM events WHERE event_type='git.operation'
      AND correlation_id=? AND json_extract(payload_json,'$.projectId')=?
      AND json_extract(payload_json,'$.requestId')=? AND json_extract(payload_json,'$.status')=? LIMIT 1`)
      .get(requestId, projectId, requestId, status) !== undefined;
  }

  private action(projectId: string, requestId: string): ActionRow | undefined {
    return this.database.prepare(`SELECT action, snapshot_id, status FROM local_git_actions
      WHERE project_id=? AND request_id=?`).get(projectId, requestId) as ActionRow | undefined;
  }

  private eventRequest(projectId: string, requestId: string, row: ActionRow): GitAuditRequest {
    if (typeof row.action !== 'string' || typeof row.snapshot_id !== 'string') throw new TypeError('R4_GIT_AUDIT_ROW_INVALID');
    if (!['stage', 'unstage', 'switch', 'commit', 'createBranch'].includes(row.action)) throw new TypeError('R4_GIT_AUDIT_ROW_INVALID');
    return request({ projectId, requestId, action: row.action as GitAuditAction, snapshotId: row.snapshot_id });
  }

  private updateStatus(projectId: string, requestId: string, from: string, to: string): void {
    const result = this.database.prepare(`UPDATE local_git_actions SET status=?
      WHERE project_id=? AND request_id=? AND status=?`).run(to, projectId, requestId, from);
    if (result.changes !== 1) throw new Error('R4_GIT_AUDIT_TRANSITION_INVALID');
  }

  private invalidateWorkspace(projectId: string, requestId: string, occurredAt: string): number {
    const row = this.database.prepare('SELECT revision FROM workspaces WHERE id=?').get(projectId) as WorkspaceRow | undefined;
    if (!row || typeof row.revision !== 'number' || !Number.isSafeInteger(row.revision) || row.revision < 0) {
      throw new Error('R2_WORKSPACE_NOT_FOUND');
    }
    const revision = row.revision + 1;
    if (!Number.isSafeInteger(revision)) throw new Error('R4_GIT_AUDIT_REVISION_EXHAUSTED');
    const update = this.database.prepare(`UPDATE workspaces SET revision=?, observation_complete=0,
      observed_at=?, change_source='git' WHERE id=? AND revision=?`).run(revision, occurredAt, projectId, row.revision);
    if (update.changes !== 1) throw new Error('R3_STALE_VIEW');
    this.database.prepare(`INSERT INTO workspace_mutations
      (project_id, mutation_id, revision, change_source, occurred_at) VALUES (?, ?, ?, 'git', ?)`).run(
      projectId, requestId, revision, occurredAt
    );
    return revision;
  }

  private appendEvent(input: GitAuditRequest, status: string, occurredAt: string, revision?: number): void {
    const event: EventEnvelope = validateEvent({
      eventId: uuidSchema.parse(this.ids.next()),
      eventType: 'git.operation',
      eventVersion: 1,
      correlationId: input.requestId as Uuid,
      occurredAt,
      source: 'git',
      payload: {
        projectId: input.projectId,
        requestId: input.requestId,
        action: input.action,
        snapshotId: input.snapshotId,
        status,
        ...(revision === undefined ? {} : { revision })
      }
    });
    insertEvent(this.database, event);
  }

  private inTransaction<T>(effect: () => T): T {
    this.database.exec('BEGIN IMMEDIATE;');
    try {
      const result = effect();
      this.database.exec('COMMIT;');
      return result;
    } catch (error) {
      if (this.database.isTransaction) this.database.exec('ROLLBACK;');
      throw error;
    }
  }
}
