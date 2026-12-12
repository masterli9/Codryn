import { clearTimeout, setTimeout } from 'node:timers';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertActiveGitCommitLease, assertActiveGitIndexLease, type GitProcessIdentity, type GitResource, type GitResourceLease } from './git-resource-coordinator.js';
import { protectedGitEnvironment } from './windows-git-mutation-executor.js';

export type GitLockName = 'HEAD.lock' | 'index.lock';

export interface GitRefEvidence {
  readonly commonDir: string;
  readonly name: string;
  readonly commit: string;
  readonly parentId: string;
  readonly directoryId: string;
  readonly headId: string;
  readonly commonId: string;
}

export interface GitIndexEvidence {
  readonly gitDir: string;
  readonly name: string;
  readonly directoryId: string;
  readonly fileId: string;
}

export interface GitLockOwnership {
  readonly resource: GitResource;
  readonly lease: GitResourceLease;
}

export interface GitLockEvidence {
  readonly gitDir: string;
  readonly name: GitLockName;
  readonly token: string;
  readonly directoryId: string;
  readonly fileId: string;
}

const worker = fileURLToPath(new URL('../process/r4-git-lock-worker.ps1', import.meta.url))
  .replace('.asar' + sep, '.asar.unpacked' + sep);
const directoryPattern = /^[a-z]:\\[^:\0\r\n]+$/iu;
const tokenPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const identityPattern = /^(?:[a-f0-9]{16}:){3}[a-f0-9]{16}$/u;
const unavailable = () => new Error('R4_GIT_LOCK_UNAVAILABLE');
const isName = (name: unknown): name is GitLockName => name === 'HEAD.lock' || name === 'index.lock';

function isEvidence(item: unknown): item is GitLockEvidence {
  if (!item || typeof item !== 'object') return false;
  const evidence = item as Partial<GitLockEvidence>;
  return typeof evidence.gitDir === 'string' && directoryPattern.test(evidence.gitDir) && isName(evidence.name)
    && typeof evidence.token === 'string' && tokenPattern.test(evidence.token)
    && typeof evidence.directoryId === 'string' && identityPattern.test(evidence.directoryId)
    && typeof evidence.fileId === 'string' && identityPattern.test(evidence.fileId);
}

function isRefEvidence(item: unknown): item is GitRefEvidence {
  if (!item || typeof item !== 'object') return false;
  const evidence = item as Partial<GitRefEvidence>;
  return typeof evidence.commonDir === 'string' && directoryPattern.test(evidence.commonDir)
    && typeof evidence.name === 'string' && /^codryn-ref-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(evidence.name)
    && typeof evidence.commit === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(evidence.commit)
    && [evidence.parentId, evidence.directoryId, evidence.headId, evidence.commonId].every(value => typeof value === 'string' && identityPattern.test(value));
}

async function runWorker(workerPath: string, request: unknown, lease?: GitResourceLease): Promise<unknown> {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw unavailable();
  const encoded = Buffer.from(JSON.stringify(request), 'utf8').toString('base64');
  if (encoded.length > 16_384) throw unavailable();
  const shell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', workerPath];
  if (lease) args.push('-Mutation');
  const child = spawn(shell, args, { env: protectedGitEnvironment(), windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  const closed = new Promise<number | null>(resolve => child.once('close', resolve));
  child.on('error', () => { /* Close also fires when spawning fails. */ });
  child.stdin.on('error', () => { /* Wait for the worker result or its timeout. */ });

  let output = '';
  let announce: ((line: string) => void) | undefined;
  const ready = new Promise<string>(resolve => { announce = resolve; });
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    output += chunk;
    if (output.length > 8_192) { child.kill(); return; }
    const offset = output.indexOf('\n');
    if (offset >= 0) announce?.(output.slice(0, offset));
  });

  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, 15_000);
  let stopDeadline: ReturnType<typeof setTimeout> | undefined;
  const boundedClose = Promise.race([
    closed,
    new Promise<undefined>(resolve => { stopDeadline = setTimeout(() => resolve(undefined), 17_000); })
  ]);
  let recordedIdentity: GitProcessIdentity | undefined;
  let preparationAttempted = false;
  const confirmStopped = async () => {
    if (!lease) return;
    if (await boundedClose === undefined) throw unavailable();
    if (recordedIdentity) await lease.recordStopped(recordedIdentity);
    // An attempted journal write might have committed even if it rejected.
    else if (!preparationAttempted) await lease.recordNotStarted();
  };
  try {
    if (lease) {
      const firstLine = await Promise.race([ready, boundedClose.then(() => undefined)]);
      if (!firstLine) throw unavailable();
      const reported = JSON.parse(firstLine) as Partial<GitProcessIdentity>;
      if (typeof reported.pid !== 'number' || reported.pid !== child.pid
        || typeof reported.creationFileTime !== 'string' || !/^\d{1,20}$/u.test(reported.creationFileTime)) throw unavailable();
      const identity = { pid: reported.pid, creationFileTime: reported.creationFileTime };
      preparationAttempted = true;
      await lease.recordPrepared(identity);
      recordedIdentity = identity;
    }
    if (timedOut) throw unavailable();
    child.stdin.end(encoded + '\n', 'ascii');
    const exit = await boundedClose;
    if (exit !== 0 || timedOut) throw unavailable();
    const responseLine = output.trimEnd().split(/\r?\n/u).at(-1);
    if (!responseLine) throw unavailable();
    return JSON.parse(Buffer.from(responseLine, 'base64').toString('utf8')) as unknown;
  } catch {
    child.stdin.destroy();
    throw unavailable();
  } finally {
    try {
      await confirmStopped();
    } finally {
      clearTimeout(timer);
      clearTimeout(stopDeadline);
      if (child.exitCode === null && child.signalCode === null) child.kill();
    }
  }
}

export class WindowsGitLocks {
  constructor(private readonly workerPath = worker) {}

  async prepare(gitDir: string, names: readonly GitLockName[]): Promise<GitLockEvidence[]> {
    if (!directoryPattern.test(gitDir) || names.length === 0 || names.length > 2
      || names.some(name => !isName(name)) || new Set(names).size !== names.length) throw unavailable();

    const locks = names.map(name => ({ name, token: randomUUID() }));
    const result = await runWorker(this.workerPath, { action: 'prepare', gitDir, locks });
    if (!Array.isArray(result) || result.length !== locks.length
      || result.some((item, index) => !isEvidence(item) || item.gitDir !== gitDir
        || item.name !== locks[index]?.name || item.token !== locks[index]?.token)) throw unavailable();
    return result as GitLockEvidence[];
  }

  async prepareRef(commonDir: string, commit: string, ownership: GitLockOwnership): Promise<GitRefEvidence> {
    assertActiveGitCommitLease(ownership.lease, ownership.resource, commonDir);
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(commit)) throw unavailable();
    const name = `codryn-ref-${randomUUID()}`;
    const result = await runWorker(this.workerPath, { action: 'prepare-ref', commonDir, name, commit }, ownership.lease);
    if (!isRefEvidence(result) || result.commonDir !== commonDir || result.name !== name || result.commit !== commit) throw unavailable();
    return result;
  }

  async cleanupRef(evidence: GitRefEvidence, ownership: GitLockOwnership): Promise<'removed' | 'absent' | 'manual'> {
    if (!isRefEvidence(evidence)) return 'manual';
    assertActiveGitCommitLease(ownership.lease, ownership.resource, evidence.commonDir);
    const result = await runWorker(this.workerPath, { action: 'cleanup-ref', evidence }, ownership.lease);
    return result === 'removed' || result === 'absent' ? result : 'manual';
  }

  async prepareIndex(gitDir: string, ownership: GitLockOwnership): Promise<GitIndexEvidence> {
    assertActiveGitIndexLease(ownership.lease, ownership.resource, gitDir);
    const name = `codryn-index-${randomUUID()}`;
    const result = await runWorker(this.workerPath, { action: 'prepare-index', gitDir, name }, ownership.lease);
    if (!result || typeof result !== 'object' || Reflect.get(result, 'gitDir') !== gitDir
      || Reflect.get(result, 'name') !== name || !identityPattern.test(String(Reflect.get(result, 'directoryId')))
      || !identityPattern.test(String(Reflect.get(result, 'fileId')))) throw unavailable();
    return result as GitIndexEvidence;
  }

  async populateIndex(evidence: GitIndexEvidence, hash: string, ownership: GitLockOwnership): Promise<void> {
    if (!directoryPattern.test(evidence.gitDir) || !/^codryn-index-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(evidence.name)
      || !identityPattern.test(evidence.directoryId) || !identityPattern.test(evidence.fileId) || !/^[a-f0-9]{64}$/u.test(hash)) throw unavailable();
    assertActiveGitIndexLease(ownership.lease, ownership.resource, evidence.gitDir);
    if (await runWorker(this.workerPath, { action: 'populate-index', evidence, hash }, ownership.lease) !== 'populated') throw unavailable();
  }

  async populateEmptyIndex(evidence: GitIndexEvidence, algorithm: 'sha1' | 'sha256', ownership: GitLockOwnership): Promise<void> {
    if (!directoryPattern.test(evidence.gitDir) || !/^codryn-index-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(evidence.name)
      || !identityPattern.test(evidence.directoryId) || !identityPattern.test(evidence.fileId)
      || (algorithm !== 'sha1' && algorithm !== 'sha256')) throw unavailable();
    assertActiveGitIndexLease(ownership.lease, ownership.resource, evidence.gitDir);
    if (await runWorker(this.workerPath, { action: 'populate-empty-index', evidence, algorithm }, ownership.lease) !== 'populated') throw unavailable();
  }

  async cleanupIndex(evidence: GitIndexEvidence, ownership: GitLockOwnership): Promise<'removed' | 'absent' | 'manual'> {
    if (!directoryPattern.test(evidence.gitDir) || !/^codryn-index-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(evidence.name)
      || !identityPattern.test(evidence.directoryId) || !identityPattern.test(evidence.fileId)) return 'manual';
    assertActiveGitIndexLease(ownership.lease, ownership.resource, evidence.gitDir);
    const result = await runWorker(this.workerPath, { action: 'cleanup-index', evidence }, ownership.lease);
    return result === 'removed' || result === 'absent' ? result : 'manual';
  }

  /** The caller must commit this evidence to the recovery journal before publication. */
  async publish(evidence: GitLockEvidence, ownership: GitLockOwnership): Promise<GitLockEvidence | 'occupied'> {
    if (!isEvidence(evidence)) throw unavailable();
    assertActiveGitIndexLease(ownership.lease, ownership.resource, evidence.gitDir);
    const result = await runWorker(this.workerPath, { action: 'publish', evidence }, ownership.lease);
    if (result === 'occupied') return result;
    if (!result || typeof result !== 'object' || Reflect.get(result, 'status') !== 'published') throw unavailable();
    const updated = { ...evidence, fileId: Reflect.get(result, 'fileId') };
    if (!isEvidence(updated) || updated.fileId.split(':').slice(0, 3).join(':') !== evidence.fileId.split(':').slice(0, 3).join(':')) throw unavailable();
    return updated;
  }

  /** The caller must hold the resource lease and establish that writers have stopped. */
  async cleanup(evidence: GitLockEvidence, ownership: GitLockOwnership): Promise<'removed' | 'absent' | 'manual'> {
    if (!isEvidence(evidence)) return 'manual';
    assertActiveGitIndexLease(ownership.lease, ownership.resource, evidence.gitDir);
    const result = await runWorker(this.workerPath, { action: 'cleanup', evidence }, ownership.lease);
    return result === 'removed' || result === 'absent' ? result : 'manual';
  }
}
