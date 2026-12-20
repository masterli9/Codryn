import { createHash, randomUUID } from 'node:crypto';
import { watch, type FSWatcher } from 'node:fs';
import { lstat, readdir, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import type { ProjectGitState, WorkspaceObservation, WorkspaceObserver } from '@codryn/core';
import { ContextPathPolicy, ContextPathPolicyError } from './context-path-policy.js';
import { MAX_CONTEXT_FILE_BYTES, readBoundedContextFile } from './read-bounded-context-file.js';
import { projectCheckScopeHash } from '@codryn/shared';
const metadataPaths = new Set(['@scope','@policy','@node','@tsc','@tsc-runtime','@tsc-libs','@vitest']);

const maxFiles = 5_000;
const maxBytes = 64 * 1024 * 1024;
const maxDurationMs = 5_000;
type ObserverPolicy = Pick<ContextPathPolicy, 'decide' | 'refresh'>;

function cancelled(signal: AbortSignal): void {
  if (signal.aborted) throw new Error('R2_WORKSPACE_CANCELLED');
}

export interface WorkspaceObserverOptions {
  readonly git?: Pick<ProjectGitState, 'inspect'>;
  readonly contextPolicy?: ObserverPolicy;
}

export class FileWorkspaceObserver implements WorkspaceObserver {
  private readonly rootReady: Promise<string>;
  private policyReady: Promise<ObserverPolicy> | undefined;
  private watcher: FSWatcher | undefined;
  private generation = 0;
  private readonly watcherId = randomUUID();
  private watcherHealthy = true;
  private readonly watchChecks = new Set<Promise<void>>();

  constructor(rootDirectory: string, private readonly options: WorkspaceObserverOptions = {}) {
    if (!isAbsolute(rootDirectory)) throw new Error('R2_WORKSPACE_ROOT_NOT_ABSOLUTE');
    this.rootReady = realpath(rootDirectory);
  }

  async inspect(signal: AbortSignal): Promise<WorkspaceObservation> {
    cancelled(signal);
    const watchDeadline = Date.now() + maxDurationMs;
    const root = await this.rootReady;
    this.policyReady ??= this.options.contextPolicy === undefined ? ContextPathPolicy.fromProjectRoot(root).catch((error: unknown) => {
      this.policyReady = undefined;
      throw error;
    }) : Promise.resolve(this.options.contextPolicy);
    const policy = await this.policyReady;
    const revision = await policy.refresh();
    this.ensureWatcher(root, policy);
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
    const initialWatchSettled = await this.settleWatchChecks(signal, watchDeadline);
    const startGeneration = this.generation;
    const startedAt = Date.now();
    const entries: string[] = [];
    const observedPaths: string[] = [];
    const inputHashes: Record<string, string> = Object.create(null) as Record<string, string>;
    let totalBytes = 0;
    let complete = this.watcherHealthy && initialWatchSettled;
    let policyChanged = false;
    let verificationScopeComplete = true;
    const visit = async (current: string): Promise<void> => {
      cancelled(signal);
      if (policyChanged || Date.now() - startedAt > maxDurationMs) { complete = false; return; }
      const info = await lstat(current);
      if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile())) { verificationScopeComplete = false; return; }
      const rel = relative(root, current).replaceAll('\\', '/') || '.';
      const decision=policy.decide(rel,'crawl',{kind:info.isDirectory()?'directory':'file'});
      if(!decision.allowed){
        if(decision.code==='R2_CONTEXT_PATH_IGNORED')verificationScopeComplete=false;
        return;
      }
      if (await realpath(current) !== current) { complete = false; return; }
      if (info.isDirectory()) {
        const children = (await readdir(current, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
        for (const child of children) {
          if (!complete && Date.now() - startedAt > maxDurationMs) return;
          await visit(resolve(current, child.name));
        }
        return;
      }
      if (!policy.decide(rel, 'crawl', { kind: 'file', size: info.size }).allowed) { verificationScopeComplete = false; return; }
      if (entries.length >= maxFiles || totalBytes + info.size > maxBytes) { complete = false; return; }
      if (await policy.refresh() !== revision) { policyChanged = true; complete = false; return; }
      if (!policy.decide(rel, 'crawl', { kind: 'file' }).allowed) return;
      const bytes = await readBoundedContextFile(current, Math.min(MAX_CONTEXT_FILE_BYTES, maxBytes - totalBytes), info);
      const after = await lstat(current).catch(() => null);
      if (bytes === null || after === null || !after.isFile() || after.ino !== info.ino || after.dev !== info.dev
        || after.size !== info.size || after.mtimeMs !== info.mtimeMs || await realpath(current) !== current) { complete = false; return; }
      totalBytes += bytes.length;
      if (!policy.decide(rel, 'crawl', { kind: 'file', bytes }).allowed) { verificationScopeComplete = false; return; }
      const digest = createHash('sha256').update(bytes).digest('hex');
      entries.push(`${rel}\0${digest}\0${bytes.length}`);
      if(metadataPaths.has(rel))verificationScopeComplete=false;
      else inputHashes[rel] = digest;
      observedPaths.push(rel);
    };
    try { await visit(root); } catch (error) {
      if (error instanceof ContextPathPolicyError) throw error;
      if (signal.aborted) throw new Error('R2_WORKSPACE_CANCELLED');
      complete = false;
    }
    if (!await this.settleWatchChecks(signal, watchDeadline)) complete = false;
    if (this.generation !== startGeneration || !this.watcherHealthy || Date.now() - startedAt > maxDurationMs) complete = false;
    entries.sort();
    let gitIdentity: string | null = null;
    if (this.options.git !== undefined) {
      try {
        const baseline = await this.options.git.inspect(signal);
        gitIdentity = baseline.mode === 'git' ? createHash('sha256').update(JSON.stringify({
          worktree: baseline.worktreeIdentity, head: baseline.head, branch: baseline.branch,
          index: baseline.indexHash, conflicts: baseline.conflicts
        })).digest('hex') : null;
      } catch (error) {
        if (signal.aborted) throw error;
        complete = false;
      }
    }
    if (!await this.settleWatchChecks(signal, watchDeadline)) complete = false;
    if (this.generation !== startGeneration || !this.watcherHealthy) complete = false;
    policyChanged ||= await policy.refresh() !== revision;
    cancelled(signal);
    const fingerprint = createHash('sha256').update(revision).update('\0').update(policyChanged ? '' : entries.join('\n'), 'utf8').digest('hex');
    if (!policyChanged) inputHashes['@policy'] = revision;
    if (verificationScopeComplete && !policyChanged) inputHashes['@scope'] = projectCheckScopeHash;
    return { fingerprint, gitIdentity, complete: complete && !policyChanged, observedPaths: policyChanged ? [] : observedPaths,
      inputHashes: policyChanged ? {} : inputHashes, watcherGeneration: `${this.watcherId}:${this.generation}` };
  }

  close(): void {
    this.watcher?.close();
    this.watcher = undefined;
  }

  private ensureWatcher(root: string, policy: ObserverPolicy): void {
    if (this.watcher !== undefined) return;
    const gitDirectory = resolve(root, '.git');
    const initialGitDirectory = this.directoryIdentity(gitDirectory);
    try {
      this.watcher = watch(root, { recursive: true }, (_event, filename) => {
        const relativeName = filename?.toString().replaceAll('\\', '/') ?? '';
        const topLevel = relativeName.split('/')[0]?.toLowerCase();
        // Internal coordination writes do not change Git state or project inputs.
        if (/^\.git\/codryn(?:\/git-coordination\.sqlite(?:-wal|-shm|-journal)?)?$/iu.test(relativeName)) return;
        // Windows also reports a change on the .git directory itself when a
        // coordination file changes. Ignore only attributes of the same regular
        // directory. Pointer files, reparse points, renames and replacements
        // remain invalidating; actual Git files are handled below as before.
        if (_event === 'change' && relativeName.toLowerCase() === '.git') {
          if (this.watchChecks.size >= 128) { this.watcherHealthy = false; this.generation += 1; return; }
          const check = Promise.all([initialGitDirectory, this.directoryIdentity(gitDirectory)])
            .then(([initial, current]) => { if (initial === null || initial !== current) this.generation += 1; })
            .finally(() => this.watchChecks.delete(check));
          this.watchChecks.add(check);
          return;
        }
        // Git metadata and rule changes may invalidate observations even if content returns to baseline.
        if (relativeName.length === 0 || topLevel === '.git' || topLevel === '.codrynignore'
          || policy.decide(relativeName, 'crawl').allowed) this.generation += 1;
      });
      this.watcher.on('error', () => { this.watcherHealthy = false; this.generation += 1; });
    } catch {
      this.watcherHealthy = false;
    }
  }

  private async directoryIdentity(path: string): Promise<string | null> {
    try {
      const details = await lstat(path, { bigint: true });
      return details.isDirectory() && !details.isSymbolicLink()
        ? `${details.dev}:${details.ino}:${details.birthtimeNs}` : null;
    } catch { return null; }
  }

  private async settleWatchChecks(signal: AbortSignal, deadline: number): Promise<boolean> {
    while (this.watchChecks.size) {
      cancelled(signal);
      const remaining = deadline - Date.now();
      if (remaining <= 0) return false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let abort: (() => void) | undefined;
      try {
        const settled = await Promise.race([
          Promise.all([...this.watchChecks]).then(() => true),
          new Promise<boolean>(resolve => {
            timer = setTimeout(() => resolve(false), remaining);
            abort = () => resolve(false);
            signal.addEventListener('abort', abort, { once: true });
            if (signal.aborted) abort();
          })
        ]);
        cancelled(signal);
        if (!settled) return false;
      } finally {
        clearTimeout(timer);
        if (abort) signal.removeEventListener('abort', abort);
      }
    }
    cancelled(signal);
    return true;
  }

}
