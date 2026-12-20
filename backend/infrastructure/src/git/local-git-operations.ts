import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdtemp, open, realpath, rename, rmdir, stat, unlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { gitBranchSchema, gitCommitMessageMaxBytes, gitHistoryCursorSchema, gitHistorySchema, gitMessageSchema, gitObjectIdSchema, gitPathSchema, gitSnapshotSchema } from '@codryn/shared';
import type { GitItem, GitSide, GitSnapshot } from '@codryn/shared';
import { ContextPathPolicy } from '../filesystem/context-path-policy.js';
import { readBoundedContextFile } from '../filesystem/read-bounded-context-file.js';
import { gitCommandArguments, gitExecutable, GitFailure, requirePassiveGitFilters, runLocalGit } from './local-git-command.js';
import { assertActiveGitCommitLease, assertActiveGitIndexLease, assertActiveGitResourceLease, GitResourceCoordinator, resolveGitResource, type GitResource, type GitResourceLease } from './git-resource-coordinator.js';
import { WindowsGitLocks, type GitIndexEvidence, type GitLockEvidence } from './windows-git-locks.js';
import { MAX_STDIN_BYTES, privateGitIndexName, protectedGitEnvironment, verifiedGitExecutable, verifyGitInstallation, WindowsGitMutationExecutor, type GitMutationResult, type VerifiedGitInstallation, type WindowsGitMutationSpec } from './windows-git-mutation-executor.js';

const normalized = (value: string) => value.replaceAll('\\', '/');
const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const boundedText = (raw: string, limit = 32768) => {
  const prefix = Buffer.from(raw).subarray(0, limit).toString('utf8');
  return { text: prefix, truncated: prefix !== raw };
};
const safePath = (path: string) => gitPathSchema.safeParse(path).success;
const diffFlags = ['--no-ext-diff', '--no-textconv', '--no-color', '--no-renames'];
const historyFlags = ['--no-follow', '--no-notes', '--no-patch', '--no-show-signature', '--encoding=UTF-8', '-z'];
const safeError = (code: string) => new Error(code);

interface StatusEntry { path: string; old?: string; xy: string }
interface Snapshot {
  view: GitSnapshot;
  root: string;
  executable: string;
  gitDir: string;
  commonDir: string;
  index: string;
  indexHash: string;
  headRef: string | null;
  entries: StatusEntry[];
  identity: string;
  policy: ContextPathPolicy;
}

export interface ProtectedGitCommandExecutor {
  run(spec: WindowsGitMutationSpec, lease: GitResourceLease, signal: AbortSignal, beforeStart?: () => Promise<void>): Promise<GitMutationResult>;
}

export interface ProtectedGitCommandInput {
  readonly executable: string;
  readonly cwd: string;
  readonly args: readonly string[];
  readonly signal: AbortSignal;
  readonly resource: GitResource;
  readonly lease: unknown;
  readonly executor: ProtectedGitCommandExecutor;
  readonly beforeStart?: () => Promise<void>;
  readonly index?: string;
  readonly stdin?: Uint8Array;
  readonly verifyInstallation?: (executable: string) => Promise<VerifiedGitInstallation | null>;
}

const privateIndexCommands = new Set(['add', 'restore', 'rm', 'write-tree', 'commit-tree']);

async function preparePrivateIndex(input: ProtectedGitCommandInput, executable: string, cwd: string, index: string) {
  const invalid = () => safeError('R4_GIT_MUTATION_INDEX_INVALID');
  if (typeof index !== 'string' || index.includes('\0') || !isAbsolute(index)
    || !privateGitIndexName.test(basename(index)) || !privateIndexCommands.has(input.args[0] ?? '')) throw invalid();

  const optionalFile = (file: string) => lstat(file, { bigint: true }).catch((error: unknown) => {
    if (error instanceof Error && Reflect.get(error, 'code') === 'ENOENT') return null;
    throw invalid();
  });

  async function inspectIndex() {
    const paths = await runLocalGit(executable, cwd,
      ['rev-parse', '--path-format=absolute', '--absolute-git-dir', '--git-common-dir', '--show-toplevel'],
      input.signal).catch(() => { throw invalid(); });
    const [gitDir, commonDir, root, ...extra] = paths.trimEnd().split(/\r?\n/u);
    if (!gitDir || !commonDir || !root || extra.length > 0
      || ![gitDir, commonDir, root].every(path => isAbsolute(path))
      || relative(cwd, root) !== '' || relative(input.resource.commonDir, commonDir) !== ''
      || relative(resolve(gitDir), dirname(index)) !== '') throw invalid();

    assertActiveGitIndexLease(input.lease, input.resource, resolve(gitDir));

    const details = await optionalFile(index);
    if (details && (!details.isFile() || details.isSymbolicLink() || details.nlink !== 1n
      || relative(index, await realpath(index).catch(() => { throw invalid(); })) !== '')) throw invalid();
    if (await optionalFile(index + '.lock')) throw invalid();
    return details ? [details.dev, details.ino, details.ctimeNs].join(':') : null;
  }

  const identity = await inspectIndex();
  return async () => {
    if (identity !== await inspectIndex()) throw invalid();
  };
}

async function prepareProtectedCommand(input: ProtectedGitCommandInput): Promise<{
  spec: WindowsGitMutationSpec; verifyIndex?: () => Promise<void>;
}> {
  if (!input.executor || typeof input.executor.run !== 'function' || input.signal.aborted
    || !isAbsolute(input.executable) || !isAbsolute(input.cwd)
    || !Array.isArray(input.args) || input.args.length < 1 || input.args.length > 128
    || input.args.some(argument => typeof argument !== 'string' || argument.includes('\0'))
    || Buffer.byteLength(JSON.stringify(input.args), 'utf8') > 16 * 1024
    || (input.stdin !== undefined && (!(input.stdin instanceof Uint8Array) || input.stdin.byteLength > MAX_STDIN_BYTES))) {
    throw safeError(input.signal.aborted ? 'R4_GIT_CANCELLED' : 'R4_GIT_MUTATION_REQUEST_INVALID');
  }
  const executable = await realpath(input.executable).catch(() => '');
  const cwd = await realpath(input.cwd).catch(() => '');
  if (!executable || executable.toLowerCase() !== input.executable.toLowerCase()
    || !cwd || cwd.toLowerCase() !== input.cwd.toLowerCase()) throw safeError('R4_GIT_MUTATION_PATH_INVALID');
  const proof = await (input.verifyInstallation ?? verifyGitInstallation)(executable).catch(() => null);
  if (!proof || proof.executable.toLowerCase() !== executable.toLowerCase()) throw safeError('R4_GIT_MUTATION_INSTALLATION_UNVERIFIED');
  assertActiveGitResourceLease(input.lease, input.resource);
  const verifyIndex = input.index === undefined ? undefined : await preparePrivateIndex(input, executable, cwd, input.index);
  return {
    spec: {
      executable,
      expectedVersion: proof.version,
      args: gitCommandArguments(['-c', 'checkout.workers=1', ...input.args]),
      cwd,
      environment: protectedGitEnvironment(),
      ...(input.index === undefined ? {} : { index: resolve(input.index) }),
      ...(input.stdin === undefined ? {} : { stdin: Buffer.from(input.stdin) }),
      timeoutMs: 30_000,
      maxOutputBytes: 512 * 1024
    },
    ...(verifyIndex ? { verifyIndex } : {})
  };
}

class ProtectedGitCommandFailure extends Error {
  constructor(code: string, readonly outcome: 'rejected' | 'indeterminate' | 'unconfirmed') { super(code); }
}

export async function runProtectedGitCommand(input: ProtectedGitCommandInput): Promise<GitMutationResult> {
  const { lease } = input;
  assertActiveGitResourceLease(lease, input.resource);
  const { spec, verifyIndex } = await prepareProtectedCommand(input).catch(async (error: unknown) => {
    await lease.recordNotStarted();
    throw new ProtectedGitCommandFailure(error instanceof Error ? error.message : 'R4_GIT_MUTATION_FAILED', 'rejected');
  });
  let preflightError: unknown;
  const beforeStart = (input.beforeStart || verifyIndex) && (async () => {
    try {
      await input.beforeStart?.();
      await verifyIndex?.();
    }
    catch (error) { preflightError = error; throw error; }
  });
  const result = await input.executor.run(spec, lease, input.signal, beforeStart).catch(() => {
    throw new ProtectedGitCommandFailure('R4_GIT_MUTATION_INDETERMINATE', 'unconfirmed');
  });
  if (result.notStarted && preflightError instanceof Error) {
    throw new ProtectedGitCommandFailure(preflightError.message, 'rejected');
  }
  if (result.status !== 'completed' || result.exitCode !== 0 || !result.terminationConfirmed) {
    const code = result.status === 'indeterminate' || !result.terminationConfirmed ? 'R4_GIT_MUTATION_INDETERMINATE'
      : result.status === 'timed_out' ? 'R4_GIT_MUTATION_TIMEOUT'
        : result.status === 'cancelled' ? 'R4_GIT_CANCELLED'
          : result.status === 'unsupported' ? 'R4_GIT_MUTATION_UNSUPPORTED' : 'R4_GIT_MUTATION_FAILED';
    const outcome = result.notStarted ? 'rejected'
      : result.status === 'indeterminate' || !result.terminationConfirmed ? 'unconfirmed' : 'indeterminate';
    throw new ProtectedGitCommandFailure(code, outcome);
  }
  return result;
}

function parseStatus(raw: string): StatusEntry[] {
  const tokens = raw.split('\0');
  const result: StatusEntry[] = [];
  for (let index = 0; index < tokens.length - 1; index++) {
    const entry = tokens[index];
    if (!entry || entry[2] !== ' ') throw safeError('R4_GIT_FAILED');
    const xy = entry.slice(0, 2), path = entry.slice(3);
    const old = /[RC]/u.test(xy) ? tokens[++index] : undefined;
    result.push({ path, xy, ...(old === undefined ? {} : { old }) });
  }
  return result;
}

const conflict = (xy: string) => xy.includes('U') || xy === 'AA' || xy === 'DD';
const isStaged = (entry: StatusEntry) => entry.xy !== '??' && entry.xy[0] !== ' ';

function projectPath(prefix: string, path: string): string | null {
  const value = prefix ? (path.startsWith(`${prefix}/`) ? path.slice(prefix.length + 1) : null) : path;
  return value !== null && safePath(value) ? value : null;
}

async function regularDigest(path: string, byteLimit: number): Promise<string | null> {
  try {
    const stats = await lstat(path);
    if (!stats.isFile() || stats.isSymbolicLink() || await realpath(path) !== path) return null;
    const bytes = await readBoundedContextFile(path, byteLimit, stats);
    return bytes !== null && await realpath(path) === path ? digest(bytes) : null;
  } catch (error) {
    if (error instanceof Error && Reflect.get(error, 'code') === 'ENOENT') return 'missing';
    return null;
  }
}

function baseView(mode: GitSnapshot['mode'], reason: string): GitSnapshot {
  return { mode, snapshotId: null, projectPrefix: '', head: null, branch: null, upstream: null, ahead: null, behind: null, branches: [],
    items: [], limited: mode !== 'non-git', reason, canCommit: false, canSwitch: false };
}

export class LocalGitOperations {
  constructor(private readonly projectRoot: string, private readonly override?: string) {}

  private async inspect(signal: AbortSignal): Promise<Snapshot> {
    const executable = await gitExecutable(this.override);
    const project = await realpath(this.projectRoot);
    if (project !== this.projectRoot) throw safeError('R3_PROJECT_UNAVAILABLE');
    const run = (cwd: string, args: readonly string[]) => runLocalGit(executable, cwd, args, signal);
    const root = await realpath((await run(project, ['rev-parse', '--show-toplevel'])).trim());
    const prefix = normalized(relative(root, project));
    if (prefix && !safePath(prefix)) throw safeError('R4_GIT_FAILED');
    const [directories, policy] = await Promise.all([
      run(root, ['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir', '--git-path', 'index']),
      ContextPathPolicy.fromProjectRoot(project)
    ]);
    const [gitDir, commonDir, index] = directories.trim().split(/\r?\n/u).map(value => resolve(root, value));
    if (!gitDir || !commonDir || !index || await realpath(gitDir) !== gitDir || await realpath(commonDir) !== commonDir || dirname(index) !== gitDir) throw safeError('R4_GIT_FAILED');
    const readIdentity = async () => {
      const initial = await regularDigest(index, 32 * 1024 * 1024);
      if (!initial) throw safeError('R4_GIT_FAILED');
      const [head, headRef] = await Promise.all([
        this.optional(executable, root, ['rev-parse', '--verify', 'HEAD'], signal),
        this.optional(executable, root, ['symbolic-ref', '-q', 'HEAD'], signal)
      ]);
      return [initial, head, headRef] as const;
    };
    const [indexHash, headRaw, headRef] = await readIdentity();
    const head = headRaw ? gitObjectIdSchema.parse(headRaw) : null;
    const branch = headRef?.startsWith('refs/heads/') ? headRef.slice('refs/heads/'.length) : null;
    const branchName = branch && gitBranchSchema.safeParse(branch).success;
    const [branchesRaw, upstream, stateMarkers] = await Promise.all([
      run(root, ['for-each-ref', '--count=101', '--format=%(objectname) %(refname:short)', 'refs/heads']),
      this.optional(executable, root, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}'], signal),
      Promise.all(['MERGE_HEAD','CHERRY_PICK_HEAD','REVERT_HEAD','rebase-merge','rebase-apply','sequencer','info/sparse-checkout'].map(name =>
        lstat(join(gitDir, name)).then(() => true, () => false)))
    ]);
    await requirePassiveGitFilters(executable, root, signal);
    const raw = await run(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignore-submodules=all', '--renames']);
    const entries = parseStatus(raw);
    const hashes: [string, string | null][] = [], items: GitItem[] = [];
    const nativeMutation = !stateMarkers.some(Boolean);
    let limited = entries.length > 250;
    let outsideStaged = false, budget = 16 * 1024 * 1024;
    for (const entry of entries.slice(0, 250)) {
      const path = projectPath(prefix, entry.path), old = entry.old === undefined ? undefined : projectPath(prefix, entry.old);
      if ((!path || old === null) && isStaged(entry)) outsideStaged = true;
      if (!path || old === null) continue;
      const allowed = policy.decide(path, 'context', { kind: 'file' }).allowed && (!old || policy.decide(old, 'context', { kind: 'file' }).allowed);
      if (!allowed) { if (isStaged(entry)) outsideStaged = true; continue; }
      if (entry.xy === '??' || entry.xy[1] !== ' ') {
        const full = join(root, entry.path);
        const size = await lstat(full).then(item => item.size, () => 0);
        const hash = size > budget ? null : await regularDigest(full, Math.min(1024 * 1024, budget));
        if (!hash) limited = true;
        if (hash && hash !== 'missing') budget -= size;
        hashes.push([entry.path, hash]);
      }
      const stagedRename = !!old && !!head && /^R[ MD]$/u.test(entry.xy);
      const add = (side: GitSide, status: string) => {
        const paired = status === 'R' || status === 'C';
        const actionable = nativeMutation && !!branchName && side !== 'conflict' &&
          (entry.old === undefined ? !paired : stagedRename &&
            ((side === 'staged' && status === 'R') || (side === 'unstaged' && (status === 'M' || status === 'D'))));
        items.push({ side, path, status, actionable, ...(paired && old ? { originalPath: old } : {}) });
      };
      if (conflict(entry.xy)) add('conflict', 'U');
      else if (entry.xy === '??') add('untracked', '?');
      else {
        if (entry.xy[0] && entry.xy[0] !== ' ') add('staged', entry.xy[0]);
        if (entry.xy[1] && entry.xy[1] !== ' ') add('unstaged', entry.xy[1]);
      }
    }
    limited ||= items.length > 250;
    const branches = branchesRaw.trim().split(/\r?\n/u).map(line => line.slice(line.indexOf(' ') + 1)).filter(name => gitBranchSchema.safeParse(name).success).slice(0, 100);
    let ahead: number | null = null, behind: number | null = null;
    if (upstream && head) {
      const counts = await this.optional(executable, root, ['rev-list', '--left-right', '--count', 'HEAD...@{upstream}'], signal);
      const match = counts?.match(/^(\d+)\s+(\d+)$/u);
      if (match) { ahead = Number(match[1]); behind = Number(match[2]); }
    }
    const [endIndex, endHead, endRef] = await readIdentity(), policyRevision = policy.revision;
    if (indexHash !== endIndex || headRaw !== endHead || headRef !== endRef || await policy.refresh() !== policyRevision) throw safeError('R3_STALE_VIEW');
    const identity = digest(JSON.stringify([root, prefix, gitDir, commonDir, index, indexHash, head, headRef, raw, hashes, policyRevision, branchesRaw, upstream, ahead, behind, stateMarkers]));
    const hasConflict = entries.some(entry => conflict(entry.xy));
    const reason = limited ? 'Stav překročil bezpečný limit.' : !nativeMutation ? 'Git spravuje rozepsanou operaci nebo externí filtry.' :
      !branchName ? 'HEAD není na podporované lokální větvi.' : hasConflict ? 'Vyřešte konflikty v Gitu.' : outsideStaged ? 'Index obsahuje cesty mimo bezpečný rozsah projektu.' : null;
    const view = gitSnapshotSchema.parse({ mode: 'git', snapshotId: identity, projectPrefix: prefix, head, branch, upstream, ahead, behind, branches,
      items: items.slice(0, 250), limited, reason, canCommit: !limited && nativeMutation && !!branchName && !hasConflict && !outsideStaged && entries.some(isStaged),
      canSwitch: !limited && nativeMutation && !!branchName && !!head && !prefix && entries.length === 0 });
    return { view, root, executable, gitDir, commonDir, index, indexHash, headRef, entries, identity, policy };
  }

  async read(signal: AbortSignal): Promise<GitSnapshot> {
    try { return (await this.inspect(signal)).view; }
    catch (error) {
      signal.throwIfAborted();
      if (error instanceof GitFailure && error.reason === 'non-git') return baseView('non-git', 'Projekt je mimo Git worktree.');
      if (error instanceof GitFailure && error.reason === 'unavailable') return baseView('unavailable', 'Program Git není dostupný. Git operace nelze provést.');
      if (error instanceof Error && error.message === 'R3_STALE_VIEW') return baseView('unavailable', 'Git stav se mění. Načtěte jej znovu.');
      if (error instanceof Error && error.message === 'R4_GIT_UNSAFE') return baseView('unavailable', 'Git má nakonfigurované externí filtry.');
      return baseView('unavailable', 'Git stav nelze bezpečně načíst.');
    }
  }

  async key(signal: AbortSignal): Promise<string> {
    return (await this.inspect(signal)).commonDir.toLowerCase();
  }

  private async require(snapshotId: string, signal: AbortSignal): Promise<Snapshot> {
    const state = await this.inspect(signal);
    if (state.identity !== snapshotId || state.view.limited) throw safeError('R3_STALE_VIEW');
    return state;
  }

  private optional(executable: string, root: string, args: readonly string[], signal: AbortSignal): Promise<string | null> {
    return runLocalGit(executable, root, args, signal).then(value => value.trim() || null, error => {
      if (error instanceof GitFailure && (error.exitCode === 1 || error.exitCode === 128)) return null;
      throw error;
    });
  }

  private async command(state: Snapshot, args: readonly string[], signal: AbortSignal, options?: { index?: string; input?: string }) {
    await requirePassiveGitFilters(state.executable, state.root, signal);
    return runLocalGit(state.executable, state.root, args, signal, options);
  }

  async diff(snapshotId: string, path: string, side: GitSide, signal: AbortSignal) {
    const state = await this.require(snapshotId, signal), item = state.view.items.find(item => item.path === path && item.side === side);
    if (!item) throw safeError('R4_GIT_UNSAFE');
    const rootPath = state.view.projectPrefix ? `${state.view.projectPrefix}/${path}` : path;
    const paths = item.originalPath ? [rootPath, state.view.projectPrefix ? `${state.view.projectPrefix}/${item.originalPath}` : item.originalPath] : [rootPath];
    let raw: string;
    if (side === 'untracked') {
      const filename = join(state.root, rootPath), stats = await lstat(filename);
      if (stats.isSymbolicLink() || await realpath(filename) !== filename) throw safeError('R4_GIT_UNSAFE');
      const bytes = await readBoundedContextFile(filename, 32768, stats);
      raw = bytes && !bytes.includes(0) ? bytes.toString('utf8').split('\n').map(line => `+${line}`).join('\n') : 'Obsah nelze bezpečně zobrazit.';
    } else raw = await this.command(state, ['diff', ...diffFlags, ...(side === 'staged' ? ['--cached'] : []), '--', ...paths], signal);
    await this.require(snapshotId, signal);
    return { snapshotId, ...boundedText(raw) };
  }

  private async historyHashes(state: Snapshot, cursor: number, count: number, signal: AbortSignal) {
    gitHistoryCursorSchema.parse(cursor);
    if (!state.view.head) return [];
    const raw = await this.command(state, ['log', '--show-pulls', ...historyFlags, '--format=%H', `--skip=${cursor}`, `-n${count}`,
      state.view.head, '--', ...(state.view.projectPrefix ? [state.view.projectPrefix] : [])], signal);
    return raw.split('\0').filter(Boolean).map(hash => gitObjectIdSchema.parse(hash));
  }

  async history(snapshotId: string, cursor: number, signal: AbortSignal, redact = (text: string) => text) {
    const state = await this.require(snapshotId, signal);
    const hashes = await this.historyHashes(state, cursor, 21, signal);
    // Path-limited traversal can rewrite parents. Read the selected commits directly.
    const page = hashes.slice(0, 20);
    const raw = page.length ? await this.command(state, ['log', '--no-walk=unsorted', ...historyFlags,
      '--format=%H%x00%an%x00%aI%x00%P%x00%D%x00%s', ...page, '--'], signal) : '';
    const fields = raw.split('\0'), commits = [];
    if (fields.length !== page.length * 6 + 1 || fields.at(-1) !== '' ||
      page.some((hash, index) => fields[index * 6] !== hash)) throw safeError('R4_GIT_FAILED');
    for (let index = 0; index + 5 < fields.length; index += 6) commits.push({
      hash: fields[index], author: redact(fields[index + 1] ?? '').slice(0, 256), at: fields[index + 2],
      parents: fields[index + 3]?.split(' ').filter(Boolean).slice(0, 32),
      refs: redact(fields[index + 4] ?? '').slice(0, 1024), title: redact(fields[index + 5] ?? '').slice(0, 1024)
    });
    await this.require(snapshotId, signal);
    return gitHistorySchema.parse({ snapshotId, commits, next: hashes.length > 20 && cursor < 4980 ? cursor + 20 : null });
  }

  async commitFiles(snapshotId: string, hash: string, signal: AbortSignal, options: { cursor: number; redact: (text: string) => string }) {
    const state = await this.require(snapshotId, signal);
    gitObjectIdSchema.parse(hash);
    const hashes = await this.historyHashes(state, options.cursor, 20, signal);
    if (!hashes.includes(hash)) throw safeError('R3_NOT_FOUND');

    const pathspec = state.view.projectPrefix ? [state.view.projectPrefix] : [];
    const raw = await this.command(state, ['show', '--no-show-signature', '--format=', '--root', '--diff-merges=first-parent',
      '--name-only', '-r', '-z', ...diffFlags, hash, '--', ...pathspec], signal);
    const paths = raw.split('\0').filter(Boolean).map(path => projectPath(state.view.projectPrefix, path))
      .filter((path): path is string => !!path && state.policy.decide(path, 'context', { kind: 'file' }).allowed);
    const message = await this.command(state, ['show', '--no-show-signature', '--no-patch', '--encoding=UTF-8', '--format=format:%B', hash, '--'], signal);
    const safeMessage = options.redact(message);
    const bytes = Buffer.from(safeMessage);
    const messageTruncated = bytes.length > gitCommitMessageMaxBytes;
    const boundedMessage = messageTruncated ? new TextDecoder('utf-8', { ignoreBOM: true })
      .decode(bytes.subarray(0, gitCommitMessageMaxBytes), { stream: true }) : safeMessage;
    await this.require(snapshotId, signal);
    return { snapshotId, paths: paths.slice(0, 250), truncated: paths.length > 250, message: boundedMessage, messageTruncated };
  }

  private async indexedConventions(
    state: Snapshot, readIndex: (args: readonly string[]) => Promise<string>, signal: AbortSignal
  ): Promise<string> {
    const path = 'AGENTS.md';
    if (!state.policy.decide(path, 'context', { kind: 'file' }).allowed) return '';
    const gitPath = state.view.projectPrefix ? `${state.view.projectPrefix}/${path}` : path;
    const entry = await readIndex(['ls-files', '--stage', '-z', '--', gitPath]);
    const record = /^100(?:644|755) ([0-9a-f]{40}|[0-9a-f]{64}) 0\t([^\0]+)\0$/u.exec(entry);
    if (!record?.[1] || record[2] !== gitPath) return '';
    const objectId = record[1];
    const size = Number((await this.command(state, ['cat-file', '-s', objectId], signal)).trim());
    if (!Number.isSafeInteger(size) || size <= 0 || size > 4096) return '';
    const text = await this.command(state, ['cat-file', 'blob', objectId], signal);
    return text.includes('\0') || text.includes('\uFFFD') ? '' : text.trim();
  }

  async stagedSuggestionContext(snapshotId: string, signal: AbortSignal): Promise<{ diff: string; conventions: string }> {
    const state = await this.require(snapshotId, signal);
    if (!state.view.canCommit) throw safeError('R4_GIT_UNSAFE');
    // Git recognizes the empty tree by its hash. Without -w, hash-object does not store it.
    const base = state.view.head ?? gitObjectIdSchema.parse(
      (await this.command(state, ['hash-object', '-t', 'tree', '--stdin'], signal)).trim()
    );
    const info = await lstat(state.index);
    if (!info.isFile() || await realpath(state.index) !== state.index) throw safeError('R3_STALE_VIEW');
    const bytes = await readBoundedContextFile(state.index, 32 * 1024 * 1024, info);
    if (!bytes || digest(bytes) !== state.indexHash) throw safeError('R3_STALE_VIEW');
    // Keep this outside the repository so a process crash can only leave an OS temp file.
    const directory = await mkdtemp(join(tmpdir(), 'codryn-suggestion-'));
    const index = join(directory, 'index');
    let result: { diff: string; conventions: string };
    try {
      await writeFile(index, bytes, { flag: 'wx', mode: 0o600 });
      const verifyIndex = async () => {
        if (await regularDigest(index, 32 * 1024 * 1024) !== state.indexHash) throw safeError('R3_STALE_VIEW');
      };
      const readIndex = async (args: readonly string[]) => {
        await verifyIndex();
        try { return await this.command(state, args, signal, { index }); }
        finally { await verifyIndex(); }
      };
      const flags = [...diffFlags, '--submodule=short'];
      const changed = (await readIndex(['diff', '--cached', '--name-only', '-z', ...flags, base, '--'])).split('\0').filter(Boolean);
      if (!changed.length || changed.some(rootPath => {
        const path = projectPath(state.view.projectPrefix, rootPath);
        return path === null || !state.policy.decide(path, 'context', { kind: 'file' }).allowed;
      })) throw safeError('R4_GIT_UNSAFE');
      const diff = await readIndex(['diff', '--cached', ...flags, base, '--', ...changed]);
      if (!diff.trim() || Buffer.byteLength(diff) > 24000) throw safeError('R4_GIT_UNSAFE');
      const conventions = await this.indexedConventions(state, readIndex, signal);
      result = { diff, conventions };
    } finally {
      await unlink(index).catch(() => undefined);
      await rmdir(directory);
    }
    await this.require(snapshotId, signal);
    return result;
  }

  private async withIndex<T>(snapshotId: string, signal: AbortSignal, resource: GitResource, lease: GitResourceLease,
    action: (state: Snapshot, temporary: string, publish: () => Promise<void>) => Promise<T>, trackTemporary = false) {
    const state = await this.require(snapshotId, signal);
    assertActiveGitIndexLease(lease, resource, state.gitDir);
    const locks = new WindowsGitLocks(), ownership = { resource, lease };
    for (const prior of await lease.pendingIndexes()) {
      const result = await locks.cleanupIndex(prior, ownership);
      if (result === 'manual') throw safeError('R3_RECOVERY_REQUIRED');
      await lease.forgetIndex(prior.name);
    }
    for (const prior of await lease.pendingLocks()) {
      const result = await locks.cleanup(prior, ownership);
      if (result === 'manual') throw safeError('R3_RECOVERY_REQUIRED');
      await lease.forgetLock(prior.token);
    }
    let temporary = join(state.gitDir, `codryn-index-${randomUUID()}`);
    let indexEvidence: GitIndexEvidence | undefined;
    const remembered: GitLockEvidence[] = [];
    let preserve = false;
    const cleanupIndex = async () => {
      if (!indexEvidence) return;
      const result = await locks.cleanupIndex(indexEvidence, ownership);
      if (result === 'manual') throw safeError('R3_RECOVERY_REQUIRED');
      await lease.forgetIndex(indexEvidence.name);
    };
    const cleanupLocks = async () => {
      for (const item of remembered) {
        const result = await locks.cleanup(item, ownership);
        if (result === 'manual') throw safeError('R3_RECOVERY_REQUIRED');
        await lease.forgetLock(item.token);
      }
    };
    try {
      const evidence = await locks.prepare(state.gitDir, ['index.lock', 'HEAD.lock']);
      for (const item of evidence) { await lease.rememberLock(item); remembered.push(item); }
      for (const item of remembered) {
        // If the helper cannot prove it stopped, keep every published name and its evidence.
        preserve = true;
        const result = await locks.publish(item, ownership);
        if (result === 'occupied') { preserve = false; throw safeError('R3_STALE_VIEW'); }
        await lease.updateLock(result);
        remembered[remembered.indexOf(item)] = result;
        preserve = false;
      }
      const latest = await this.require(snapshotId, signal);
      if (latest.index !== state.index || latest.gitDir !== state.gitDir) throw safeError('R3_STALE_VIEW');
      if (state.indexHash !== 'missing') {
        const info = await lstat(state.index);
        if (!info.isFile() || info.isSymbolicLink() || await realpath(state.index) !== state.index) throw safeError('R3_STALE_VIEW');
        const bytes = await readBoundedContextFile(state.index, 32 * 1024 * 1024, info);
        if (!bytes || digest(bytes) !== state.indexHash) throw safeError('R3_STALE_VIEW');
        if (trackTemporary) {
          // Record the worker and file before writing or passing the name to Git.
          preserve = true;
          indexEvidence = await locks.prepareIndex(state.gitDir, ownership);
          temporary = join(state.gitDir, indexEvidence.name);
          await lease.rememberIndex(indexEvidence);
          await locks.populateIndex(indexEvidence, state.indexHash, ownership);
          preserve = false;
        } else {
          const file = await open(temporary, 'wx');
          try { await file.writeFile(bytes); } finally { await file.close(); }
          await utimes(temporary, info.atime, info.mtime);
        }
      }
      if (state.indexHash === 'missing' && trackTemporary) {
        const emptyTree = gitObjectIdSchema.parse((await this.command(latest, ['hash-object', '-t', 'tree', '--stdin'], signal)).trim());
        const algorithm = emptyTree.length === 40 ? 'sha1' : emptyTree.length === 64 ? 'sha256' : undefined;
        if (!algorithm) throw safeError('R4_GIT_UNSAFE');
        preserve = true;
        indexEvidence = await locks.prepareIndex(state.gitDir, ownership);
        temporary = join(state.gitDir, indexEvidence.name);
        await lease.rememberIndex(indexEvidence);
        await locks.populateEmptyIndex(indexEvidence, algorithm, ownership);
        preserve = false;
      }
      return await action(latest, temporary, async () => {
        await this.require(snapshotId, signal);
        const info = await lstat(temporary);
        if (!info.isFile() || info.isSymbolicLink() || await realpath(temporary) !== temporary) throw safeError('R4_GIT_UNSAFE');
        const bytes = await readBoundedContextFile(temporary, 32 * 1024 * 1024, info);
        if (!bytes) throw safeError('R4_GIT_UNSAFE');
        const file = await open(temporary, 'r+');
        try { await file.sync(); } finally { await file.close(); }
        await rename(temporary, state.index);
      });
    } catch (error) {
      if (error instanceof ProtectedGitCommandFailure && error.outcome === 'unconfirmed') preserve = true;
      if (error instanceof Error && Reflect.get(error, 'code') === 'EEXIST') throw safeError('R3_STALE_VIEW');
      throw error;
    } finally {
      if (!preserve) {
        await cleanupIndex();
        // Git may replace an unjournaled temporary index; leave it for inspection.
        await cleanupLocks();
      }
    }
  }

  async stage(snapshotId: string, path: string, operation: 'stage' | 'unstage', signal: AbortSignal, audit?: {
    coordinator: GitResourceCoordinator; requestId: string;
    start(): Promise<void>; finish(status: 'applied' | 'rejected' | 'indeterminate'): Promise<void>;
  }) {
    const executable = await verifiedGitExecutable(await gitExecutable(this.override));
    const local = new LocalGitOperations(this.projectRoot, executable);
    const original = await local.require(snapshotId, signal);
    const allowedSides: GitSide[] = operation === 'stage' ? ['unstaged', 'untracked'] : ['staged'];
    // A read-only item must be rejected before creating any writable locks or
    // temporary index. Recheck again under the protected index before a write.
    if (!original.view.items.some(item => item.path === path && item.actionable && allowedSides.includes(item.side))) {
      throw safeError('R4_GIT_UNSAFE');
    }
    const resource = await resolveGitResource(original.commonDir);
    const details = await stat(original.gitDir, { bigint: true });
    const worktreeId = { gitDir: original.gitDir, identity: details.dev.toString(16) + ':' + details.ino.toString(16) };
    const coordinator = audit?.coordinator ?? new GitResourceCoordinator({ profileId: 'standalone-local-git' });
    return coordinator.withExclusive(resource, audit?.requestId ?? randomUUID(), signal, async lease => {
      await lease.recordNotStarted();
      await audit?.start();
      try {
        await local.withIndex(snapshotId, signal, resource, lease, async (state, index, publish) => {
      const item = state.view.items.find(item => item.path === path && item.actionable && allowedSides.includes(item.side));
      if (!item) throw safeError('R4_GIT_UNSAFE');
      const rootPath = (value: string) => state.view.projectPrefix ? `${state.view.projectPrefix}/${value}` : value;
      const paths = [rootPath(path)];
      const head = state.view.head;
      if (item.originalPath) {
        if (operation !== 'unstage' || item.status !== 'R' || !head) throw safeError('R4_GIT_UNSAFE');
        paths.push(rootPath(item.originalPath));
        await this.requireExactRenamePaths(state, index, head, paths, signal);
      }
      for (const full of paths) {
        const filename = join(state.root, full);
        const details = await lstat(filename).catch((error: unknown) => {
          if (error instanceof Error && Reflect.get(error, 'code') === 'ENOENT') return null;
          throw safeError('R4_GIT_UNSAFE');
        });
        if (details && (!details.isFile() || details.isSymbolicLink() || await realpath(filename) !== filename)) throw safeError('R4_GIT_UNSAFE');
      }
      const args = operation === 'stage' ? ['add', '-A', '--', ...paths] : head ? ['restore', '--staged', `--source=${head}`, '--', ...paths] : ['rm', '--cached', '--', ...paths];
      await runProtectedGitCommand({ executable, cwd: state.root, args, index, signal, resource, lease,
        executor: new WindowsGitMutationExecutor({ verifyExecutable: verifyGitInstallation }),
        beforeStart: async () => {
          const latest = await local.require(snapshotId, signal);
          const latestResource = await resolveGitResource(latest.commonDir);
          const latestDetails = await stat(latest.gitDir, { bigint: true });
          if (latestResource.identity !== resource.identity || latestResource.commonDir !== resource.commonDir
            || latest.gitDir !== worktreeId.gitDir || latestDetails.dev.toString(16) + ':' + latestDetails.ino.toString(16) !== worktreeId.identity
            || latest.root !== original.root) throw safeError('R3_STALE_VIEW');
          await requirePassiveGitFilters(executable, latest.root, signal);
        }
      });
      await publish();
        }, true);
      } catch (error) {
        if (!(error instanceof ProtectedGitCommandFailure) || error.outcome !== 'unconfirmed') await audit?.finish('indeterminate');
        throw error;
      }
      await audit?.finish('applied');
      return local.read(signal);
    }, { kind: 'index-only', worktreeId });
  }

  private async requireExactRenamePaths(state: Snapshot, index: string, head: string, paths: readonly string[], signal: AbortSignal) {
    // Literal pathspecs still match a directory's descendants. Probe each
    // ancestor too, since restoring a file can collide with an indexed parent.
    const pathspecs = new Set(paths);
    for (const path of paths) {
      for (let slash = path.lastIndexOf('/'); slash > 0; slash = path.lastIndexOf('/', slash - 1)) {
        pathspecs.add(path.slice(0, slash));
      }
    }
    const [indexed, tracked] = await Promise.all([
      this.command(state, ['ls-files', '-z', '--', ...pathspecs], signal, { index }),
      this.command(state, ['ls-tree', '-r', '--name-only', '-z', '--full-tree', head, '--', ...pathspecs], signal)
    ]);
    for (const entry of (indexed + tracked).split('\0').filter(Boolean)) {
      if (paths.some(path => entry.startsWith(`${path}/`) || path.startsWith(`${entry}/`))) throw safeError('R4_GIT_UNSAFE');
    }
  }

  async commit(snapshotId: string, message: string, signal: AbortSignal, audit?: {
    coordinator: GitResourceCoordinator; requestId: string;
    start(): Promise<void>; finish(status: 'applied' | 'rejected' | 'indeterminate'): Promise<void>;
  }) {
    const executable = await verifiedGitExecutable(await gitExecutable(this.override));
    const local = new LocalGitOperations(this.projectRoot, executable);
    const original = await local.require(snapshotId, signal);
    const resource = await resolveGitResource(original.commonDir);
    const details = await stat(original.gitDir, { bigint: true });
    const worktreeId = { gitDir: original.gitDir, identity: details.dev.toString(16) + ':' + details.ino.toString(16) };
    const coordinator = audit?.coordinator ?? new GitResourceCoordinator({ profileId: 'standalone-local-git' });
    return coordinator.withExclusive(resource, audit?.requestId ?? randomUUID(), signal, async lease => {
      await lease.recordNotStarted();
      await audit?.start();
      const beforeStart = async () => {
        const latest = await local.require(snapshotId, signal);
        const latestResource = await resolveGitResource(latest.commonDir);
        const latestDetails = await stat(latest.gitDir, { bigint: true });
        if (latestResource.identity !== resource.identity || latestResource.commonDir !== resource.commonDir
          || latest.gitDir !== worktreeId.gitDir || latestDetails.dev.toString(16) + ':' + latestDetails.ino.toString(16) !== worktreeId.identity
          || latest.root !== original.root) throw safeError('R3_STALE_VIEW');
        await requirePassiveGitFilters(executable, latest.root, signal);
      };
      const protectedCommand = (args: string[], extra: { index?: string; stdin?: Uint8Array } = {}) =>
        runProtectedGitCommand({ executable, cwd: original.root, args, ...extra, signal, resource, lease, beforeStart,
          executor: new WindowsGitMutationExecutor({ verifyExecutable: verifyGitInstallation }) });
      try {
        assertActiveGitCommitLease(lease, resource, resource.commonDir);
        const refLocks = new WindowsGitLocks(), ownership = { resource, lease };
        for (const prior of await lease.pendingRefs()) {
          const result = await refLocks.cleanupRef(prior, ownership);
          if (result === 'manual') throw safeError('R3_RECOVERY_REQUIRED');
          await lease.forgetRef(prior.name);
        }
        await local.withIndex(snapshotId, signal, resource, lease, async (state, index) => {
          if (!state.view.canCommit || !state.headRef || !gitBranchSchema.safeParse(state.view.branch).success) throw safeError('R4_GIT_UNSAFE');
          const old = state.view.head;
          const tree = gitObjectIdSchema.parse((await protectedCommand(['write-tree'], { index })).stdout.toString('utf8').trim());
          const commit = gitObjectIdSchema.parse((await protectedCommand(['commit-tree', tree, ...(old ? ['-p', old] : []), '-F', '-'],
            { stdin: Buffer.from(gitMessageSchema.parse(message) + '\n', 'utf8'), index })).stdout.toString('utf8').trim());
          await local.require(snapshotId, signal);
          const refEvidence = await refLocks.prepareRef(state.commonDir, commit, ownership);
          await lease.rememberRef(refEvidence);
          const metadata = join(state.commonDir, refEvidence.name);
          let preserveRef = true;
          const cleanupRef = async () => {
            const result = await refLocks.cleanupRef(refEvidence, ownership);
            if (result === 'manual') throw safeError('R3_RECOVERY_REQUIRED');
            await lease.forgetRef(refEvidence.name);
          };
          try {
            await protectedCommand([`--git-dir=${metadata}`, 'update-ref', '--no-deref', '-m', 'commit: Codryn',
              state.headRef, commit, old ?? '0'.repeat(commit.length)]);
            preserveRef = false;
          } catch (error) {
            if (error instanceof ProtectedGitCommandFailure && error.outcome !== 'unconfirmed') preserveRef = false;
            throw error;
          } finally {
            if (!preserveRef) await cleanupRef();
          }

        });
      } catch (error) {
        if (!(error instanceof ProtectedGitCommandFailure) || error.outcome !== 'unconfirmed') await audit?.finish('indeterminate');
        throw error;
      }
      await audit?.finish('applied');
      return local.read(signal);
    }, { kind: 'commit', worktreeId });
  }

  async createBranch(snapshotId: string, branch: string, signal: AbortSignal, operation: {
    coordinator: GitResourceCoordinator;
    requestId: string;
    start(): Promise<void>;
    finish(status: 'applied' | 'rejected' | 'indeterminate'): Promise<void>;
  }) {
    const target = gitBranchSchema.parse(branch);
    if (/^HEAD$/iu.test(target)) throw safeError('R4_GIT_UNSAFE');
    const executable = await verifiedGitExecutable(await gitExecutable(this.override));
    const local = new LocalGitOperations(this.projectRoot, executable);
    const original = await local.require(snapshotId, signal);
    const resource = await resolveGitResource(original.commonDir);
    const details = await stat(original.gitDir, { bigint: true });
    const worktreeId = { gitDir: original.gitDir, identity: details.dev.toString(16) + ':' + details.ino.toString(16) };
    const beforeStart = async () => {
      const current = await local.require(snapshotId, signal);
      const currentResource = await resolveGitResource(current.commonDir);
      const currentDetails = await stat(current.gitDir, { bigint: true });
      if (currentResource.identity !== resource.identity || currentResource.commonDir !== resource.commonDir
        || current.gitDir !== worktreeId.gitDir || currentDetails.dev.toString(16) + ':' + currentDetails.ino.toString(16) !== worktreeId.identity
        || current.root !== original.root) throw safeError('R3_STALE_VIEW');
      if (current.view.reason || current.view.projectPrefix || !current.view.head || current.view.branches.includes(target)) {
        throw safeError('R4_GIT_UNSAFE');
      }
      return current.view.head;
    };
    return operation.coordinator.withExclusive(resource, operation.requestId, signal, async lease => {
      let head: string;
      try {
        head = await beforeStart();
        await operation.start();
      } catch (error) {
        await lease.recordNotStarted();
        throw error;
      }
      try {
        await runProtectedGitCommand({
          executable, cwd: original.root, signal, resource, lease,
          args: ['update-ref', '--no-deref', 'refs/heads/' + target, head, '0'.repeat(head.length)],
          executor: new WindowsGitMutationExecutor({ verifyExecutable: verifyGitInstallation }),
          beforeStart: async () => { await beforeStart(); }
        });
      } catch (error) {
        if (error instanceof ProtectedGitCommandFailure && error.outcome !== 'unconfirmed') {
          await operation.finish(error.outcome);
        }
        throw error;
      }
      await operation.finish('applied');
      return local.read(signal);
    }, { kind: 'ref-only', worktreeId });
  }

  async switchBranch(snapshotId: string, target: string, signal: AbortSignal, operation?: {
    coordinator: GitResourceCoordinator;
    requestId: string;
    start(): Promise<void>;
    finish(status: 'applied' | 'rejected' | 'indeterminate'): Promise<void>;
  }) {
    const executable = await verifiedGitExecutable(await gitExecutable(this.override));
    const local = new LocalGitOperations(this.projectRoot, executable);
    const original = await local.require(snapshotId, signal);
    const resource = await resolveGitResource(original.commonDir);
    const identifyWorktree = async (state: Snapshot) => {
      const details = await stat(state.gitDir, { bigint: true });
      return { gitDir: state.gitDir, identity: details.dev.toString(16) + ':' + details.ino.toString(16) };
    };
    const worktreeId = await identifyWorktree(original);
    const coordinator = operation?.coordinator ?? new GitResourceCoordinator({ profileId: 'standalone-local-git' });
    return coordinator.withExclusive(resource, operation?.requestId ?? randomUUID(), signal, async lease => {
      try {
        gitBranchSchema.parse(target);
        const state = await local.require(snapshotId, signal);
        if (!state.view.canSwitch || !state.view.branches.includes(target) || target === state.view.branch) throw safeError('R4_GIT_UNSAFE');
        const targetTree = await local.command(state, ['ls-tree', '-r', '-z', 'refs/heads/' + target], signal);
        if (targetTree.split('\0').some(entry => entry && !/^100(?:644|755) blob [a-f0-9]{40,64}\t/u.test(entry))) throw safeError('R4_GIT_UNSAFE');

        await operation?.start();
      } catch (error) {
        await lease.recordNotStarted();
        throw error;
      }

      try {
        await runProtectedGitCommand({
          executable, cwd: original.root, args: ['checkout', '--no-overwrite-ignore', '--no-recurse-submodules', target],
          signal, resource, lease, executor: new WindowsGitMutationExecutor({ verifyExecutable: verifyGitInstallation }),
          beforeStart: async () => {
            const latest = await local.require(snapshotId, signal);
            const latestResource = await resolveGitResource(latest.commonDir);
            const latestWorktree = await identifyWorktree(latest);
            if (latestResource.identity !== resource.identity || latestResource.commonDir !== resource.commonDir
              || latestWorktree.gitDir !== worktreeId.gitDir || latestWorktree.identity !== worktreeId.identity
              || latest.root !== original.root) throw safeError('R3_STALE_VIEW');
            await requirePassiveGitFilters(executable, latest.root, signal);
          }
        });
      } catch (error) {
        // A checkout that started may have changed files even if Git reports a failure.
        if (error instanceof ProtectedGitCommandFailure && error.outcome !== 'unconfirmed') {
          await operation?.finish(error.outcome);
        }
        throw error;
      }
      await operation?.finish('applied');
      return local.read(signal);
    }, { kind: 'branch-switch', worktreeId });
  }
}
