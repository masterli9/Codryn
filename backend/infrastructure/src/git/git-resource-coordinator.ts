import type { GitIndexEvidence, GitLockEvidence, GitRefEvidence } from './windows-git-locks.js';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { lstat, mkdir, realpath, stat } from 'node:fs/promises';
import { dirname, join, win32 } from 'node:path';

export interface GitProcessIdentity {
  readonly pid: number;
  readonly creationFileTime: string;
}

export interface GitResource {
  readonly commonDir: string;
  readonly identity: string;
}

export interface GitWorktreeIdentity {
  readonly gitDir: string;
  readonly identity: string;
}

export type GitResourceOperationReservation =
  | { readonly kind: 'branch-switch' | 'worktree-mutation' | 'index-only' | 'commit' | 'ref-only'; readonly worktreeId: GitWorktreeIdentity }
  | { readonly kind: 'git-mutation' };

export interface AgentRunLease {
  readonly runId: string;
  /** Call only after the agent and every process it could use to write the worktree have stopped. */
  release(): Promise<void>;
}

export interface GitResourceLease {
  readonly operationId: string;
  /**
   * May be called only after the executor proves that no worker was spawned, or that its
   * identified CREATE_SUSPENDED child was stopped before the executor sent `start`.
   */
  recordNotStarted(identity?: GitProcessIdentity): Promise<void>;
  recordPrepared(identity: GitProcessIdentity): Promise<void>;
  recordStopped(identity: GitProcessIdentity): Promise<void>;
}

export interface GitIndexEvidenceLease extends GitResourceLease {
  rememberRef(evidence: GitRefEvidence): Promise<void>;
  pendingRefs(): Promise<GitRefEvidence[]>;
  forgetRef(name: string): Promise<void>;
  rememberIndex(evidence: GitIndexEvidence): Promise<void>;
  pendingIndexes(): Promise<GitIndexEvidence[]>;
  forgetIndex(name: string): Promise<void>;
  rememberLock(evidence: GitLockEvidence): Promise<void>;
  updateLock(evidence: GitLockEvidence): Promise<void>;
  pendingLocks(): Promise<GitLockEvidence[]>;
  forgetLock(token: string): Promise<void>;
}

export type GitProcessObservation = 'running' | 'stopped' | 'reused' | 'unknown';

export interface GitResourceCoordinatorOptions {
  readonly profileId: string;
  readonly getCurrentProcessIdentity?: () => Promise<GitProcessIdentity>;
  readonly inspectProcess?: (identity: GitProcessIdentity) => Promise<GitProcessObservation>;
  readonly databasePathForResource?: (resource: GitResource) => string;
}

interface ActiveLeaseCapability {
  readonly resourceIdentity: string;
  readonly operationKind: GitResourceOperationReservation['kind'];
  readonly worktree?: GitWorktreeIdentity;
  active: boolean;
}

const activeLeaseCapabilities = new WeakMap<object, ActiveLeaseCapability>();

export function assertActiveGitResourceLease(lease: unknown, resource: GitResource): asserts lease is GitResourceLease {
  if (!lease || typeof lease !== 'object') throw new Error('R4_GIT_LEASE_REQUIRED');
  const capability = activeLeaseCapabilities.get(lease);
  if (!capability || !capability.active) throw new Error('R4_GIT_LEASE_REQUIRED');
  if (capability.resourceIdentity !== resource.identity) throw new Error('R4_GIT_LEASE_RESOURCE_MISMATCH');
}

export function assertActiveGitIndexLease(lease: unknown, resource: GitResource, gitDir: string): asserts lease is GitIndexEvidenceLease {
  assertActiveGitResourceLease(lease, resource);
  const capability = activeLeaseCapabilities.get(lease);
  if (!capability?.worktree || (capability.operationKind !== 'index-only' && capability.operationKind !== 'commit')
    || win32.relative(capability.worktree.gitDir, gitDir) !== '') throw new Error('R4_GIT_LEASE_WORKTREE_MISMATCH');
  validateWorktreeIdentity(resource, capability.worktree);
}

export function assertActiveGitCommitLease(lease: unknown, resource: GitResource, commonDir: string): asserts lease is GitIndexEvidenceLease {
  assertActiveGitResourceLease(lease, resource);
  const capability = activeLeaseCapabilities.get(lease);
  if (!capability?.worktree || capability.operationKind !== 'commit'
    || win32.relative(resource.commonDir, commonDir) !== '') throw new Error('R4_GIT_LEASE_RESOURCE_MISMATCH');
  validateWorktreeIdentity(resource, capability.worktree);
}

function validLockEvidence(value: unknown): value is GitLockEvidence {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<GitLockEvidence>;
  const id = /^(?:[a-f0-9]{16}:){3}[a-f0-9]{16}$/u;
  return typeof item.gitDir === 'string' && win32.isAbsolute(item.gitDir)
    && (item.name === 'HEAD.lock' || item.name === 'index.lock')
    && typeof item.token === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(item.token)
    && typeof item.directoryId === 'string' && id.test(item.directoryId)
    && typeof item.fileId === 'string' && id.test(item.fileId);
}

function validIndexEvidence(value: unknown): value is GitIndexEvidence {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<GitIndexEvidence>;
  const id = /^(?:[a-f0-9]{16}:){3}[a-f0-9]{16}$/u;
  return typeof item.gitDir === 'string' && win32.isAbsolute(item.gitDir)
    && typeof item.name === 'string' && /^codryn-index-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(item.name)
    && typeof item.directoryId === 'string' && id.test(item.directoryId)
    && typeof item.fileId === 'string' && id.test(item.fileId);
}

function validRefEvidence(value: unknown): value is GitRefEvidence {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<GitRefEvidence>;
  const id = /^(?:[a-f0-9]{16}:){3}[a-f0-9]{16}$/u;
  return typeof item.commonDir === 'string' && win32.isAbsolute(item.commonDir)
    && typeof item.name === 'string' && /^codryn-ref-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(item.name)
    && typeof item.commit === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(item.commit)
    && [item.parentId, item.directoryId, item.headId, item.commonId].every(value => typeof value === 'string' && id.test(value));
}

interface OwnerRow {
  readonly owner_token: string;
  readonly operation_id: string;
  readonly profile_id: string;
  readonly host_pid: number;
  readonly host_creation_file_time: string;
  readonly phase: 'reserved' | 'prepared' | 'stopped';
  readonly operation_kind: 'git-mutation' | 'branch-switch' | 'worktree-mutation' | 'index-only' | 'commit' | 'ref-only';
  readonly worktree_id: string | null;
  readonly process_pid: number | null;
  readonly process_creation_file_time: string | null;
}

const schemaVersion = 5;

function identityValid(identity: GitProcessIdentity): boolean {
  return Number.isSafeInteger(identity.pid) && identity.pid > 0 && /^\d{1,20}$/u.test(identity.creationFileTime);
}

function databasePath(resource: GitResource): string {
  return join(resource.commonDir, 'codryn', 'git-coordination.sqlite');
}

function fileIdentity(details: Awaited<ReturnType<typeof stat>>): string {
  return `${details.dev.toString(16)}:${details.ino.toString(16)}`;
}

async function ensureCoordinationTarget(resource: GitResource, filename: string): Promise<string | null> {
  await resolveAndCheckResource(resource);
  const directory = dirname(filename);
  try {
    await mkdir(directory, { recursive: false });
  } catch (error) {
    if (!(error instanceof Error) || !('code' in error) || error.code !== 'EEXIST') throw error;
  }
  const parent = await lstat(directory, { bigint: true });
  if (!parent.isDirectory() || parent.isSymbolicLink() || await realpath(directory) !== directory) {
    throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
  }
  try {
    const target = await lstat(filename, { bigint: true });
    if (!target.isFile() || target.isSymbolicLink() || await realpath(filename) !== filename) {
      throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
    }
    return fileIdentity(target);
  } catch (error) {
    if (error instanceof Error && error.message === 'R4_GIT_COORDINATION_UNAVAILABLE') throw error;
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
  }
}

async function requireCoordinationTarget(resource: GitResource, filename: string, expectedIdentity: string): Promise<void> {
  const identity = await ensureCoordinationTarget(resource, filename);
  if (identity !== expectedIdentity) throw new Error('R4_GIT_RESOURCE_CHANGED');
}

function readOwner(database: DatabaseSync): OwnerRow | undefined {
  const row = database.prepare('SELECT owner_token, operation_id, profile_id, host_pid, host_creation_file_time, phase, operation_kind, worktree_id, process_pid, process_creation_file_time FROM git_resource_owner WHERE singleton=1').get();
  if (row === undefined) return undefined;
  if (typeof row.owner_token !== 'string' || typeof row.operation_id !== 'string' || typeof row.profile_id !== 'string'
    || typeof row.host_pid !== 'number' || typeof row.host_creation_file_time !== 'string'
    || (row.phase !== 'reserved' && row.phase !== 'prepared' && row.phase !== 'stopped')
    || (row.operation_kind !== 'git-mutation' && row.operation_kind !== 'branch-switch'
      && row.operation_kind !== 'worktree-mutation' && row.operation_kind !== 'index-only' && row.operation_kind !== 'commit' && row.operation_kind !== 'ref-only')
    || (row.worktree_id !== null && typeof row.worktree_id !== 'string')
    || ((row.operation_kind === 'git-mutation') === (row.worktree_id !== null))
    || (row.process_pid !== null && typeof row.process_pid !== 'number')
    || (row.process_creation_file_time !== null && typeof row.process_creation_file_time !== 'string')) {
    throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
  }
  return {
    owner_token: row.owner_token,
    operation_id: row.operation_id,
    profile_id: row.profile_id,
    host_pid: row.host_pid,
    host_creation_file_time: row.host_creation_file_time,
    phase: row.phase,
    operation_kind: row.operation_kind,
    worktree_id: row.worktree_id,
    process_pid: row.process_pid,
    process_creation_file_time: row.process_creation_file_time,
  };
}

function hasAgentRun(database: DatabaseSync, worktreeId: string): boolean {
  return database.prepare('SELECT run_token FROM git_resource_agent_run WHERE worktree_id=? LIMIT 1').get(worktreeId) !== undefined;
}

function hasAnyAgentRun(database: DatabaseSync): boolean {
  return database.prepare('SELECT run_token FROM git_resource_agent_run LIMIT 1').get() !== undefined;
}

function beginImmediate<T>(database: DatabaseSync, effect: () => T): T {
  database.exec('BEGIN IMMEDIATE;');
  try {
    const result = effect();
    database.exec('COMMIT;');
    return result;
  } catch (error) {
    if (database.isTransaction) database.exec('ROLLBACK;');
    throw error;
  }
}

function openCoordinationDatabase(filename: string): DatabaseSync {
  const database = new DatabaseSync(filename, {
    open: true,
    readOnly: false,
    enableForeignKeyConstraints: true,
    allowExtension: false,
    timeout: 5_000,
  });
  try {
    database.enableDefensive(true);
    database.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;');
    const sync = database.prepare('PRAGMA synchronous').get()?.synchronous;
    const journal = database.prepare('PRAGMA journal_mode').get()?.journal_mode;
    if (sync !== 2 || journal !== 'wal') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
    beginImmediate(database, () => {
      let currentVersion = database.prepare('PRAGMA user_version').get()?.user_version;
      const previousVersion = currentVersion;
      if (currentVersion === 1) {
        database.exec('ALTER TABLE git_resource_owner RENAME TO git_resource_owner_v1;');
        createOwnerSchema(database);
        createAgentRunSchema(database);
        database.exec(`INSERT INTO git_resource_owner (
          singleton,owner_token,operation_id,profile_id,host_pid,host_creation_file_time,phase,
          operation_kind,worktree_id,process_pid,process_creation_file_time
        ) SELECT singleton,owner_token,operation_id,profile_id,host_pid,host_creation_file_time,phase,
          'git-mutation',NULL,process_pid,process_creation_file_time FROM git_resource_owner_v1;`);
        database.exec('DROP TABLE git_resource_owner_v1;');
        currentVersion = schemaVersion;
      } else if (currentVersion === 2) {
        database.exec('ALTER TABLE git_resource_owner RENAME TO git_resource_owner_v2;');
        createOwnerSchema(database);
        database.exec(`INSERT INTO git_resource_owner (
          singleton,owner_token,operation_id,profile_id,host_pid,host_creation_file_time,phase,
          operation_kind,worktree_id,process_pid,process_creation_file_time
        ) SELECT singleton,owner_token,operation_id,profile_id,host_pid,host_creation_file_time,phase,
          operation_kind,worktree_id,process_pid,process_creation_file_time FROM git_resource_owner_v2;`);
        database.exec('DROP TABLE git_resource_owner_v2;');
        currentVersion = schemaVersion;
      } else if (currentVersion === 3) {
        database.exec('ALTER TABLE git_resource_owner RENAME TO git_resource_owner_v3;');
        createOwnerSchema(database);
        database.exec(`INSERT INTO git_resource_owner (
          singleton,owner_token,operation_id,profile_id,host_pid,host_creation_file_time,phase,
          operation_kind,worktree_id,process_pid,process_creation_file_time
        ) SELECT singleton,owner_token,operation_id,profile_id,host_pid,host_creation_file_time,phase,
          operation_kind,worktree_id,process_pid,process_creation_file_time FROM git_resource_owner_v3;
        DROP TABLE git_resource_owner_v3;`);
        currentVersion = schemaVersion;
      } else if (currentVersion === 4) {
        currentVersion = schemaVersion;
      } else if (currentVersion === 0) {
        const existing = database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='git_resource_owner'").get();
        const existingRuns = database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='git_resource_agent_run'").get();
        if (existing !== undefined || existingRuns !== undefined) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
        createOwnerSchema(database);
        createAgentRunSchema(database);
        currentVersion = schemaVersion;
      } else if (currentVersion !== schemaVersion) {
        throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
      }
      const lockTable = database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='git_resource_lock_evidence'").get();
      if (previousVersion === schemaVersion) {
        if (lockTable === undefined) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
      } else {
        if (lockTable !== undefined) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
        database.exec(`CREATE TABLE git_resource_lock_evidence (
          token TEXT PRIMARY KEY, worktree_id TEXT NOT NULL, operation_id TEXT NOT NULL,
          evidence_json TEXT NOT NULL CHECK(json_valid(evidence_json))
        ) STRICT;`);
      }
      database.exec(`PRAGMA user_version=${schemaVersion};`);
    });
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}

function createOwnerSchema(database: DatabaseSync): void {
  database.exec(`CREATE TABLE git_resource_owner (
        singleton INTEGER PRIMARY KEY CHECK(singleton=1),
        owner_token TEXT NOT NULL,
        operation_id TEXT NOT NULL,
        profile_id TEXT NOT NULL,
        host_pid INTEGER NOT NULL CHECK(host_pid > 0),
        host_creation_file_time TEXT NOT NULL,
        phase TEXT NOT NULL CHECK(phase IN ('reserved','prepared','stopped')),
        operation_kind TEXT NOT NULL CHECK(operation_kind IN ('git-mutation','branch-switch','worktree-mutation','index-only','commit','ref-only')),
        worktree_id TEXT,
        process_pid INTEGER,
        process_creation_file_time TEXT,
        CHECK((process_pid IS NULL) = (process_creation_file_time IS NULL)),
        CHECK((operation_kind='git-mutation') = (worktree_id IS NULL))
      ) STRICT;`);
}

function createAgentRunSchema(database: DatabaseSync): void {
  database.exec(`CREATE TABLE git_resource_agent_run (
    run_token TEXT PRIMARY KEY,
    worktree_id TEXT NOT NULL,
    run_id TEXT NOT NULL,
    profile_id TEXT NOT NULL,
    host_pid INTEGER NOT NULL CHECK(host_pid > 0),
    host_creation_file_time TEXT NOT NULL,
    UNIQUE(worktree_id,run_id)
  ) STRICT;`);
}

function isFixedLocalVolume(root: string): boolean {
  if (process.platform !== 'win32' || !/^[A-Za-z]:\\$/u.test(root)) return false;
  const windowsDirectory = process.env.WINDIR ?? process.env.SystemRoot;
  if (!windowsDirectory || !win32.isAbsolute(windowsDirectory)) return false;
  const powershell = join(windowsDirectory, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const source = '[System.Runtime.InteropServices.DllImport("kernel32.dll", CharSet=System.Runtime.InteropServices.CharSet.Unicode)] public static extern uint GetDriveType(string root);';
  try {
    const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
    const result = execFileSync(powershell, [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
      'Add-Type -Namespace CodrynR4 -Name DriveProbe -MemberDefinition ' + literal(source) + '; [CodrynR4.DriveProbe]::GetDriveType(' + literal(root) + ')',
    ], { encoding: 'utf8', windowsHide: true, timeout: 10_000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return result === '3';
  } catch {
    return false;
  }
}

export async function resolveGitResource(commonDirInput: string): Promise<GitResource> {
  if (process.platform !== 'win32' || !win32.isAbsolute(commonDirInput) || commonDirInput.startsWith('\\\\')) {
    throw new Error('R4_GIT_RESOURCE_UNSUPPORTED');
  }
  try {
    const commonDir = await realpath(commonDirInput);
    const parsed = win32.parse(commonDir);
    if (!/^[A-Za-z]:\\$/u.test(parsed.root) || !isFixedLocalVolume(parsed.root)) throw new Error('R4_GIT_RESOURCE_UNSUPPORTED');
    const details = await stat(commonDir, { bigint: true });
    if (!details.isDirectory() || details.dev < 0n || details.ino <= 0n) throw new Error('R4_GIT_RESOURCE_UNSUPPORTED');
    return { commonDir, identity: fileIdentity(details) };
  } catch (error) {
    if (error instanceof Error && error.message === 'R4_GIT_RESOURCE_UNSUPPORTED') throw error;
    throw new Error('R4_GIT_RESOURCE_UNAVAILABLE');
  }
}

function sameResource(left: GitResource, right: GitResource): boolean {
  return left.identity === right.identity && left.commonDir.toLocaleLowerCase('en-US') === right.commonDir.toLocaleLowerCase('en-US');
}

function validateWorktreeIdentity(resource: GitResource, candidate: GitWorktreeIdentity): GitWorktreeIdentity {
  if (!candidate || typeof candidate.gitDir !== 'string' || typeof candidate.identity !== 'string'
    || !win32.isAbsolute(candidate.gitDir) || !/^[a-f0-9]{1,16}:[a-f0-9]{1,32}$/iu.test(candidate.identity)) {
    throw new Error('R4_GIT_WORKTREE_UNAVAILABLE');
  }
  try {
    const commonDir = realpathSync.native(resource.commonDir);
    const worktreeGitDir = realpathSync.native(candidate.gitDir);
    const requestedPath = win32.resolve(candidate.gitDir).toLocaleLowerCase('en-US');
    if (requestedPath !== win32.resolve(worktreeGitDir).toLocaleLowerCase('en-US')) throw new Error('R4_GIT_WORKTREE_CHANGED');
    const commonDirDetails = statSync(commonDir, { bigint: true });
    if (!commonDirDetails.isDirectory() || fileIdentity(commonDirDetails) !== resource.identity) throw new Error('R4_GIT_RESOURCE_CHANGED');
    const gitDirEntry = lstatSync(candidate.gitDir, { bigint: true });
    if (!gitDirEntry.isDirectory() || gitDirEntry.isSymbolicLink()) throw new Error('R4_GIT_WORKTREE_CHANGED');
    const gitDirDetails = statSync(worktreeGitDir, { bigint: true });
    if (!gitDirDetails.isDirectory() || fileIdentity(gitDirDetails) !== candidate.identity.toLowerCase()) {
      throw new Error('R4_GIT_WORKTREE_CHANGED');
    }
    if (worktreeGitDir.toLocaleLowerCase('en-US') !== commonDir.toLocaleLowerCase('en-US')) {
      const worktreesDir = join(commonDir, 'worktrees');
      const worktreesEntry = lstatSync(worktreesDir, { bigint: true });
      if (!worktreesEntry.isDirectory() || worktreesEntry.isSymbolicLink()) throw new Error('R4_GIT_WORKTREE_CHANGED');
      const canonicalWorktreesDir = realpathSync.native(worktreesDir);
      if (canonicalWorktreesDir.toLocaleLowerCase('en-US') !== worktreesDir.toLocaleLowerCase('en-US')) throw new Error('R4_GIT_WORKTREE_CHANGED');
      const relativeGitDir = win32.relative(canonicalWorktreesDir, worktreeGitDir);
      if (!relativeGitDir || relativeGitDir === '..' || relativeGitDir.startsWith(`..${win32.sep}`)
        || win32.isAbsolute(relativeGitDir) || win32.dirname(relativeGitDir) !== '.') {
        throw new Error('R4_GIT_WORKTREE_CHANGED');
      }
      const commonDirPointer = join(worktreeGitDir, 'commondir');
      const pointerEntry = lstatSync(commonDirPointer, { bigint: true });
      if (!pointerEntry.isFile() || pointerEntry.isSymbolicLink()) throw new Error('R4_GIT_WORKTREE_CHANGED');
      const commonDirReference = readFileSync(commonDirPointer, 'utf8').trim();
      if (!commonDirReference || win32.isAbsolute(commonDirReference)) throw new Error('R4_GIT_WORKTREE_CHANGED');
      const pointedCommonDir = realpathSync.native(win32.resolve(worktreeGitDir, commonDirReference));
      if (pointedCommonDir.toLocaleLowerCase('en-US') !== commonDir.toLocaleLowerCase('en-US')) throw new Error('R4_GIT_WORKTREE_CHANGED');
    }
    return { gitDir: worktreeGitDir, identity: fileIdentity(gitDirDetails) };
  } catch (error) {
    if (error instanceof Error && (error.message === 'R4_GIT_WORKTREE_CHANGED' || error.message === 'R4_GIT_WORKTREE_UNAVAILABLE')) throw error;
    throw new Error('R4_GIT_WORKTREE_UNAVAILABLE');
  }
}

function asProcessIdentity(pid: number, creationFileTime: string): GitProcessIdentity {
  const identity = { pid, creationFileTime };
  if (!identityValid(identity)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
  return identity;
}

export class GitResourceCoordinator {
  private readonly profileId: string;
  private readonly getCurrentProcessIdentity: () => Promise<GitProcessIdentity>;
  private readonly inspectProcess: (identity: GitProcessIdentity) => Promise<GitProcessObservation>;
  private readonly databasePathForResource: (resource: GitResource) => string;

  constructor(options: GitResourceCoordinatorOptions) {
    if (options.profileId.length === 0 || options.profileId.length > 200) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
    this.profileId = options.profileId;
    this.getCurrentProcessIdentity = options.getCurrentProcessIdentity ?? (async () => {
      const helper = await import('./windows-git-mutation-executor.js');
      return helper.getCurrentProcessIdentity();
    });
    this.inspectProcess = options.inspectProcess ?? (async (identity) => {
      const helper = await import('./windows-git-mutation-executor.js');
      return helper.inspectProcess(identity);
    });
    this.databasePathForResource = options.databasePathForResource ?? databasePath;
  }

  async withExclusive<T>(
    resourceInput: GitResource,
    operationId: string,
    signal: AbortSignal,
    run: (lease: GitResourceLease) => Promise<T>,
    reservation?: GitResourceOperationReservation,
  ): Promise<T> {
    if (!operationId || operationId.length > 200) throw new Error('R4_GIT_OPERATION_INVALID');
    if (reservation !== undefined && reservation.kind !== 'git-mutation' && reservation.kind !== 'branch-switch'
      && reservation.kind !== 'worktree-mutation' && reservation.kind !== 'index-only' && reservation.kind !== 'commit' && reservation.kind !== 'ref-only') {
      throw new Error('R4_GIT_OPERATION_INVALID');
    }
    signal.throwIfAborted();
    const resource = await resolveGitResource(resourceInput.commonDir);
    if (!sameResource(resourceInput, resource)) throw new Error('R4_GIT_RESOURCE_CHANGED');
    const worktreeIdInput = reservation && reservation.kind !== 'git-mutation' ? reservation.worktreeId : undefined;
    const worktree = worktreeIdInput ? validateWorktreeIdentity(resource, worktreeIdInput) : undefined;
    const hostIdentity = await this.getCurrentProcessIdentity();
    if (!identityValid(hostIdentity)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
    const filename = this.databasePathForResource(resource);
    const token = randomUUID();
    let recordStopped = false;
    let activeDatabase: DatabaseSync | undefined;
    let coordinationFileIdentity: string | undefined;
    try {
      const preOpenIdentity = await ensureCoordinationTarget(resource, filename);
      const database = openCoordinationDatabase(filename);
      activeDatabase = database;
      try {
        const openedIdentity = await ensureCoordinationTarget(resource, filename);
        if (openedIdentity === null || (preOpenIdentity !== null && openedIdentity !== preOpenIdentity)) {
          throw new Error('R4_GIT_RESOURCE_CHANGED');
        }
        const databaseIdentity = openedIdentity;
        coordinationFileIdentity = databaseIdentity;
        await requireCoordinationTarget(resource, filename, databaseIdentity);
      } catch (error) {
        database.close();
        activeDatabase = undefined;
        throw error;
      }
      const databaseIdentity = coordinationFileIdentity;
      if (databaseIdentity === undefined) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
      await this.recoverOwner(database, resource, filename, databaseIdentity);
      signal.throwIfAborted();
      await requireCoordinationTarget(resource, filename, databaseIdentity);
      const inserted = beginImmediate(database, () => {
        if (readOwner(database)) return false;
        if (worktree && worktreeIdInput) {
          const transactionWorktree = validateWorktreeIdentity(resource, worktreeIdInput);
          if (transactionWorktree.identity !== worktree.identity) return false;
          if ((reservation?.kind === 'branch-switch' || reservation?.kind === 'worktree-mutation')
            && hasAgentRun(database, transactionWorktree.identity)) return false;
        }
        if ((reservation === undefined || reservation.kind === 'git-mutation') && hasAnyAgentRun(database)) return false;
        database.prepare('INSERT INTO git_resource_owner (singleton,owner_token,operation_id,profile_id,host_pid,host_creation_file_time,phase,operation_kind,worktree_id,process_pid,process_creation_file_time) VALUES(1,?,?,?,?,?,?,?,?,NULL,NULL)')
          .run(token, operationId, this.profileId, hostIdentity.pid, hostIdentity.creationFileTime, 'reserved', reservation?.kind ?? 'git-mutation', worktree?.identity ?? null);
        return true;
      });
      if (!inserted) throw new Error('R3_PROJECT_BUSY');
      await requireCoordinationTarget(resource, filename, databaseIdentity);
      const lease: GitIndexEvidenceLease = {
        operationId,
        rememberRef: async evidence => {
          if (!worktree || !validRefEvidence(evidence)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          assertActiveGitCommitLease(lease, resource, evidence.commonDir);
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          assertActiveGitCommitLease(lease, resource, evidence.commonDir);
          beginImmediate(database, () => {
            const owner = readOwner(database);
            if (owner?.owner_token !== token || owner.phase !== 'stopped') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            database.prepare('INSERT INTO git_resource_lock_evidence (token,worktree_id,operation_id,evidence_json) VALUES(?,?,?,?)')
              .run(evidence.name.slice('codryn-ref-'.length), worktree.identity, operationId, JSON.stringify(evidence));
          });
          await requireCoordinationTarget(resource, filename, databaseIdentity);
        },
        pendingRefs: async () => {
          if (!worktree) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          assertActiveGitCommitLease(lease, resource, resource.commonDir);
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          const rows = database.prepare('SELECT token,worktree_id,evidence_json FROM git_resource_lock_evidence ORDER BY rowid').all();
          const refs: GitRefEvidence[] = [];
          for (const row of rows) {
            if (typeof row.evidence_json !== 'string' || typeof row.token !== 'string' || typeof row.worktree_id !== 'string')
              throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            let item: unknown;
            try { item = JSON.parse(row.evidence_json); } catch { throw new Error('R4_GIT_COORDINATION_UNAVAILABLE'); }
            if (validRefEvidence(item) && item.name.slice('codryn-ref-'.length) === row.token
              && win32.relative(resource.commonDir, item.commonDir) === '') refs.push(item);
            else if (!(validIndexEvidence(item) && item.name.slice('codryn-index-'.length) === row.token
                && (row.worktree_id !== worktree.identity || win32.relative(worktree.gitDir, item.gitDir) === ''))
              && !(validLockEvidence(item) && item.token === row.token
                && (row.worktree_id !== worktree.identity || win32.relative(worktree.gitDir, item.gitDir) === '')))
              throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          }
          return refs;
        },
        forgetRef: async name => {
          if (!worktree || !/^codryn-ref-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(name)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          assertActiveGitCommitLease(lease, resource, resource.commonDir);
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          beginImmediate(database, () => {
            const owner = readOwner(database);
            if (owner?.owner_token !== token || owner.phase !== 'stopped') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            const refToken = name.slice('codryn-ref-'.length);
            const row = database.prepare('SELECT evidence_json FROM git_resource_lock_evidence WHERE token=?').get(refToken);
            if (typeof row?.evidence_json !== 'string') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            let item: unknown;
            try { item = JSON.parse(row.evidence_json); } catch { throw new Error('R4_GIT_COORDINATION_UNAVAILABLE'); }
            if (!validRefEvidence(item) || item.name !== name || win32.relative(resource.commonDir, item.commonDir) !== '')
              throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            const result = database.prepare('DELETE FROM git_resource_lock_evidence WHERE token=?').run(refToken);
            if (result.changes !== 1) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          });
          await requireCoordinationTarget(resource, filename, databaseIdentity);
        },
        rememberIndex: async evidence => {
          if (!worktree || !validIndexEvidence(evidence)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          assertActiveGitIndexLease(lease, resource, evidence.gitDir);
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          beginImmediate(database, () => {
            const owner = readOwner(database);
            if (owner?.owner_token !== token || owner.phase !== 'stopped') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            database.prepare('INSERT INTO git_resource_lock_evidence (token,worktree_id,operation_id,evidence_json) VALUES(?,?,?,?)')
              .run(evidence.name.slice('codryn-index-'.length), worktree.identity, operationId, JSON.stringify(evidence));
          });
          await requireCoordinationTarget(resource, filename, databaseIdentity);
        },
        pendingIndexes: async () => {
          if (!worktree) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          assertActiveGitIndexLease(lease, resource, worktree.gitDir);
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          const rows = database.prepare('SELECT token,evidence_json FROM git_resource_lock_evidence WHERE worktree_id=? ORDER BY rowid').all(worktree.identity);
          const indexes: GitIndexEvidence[] = [];
          for (const row of rows) {
            if (typeof row.evidence_json !== 'string' || typeof row.token !== 'string') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            let item: unknown;
            try { item = JSON.parse(row.evidence_json); } catch { throw new Error('R4_GIT_COORDINATION_UNAVAILABLE'); }
            if (validIndexEvidence(item) && item.name.slice('codryn-index-'.length) === row.token
              && win32.relative(worktree.gitDir, item.gitDir) === '') indexes.push(item);
            else if (!(validLockEvidence(item) && item.token === row.token && win32.relative(worktree.gitDir, item.gitDir) === '')
              && !(validRefEvidence(item) && item.name.slice('codryn-ref-'.length) === row.token && win32.relative(resource.commonDir, item.commonDir) === ''))
              throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          }
          return indexes;
        },
        forgetIndex: async name => {
          if (!/^codryn-index-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(name)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          if (!worktree) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          assertActiveGitIndexLease(lease, resource, worktree.gitDir);
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          beginImmediate(database, () => {
            const owner = readOwner(database);
            if (owner?.owner_token !== token || owner.phase !== 'stopped') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            const result = database.prepare("DELETE FROM git_resource_lock_evidence WHERE token=? AND worktree_id=? AND json_extract(evidence_json,'$.name')=?")
              .run(name.slice('codryn-index-'.length), worktree.identity, name);
            if (result.changes !== 1) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          });
          await requireCoordinationTarget(resource, filename, databaseIdentity);
        },
        rememberLock: async evidence => {
          if (!worktree || !validLockEvidence(evidence)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          assertActiveGitIndexLease(lease, resource, evidence.gitDir);
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          assertActiveGitIndexLease(lease, resource, evidence.gitDir);
          beginImmediate(database, () => {
            if (readOwner(database)?.owner_token !== token) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            database.prepare('INSERT INTO git_resource_lock_evidence (token,worktree_id,operation_id,evidence_json) VALUES(?,?,?,?)')
              .run(evidence.token, worktree.identity, operationId, JSON.stringify(evidence));
          });
          await requireCoordinationTarget(resource, filename, databaseIdentity);
        },
        updateLock: async evidence => {
          if (!worktree || !validLockEvidence(evidence)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          assertActiveGitIndexLease(lease, resource, evidence.gitDir);
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          beginImmediate(database, () => {
            const owner = readOwner(database);
            if (owner?.owner_token !== token || owner.phase !== 'stopped') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            const row = database.prepare('SELECT evidence_json FROM git_resource_lock_evidence WHERE token=? AND worktree_id=?').get(evidence.token, worktree.identity);
            if (typeof row?.evidence_json !== 'string') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            let previous: unknown;
            try { previous = JSON.parse(row.evidence_json); } catch { throw new Error('R4_GIT_COORDINATION_UNAVAILABLE'); }
            if (!validLockEvidence(previous) || previous.gitDir !== evidence.gitDir || previous.name !== evidence.name
              || previous.token !== evidence.token || previous.directoryId !== evidence.directoryId
              || previous.fileId.split(':').slice(0, 3).join(':') !== evidence.fileId.split(':').slice(0, 3).join(':')) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            database.prepare('UPDATE git_resource_lock_evidence SET evidence_json=? WHERE token=? AND worktree_id=?')
              .run(JSON.stringify(evidence), evidence.token, worktree.identity);
          });
          await requireCoordinationTarget(resource, filename, databaseIdentity);
        },
        pendingLocks: async () => {
          if (!worktree) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          assertActiveGitIndexLease(lease, resource, worktree.gitDir);
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          const rows = database.prepare('SELECT token,evidence_json FROM git_resource_lock_evidence WHERE worktree_id=? ORDER BY rowid').all(worktree.identity);
          const locks: GitLockEvidence[] = [];
          for (const row of rows) {
            if (typeof row.evidence_json !== 'string' || typeof row.token !== 'string') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            let item: unknown;
            try { item = JSON.parse(row.evidence_json); } catch { throw new Error('R4_GIT_COORDINATION_UNAVAILABLE'); }
            if (validLockEvidence(item) && item.token === row.token && win32.relative(worktree.gitDir, item.gitDir) === '') locks.push(item);
            else if (!(validIndexEvidence(item) && item.name.slice('codryn-index-'.length) === row.token && win32.relative(worktree.gitDir, item.gitDir) === '')
              && !(validRefEvidence(item) && item.name.slice('codryn-ref-'.length) === row.token && win32.relative(resource.commonDir, item.commonDir) === ''))
              throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          }
          return locks;
        },
        forgetLock: async lockToken => {
          if (!worktree || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(lockToken)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          assertActiveGitIndexLease(lease, resource, worktree.gitDir);
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          beginImmediate(database, () => {
            const owner = readOwner(database);
            if (owner?.owner_token !== token || owner.phase !== 'stopped') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            const result = database.prepare("DELETE FROM git_resource_lock_evidence WHERE token=? AND worktree_id=? AND json_extract(evidence_json,'$.name') IN ('HEAD.lock','index.lock')").run(lockToken, worktree.identity);
            if (result.changes !== 1) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          });
          await requireCoordinationTarget(resource, filename, databaseIdentity);
        },
        recordNotStarted: async (identity) => {
          assertActiveGitResourceLease(lease, resource);
          if (identity !== undefined) {
            if (!identityValid(identity)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            const processStatus = await this.inspectSafely(identity);
            if (processStatus !== 'stopped' && processStatus !== 'reused') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          }
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          assertActiveGitResourceLease(lease, resource);
          const previous = readOwner(database);
          if (!previous || previous.owner_token !== token || (previous.phase !== 'reserved' && previous.phase !== 'stopped')) {
            throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          }
          if (previous.phase === 'reserved' && (previous.process_pid !== null || previous.process_creation_file_time !== null)) {
            throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          }
          recordStopped = false;
          if (previous.phase === 'stopped' && previous.process_pid !== null) {
            if (previous.process_creation_file_time === null) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            const previousIdentity = { pid: previous.process_pid, creationFileTime: previous.process_creation_file_time };
            const processStatus = await this.inspectSafely(previousIdentity);
            if (processStatus !== 'stopped' && processStatus !== 'reused') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          }
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          assertActiveGitResourceLease(lease, resource);
          beginImmediate(database, () => {
            const current = readOwner(database);
            if (!current || current.owner_token !== token || current.phase !== previous.phase
              || current.process_pid !== previous.process_pid
              || current.process_creation_file_time !== previous.process_creation_file_time) {
              throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            }
            const updated = database.prepare("UPDATE git_resource_owner SET phase='stopped' WHERE singleton=1 AND owner_token=? AND phase=? AND process_pid IS ? AND process_creation_file_time IS ?")
              .run(token, previous.phase, previous.process_pid, previous.process_creation_file_time);
            if (updated.changes !== 1) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          });
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          recordStopped = true;
        },
        recordPrepared: async (identity) => {
          recordStopped = false;
          assertActiveGitResourceLease(lease, resource);
          if (!identityValid(identity)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          assertActiveGitResourceLease(lease, resource);
          const previous = readOwner(database);
          if (!previous || previous.owner_token !== token || (previous.phase !== 'reserved' && previous.phase !== 'stopped')) {
            throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          }
          if (previous.phase === 'reserved' && (previous.process_pid !== null || previous.process_creation_file_time !== null)) {
            throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          }
          if (previous.phase === 'stopped' && previous.process_pid !== null) {
            if (previous.process_creation_file_time === null) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            const previousIdentity = { pid: previous.process_pid, creationFileTime: previous.process_creation_file_time };
            const processStatus = await this.inspectSafely(previousIdentity);
            if (processStatus !== 'stopped' && processStatus !== 'reused') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            if (previousIdentity.pid === identity.pid && previousIdentity.creationFileTime === identity.creationFileTime) {
              throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            }
          }
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          assertActiveGitResourceLease(lease, resource);
          beginImmediate(database, () => {
            const current = readOwner(database);
            if (!current || current.owner_token !== token || current.phase !== previous.phase
              || current.process_pid !== previous.process_pid
              || current.process_creation_file_time !== previous.process_creation_file_time) {
              throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            }
            const result = database.prepare("UPDATE git_resource_owner SET phase='prepared',process_pid=?,process_creation_file_time=? WHERE singleton=1 AND owner_token=? AND phase=? AND process_pid IS ? AND process_creation_file_time IS ?")
              .run(identity.pid, identity.creationFileTime, token, previous.phase, previous.process_pid, previous.process_creation_file_time);
            if (result.changes !== 1) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          });
          recordStopped = false;
          await requireCoordinationTarget(resource, filename, databaseIdentity);
        },
        recordStopped: async (identity) => {
          assertActiveGitResourceLease(lease, resource);
          if (!identityValid(identity)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          assertActiveGitResourceLease(lease, resource);
          beginImmediate(database, () => {
            const result = database.prepare("UPDATE git_resource_owner SET phase='stopped' WHERE singleton=1 AND owner_token=? AND phase='prepared' AND process_pid=? AND process_creation_file_time=?")
              .run(token, identity.pid, identity.creationFileTime);
            if (result.changes !== 1) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          });
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          recordStopped = true;
        },
      };
      let result: T;
      activeLeaseCapabilities.set(lease, {
        resourceIdentity: resource.identity, operationKind: reservation?.kind ?? 'git-mutation', active: true,
        ...(worktree ? { worktree } : {})
      });
      try {
        result = await run(lease);
      } catch (error) {
        activeLeaseCapabilities.delete(lease);
        if (recordStopped) await this.release(database, token, resource, filename, databaseIdentity);
        throw error;
      }
      activeLeaseCapabilities.delete(lease);
      if (!recordStopped) throw new Error('R4_GIT_RECOVERY_REQUIRED');
      await this.release(database, token, resource, filename, databaseIdentity);
      return result;
    } finally {
      activeDatabase?.close();
    }
  }

  async registerAgentRun(
    resourceInput: GitResource,
    worktreeIdInput: GitWorktreeIdentity,
    runId: string,
    signal: AbortSignal,
  ): Promise<AgentRunLease> {
    if (!runId || runId.length > 200) throw new Error('R4_GIT_OPERATION_INVALID');
    signal.throwIfAborted();
    const resource = await resolveGitResource(resourceInput.commonDir);
    if (!sameResource(resourceInput, resource)) throw new Error('R4_GIT_RESOURCE_CHANGED');
    const worktreeId = validateWorktreeIdentity(resource, worktreeIdInput);
    const hostIdentity = await this.getCurrentProcessIdentity();
    if (!identityValid(hostIdentity)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
    const filename = this.databasePathForResource(resource);
    const token = randomUUID();
    let activeDatabase: DatabaseSync | undefined;
    let databaseIdentity: string | undefined;
    try {
      const preOpenIdentity = await ensureCoordinationTarget(resource, filename);
      const database = openCoordinationDatabase(filename);
      activeDatabase = database;
      try {
        const openedIdentity = await ensureCoordinationTarget(resource, filename);
        if (openedIdentity === null || (preOpenIdentity !== null && openedIdentity !== preOpenIdentity)) throw new Error('R4_GIT_RESOURCE_CHANGED');
        databaseIdentity = openedIdentity;
        await requireCoordinationTarget(resource, filename, openedIdentity);
      } catch (error) {
        database.close();
        activeDatabase = undefined;
        throw error;
      }
      await this.recoverOwner(database, resource, filename, databaseIdentity);
      signal.throwIfAborted();
      await requireCoordinationTarget(resource, filename, databaseIdentity);
      const inserted = beginImmediate(database, () => {
        const owner = readOwner(database);
        if (owner && (owner.operation_kind === 'git-mutation'
          || ((owner.operation_kind === 'branch-switch' || owner.operation_kind === 'worktree-mutation')
            && owner.worktree_id === worktreeId.identity))) return false;
        if (hasAgentRun(database, worktreeId.identity)) return false;
        const verifiedWorktree = validateWorktreeIdentity(resource, worktreeId);
        if (verifiedWorktree.identity !== worktreeId.identity) return false;
        database.prepare('INSERT INTO git_resource_agent_run (run_token,worktree_id,run_id,profile_id,host_pid,host_creation_file_time) VALUES(?,?,?,?,?,?)')
          .run(token, worktreeId.identity, runId, this.profileId, hostIdentity.pid, hostIdentity.creationFileTime);
        return true;
      });
      await requireCoordinationTarget(resource, filename, databaseIdentity);
      if (!inserted) throw new Error('R3_PROJECT_BUSY');
    } finally {
      activeDatabase?.close();
    }

    let released = false;
    return {
      runId,
      release: async () => {
        if (released) return;
        const currentResource = await resolveGitResource(resource.commonDir);
        if (!sameResource(resource, currentResource)) throw new Error('R4_GIT_RESOURCE_CHANGED');
        const verifiedWorktree = validateWorktreeIdentity(resource, worktreeId);
        if (verifiedWorktree.identity !== worktreeId.identity) throw new Error('R4_GIT_WORKTREE_CHANGED');
        const releaseDatabase = openCoordinationDatabase(filename);
        try {
          await requireCoordinationTarget(resource, filename, databaseIdentity as string);
          const removed = beginImmediate(releaseDatabase, () => releaseDatabase.prepare('DELETE FROM git_resource_agent_run WHERE run_token=? AND worktree_id=? AND run_id=? AND profile_id=?')
            .run(token, worktreeId.identity, runId, this.profileId).changes === 1);
          if (!removed) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          await requireCoordinationTarget(resource, filename, databaseIdentity as string);
          released = true;
        } finally {
          releaseDatabase.close();
        }
      },
    };
  }

  private async recoverOwner(database: DatabaseSync, resource: GitResource, filename: string, databaseIdentity: string): Promise<void> {
    await requireCoordinationTarget(resource, filename, databaseIdentity);
    const owner = readOwner(database);
    if (!owner) return;
    const host = asProcessIdentity(owner.host_pid, owner.host_creation_file_time);
    const hostStatus = await this.inspectSafely(host);
    if (hostStatus === 'running' || hostStatus === 'unknown') throw new Error('R3_PROJECT_BUSY');
    let processStatus: GitProcessObservation | null = null;
    if (owner.process_pid !== null && owner.process_creation_file_time !== null) {
      processStatus = await this.inspectSafely(asProcessIdentity(owner.process_pid, owner.process_creation_file_time));
      if (processStatus === 'running' || processStatus === 'unknown') throw new Error('R3_PROJECT_BUSY');
    } else if (owner.phase !== 'stopped') {
      throw new Error('R3_PROJECT_BUSY');
    }
    await requireCoordinationTarget(resource, filename, databaseIdentity);
    const recovered = beginImmediate(database, () => {
      const current = readOwner(database);
      if (!current || current.owner_token !== owner.owner_token || current.phase !== owner.phase
        || current.host_pid !== owner.host_pid || current.host_creation_file_time !== owner.host_creation_file_time
        || current.operation_kind !== owner.operation_kind || current.worktree_id !== owner.worktree_id
        || current.process_pid !== owner.process_pid || current.process_creation_file_time !== owner.process_creation_file_time) return false;
      if (hostStatus !== 'stopped' && hostStatus !== 'reused') return false;
      if (processStatus !== null && processStatus !== 'stopped' && processStatus !== 'reused') return false;
      return database.prepare('DELETE FROM git_resource_owner WHERE singleton=1 AND owner_token=?').run(owner.owner_token).changes === 1;
    });
    await requireCoordinationTarget(resource, filename, databaseIdentity);
    if (!recovered) throw new Error('R3_PROJECT_BUSY');
  }

  private async inspectSafely(identity: GitProcessIdentity): Promise<GitProcessObservation> {
    try {
      const result = await this.inspectProcess(identity);
      return result === 'running' || result === 'stopped' || result === 'reused' ? result : 'unknown';
    } catch {
      return 'unknown';
    }
  }

  private async release(database: DatabaseSync, token: string, resource: GitResource, filename: string, databaseIdentity: string): Promise<void> {
    await requireCoordinationTarget(resource, filename, databaseIdentity);
    beginImmediate(database, () => {
      database.prepare('DELETE FROM git_resource_owner WHERE singleton=1 AND owner_token=? AND phase IN (\'reserved\',\'stopped\')').run(token);
    });
    await requireCoordinationTarget(resource, filename, databaseIdentity);
  }
}

async function resolveAndCheckResource(expected: GitResource): Promise<void> {
  try {
    const commonDir = await realpath(expected.commonDir);
    const details = await stat(commonDir, { bigint: true });
    if (!details.isDirectory() || fileIdentity(details) !== expected.identity
      || commonDir.toLocaleLowerCase('en-US') !== expected.commonDir.toLocaleLowerCase('en-US')) {
      throw new Error('R4_GIT_RESOURCE_CHANGED');
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'R4_GIT_RESOURCE_CHANGED') throw error;
    throw new Error('R4_GIT_RESOURCE_CHANGED');
  }
}
