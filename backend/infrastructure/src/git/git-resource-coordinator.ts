import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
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

export type GitProcessObservation = 'running' | 'stopped' | 'reused' | 'unknown';

export interface GitResourceCoordinatorOptions {
  readonly profileId: string;
  readonly getCurrentProcessIdentity?: () => Promise<GitProcessIdentity>;
  readonly inspectProcess?: (identity: GitProcessIdentity) => Promise<GitProcessObservation>;
  readonly databasePathForResource?: (resource: GitResource) => string;
}

interface OwnerRow {
  readonly owner_token: string;
  readonly operation_id: string;
  readonly profile_id: string;
  readonly host_pid: number;
  readonly host_creation_file_time: string;
  readonly phase: 'reserved' | 'prepared' | 'stopped';
  readonly process_pid: number | null;
  readonly process_creation_file_time: string | null;
}

const schemaVersion = 1;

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
  const row = database.prepare('SELECT owner_token, operation_id, profile_id, host_pid, host_creation_file_time, phase, process_pid, process_creation_file_time FROM git_resource_owner WHERE singleton=1').get();
  if (row === undefined) return undefined;
  if (typeof row.owner_token !== 'string' || typeof row.operation_id !== 'string' || typeof row.profile_id !== 'string'
    || typeof row.host_pid !== 'number' || typeof row.host_creation_file_time !== 'string'
    || (row.phase !== 'reserved' && row.phase !== 'prepared' && row.phase !== 'stopped')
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
    process_pid: row.process_pid,
    process_creation_file_time: row.process_creation_file_time,
  };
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
      const currentVersion = database.prepare('PRAGMA user_version').get()?.user_version;
      if (currentVersion !== 0 && currentVersion !== schemaVersion) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
      database.exec(`CREATE TABLE IF NOT EXISTS git_resource_owner (
        singleton INTEGER PRIMARY KEY CHECK(singleton=1),
        owner_token TEXT NOT NULL,
        operation_id TEXT NOT NULL,
        profile_id TEXT NOT NULL,
        host_pid INTEGER NOT NULL CHECK(host_pid > 0),
        host_creation_file_time TEXT NOT NULL,
        phase TEXT NOT NULL CHECK(phase IN ('reserved','prepared','stopped')),
        process_pid INTEGER,
        process_creation_file_time TEXT,
        CHECK((process_pid IS NULL) = (process_creation_file_time IS NULL))
      ) STRICT;`);
      database.exec(`PRAGMA user_version=${schemaVersion};`);
    });
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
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
    ], { encoding: 'utf8', windowsHide: true, timeout: 3_000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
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
  ): Promise<T> {
    if (!operationId || operationId.length > 200) throw new Error('R4_GIT_OPERATION_INVALID');
    signal.throwIfAborted();
    const resource = await resolveGitResource(resourceInput.commonDir);
    if (!sameResource(resourceInput, resource)) throw new Error('R4_GIT_RESOURCE_CHANGED');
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
        database.prepare('INSERT INTO git_resource_owner (singleton,owner_token,operation_id,profile_id,host_pid,host_creation_file_time,phase,process_pid,process_creation_file_time) VALUES(1,?,?,?,?,?,?,NULL,NULL)')
          .run(token, operationId, this.profileId, hostIdentity.pid, hostIdentity.creationFileTime, 'reserved');
        return true;
      });
      if (!inserted) throw new Error('R3_PROJECT_BUSY');
      await requireCoordinationTarget(resource, filename, databaseIdentity);
      const lease: GitResourceLease = {
        operationId,
        recordNotStarted: async (identity) => {
          if (identity !== undefined) {
            if (!identityValid(identity)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
            const processStatus = await this.inspectSafely(identity);
            if (processStatus !== 'stopped' && processStatus !== 'reused') throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          }
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          beginImmediate(database, () => {
            const updated = database.prepare("UPDATE git_resource_owner SET phase='stopped' WHERE singleton=1 AND owner_token=? AND phase='reserved' AND process_pid IS NULL AND process_creation_file_time IS NULL")
              .run(token);
            if (updated.changes !== 1) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          });
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          recordStopped = true;
        },
        recordPrepared: async (identity) => {
          if (!identityValid(identity)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          await requireCoordinationTarget(resource, filename, databaseIdentity);
          beginImmediate(database, () => {
            const result = database.prepare("UPDATE git_resource_owner SET phase='prepared',process_pid=?,process_creation_file_time=? WHERE singleton=1 AND owner_token=? AND phase='reserved' AND process_pid IS NULL")
              .run(identity.pid, identity.creationFileTime, token);
            if (result.changes !== 1) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          });
          await requireCoordinationTarget(resource, filename, databaseIdentity);
        },
        recordStopped: async (identity) => {
          if (!identityValid(identity)) throw new Error('R4_GIT_COORDINATION_UNAVAILABLE');
          await requireCoordinationTarget(resource, filename, databaseIdentity);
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
      try {
        result = await run(lease);
      } catch (error) {
        if (recordStopped) await this.release(database, token, resource, filename, databaseIdentity);
        throw error;
      }
      if (!recordStopped) throw new Error('R4_GIT_RECOVERY_REQUIRED');
      await this.release(database, token, resource, filename, databaseIdentity);
      return result;
    } finally {
      activeDatabase?.close();
    }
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
