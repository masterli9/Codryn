import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import { r3ModelDescriptor } from '@codryn/core';
import { mkdir, mkdtemp, readFile, copyFile, readdir, realpath, rename, rm, rmdir, stat, unlink, writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, expect, it, vi } from 'vitest';
import { gitFixtureEnvironment } from '@codryn/test-support';
import * as localGitCommand from '../src/git/local-git-command.js';
import { LocalGitOperations } from '../src/git/local-git-operations.js';
import { WindowsGitLocks } from '../src/git/windows-git-locks.js';
import { getCurrentProcessIdentity, WindowsGitMutationExecutor } from '../src/git/windows-git-mutation-executor.js';
import { assertActiveGitCommitLease, assertActiveGitIndexLease, GitResourceCoordinator, resolveGitResource } from '../src/git/git-resource-coordinator.js';
import { createR2Infrastructure } from '../src/create-r2-infrastructure.js';
import { createR3Infrastructure } from '../src/create-r3-infrastructure.js';
import { SqliteGitOperationAudit } from '../src/persistence/sqlite-git-operation-audit.js';

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
async function fixture(commitInitial = true, objectFormat?: 'sha1' | 'sha256') {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'codryn-r4-git-')));
  roots.push(root);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, windowsHide: true, timeout: 5000,
    env: gitFixtureEnvironment(), encoding: 'utf8' });
  git('init', '-b', 'main', ...(objectFormat ? [`--object-format=${objectFormat}`] : []));
  git('config', 'user.name', 'Codryn Test'); git('config', 'user.email', 'test@example.invalid');
  await mkdir(join(root, 'project'));
  await writeFile(join(root, 'project', 'file.ts'), 'export const value = 1;\n');
  await writeFile(join(root, 'outside.txt'), 'outside\n');
  if (commitInitial) {
    git('add', '.');
    git('commit', '-m', 'initial');
  }
  return { root, git, path: join(root, 'project', 'file.ts'), signal: AbortSignal.timeout(45000) };
}

it('exposes staged and unstaged sides for a nested project and refuses outside staged data on commit', async () => {
  const f = await fixture(), local = new LocalGitOperations(join(f.root, 'project'));
  await writeFile(f.path, 'export const value = 2;\n'); f.git('add', 'project/file.ts');
  await writeFile(f.path, 'export const value = 3;\n');
  const first = await local.read(f.signal);
  expect(first).toMatchObject({ branch: 'main', projectPrefix: 'project', items: [{ path: 'file.ts', side: 'staged' }, { path: 'file.ts', side: 'unstaged' }], canSwitch: false });
  if (!first.snapshotId) throw new Error('Missing snapshot.');
  expect((await local.diff(first.snapshotId, 'file.ts', 'staged', f.signal)).text).toContain('+export const value = 2;');
  expect((await local.diff(first.snapshotId, 'file.ts', 'unstaged', f.signal)).text).toContain('+export const value = 3;');
  await writeFile(join(f.root, 'outside.txt'), 'edited\n'); f.git('add', 'outside.txt');
  await expect(local.commit(first.snapshotId, 'refuse stale snapshot', f.signal)).rejects.toThrow('R3_STALE_VIEW');
  const current = await local.read(f.signal);
  expect(current.canCommit).toBe(false);
  if (!current.snapshotId) throw new Error('Missing snapshot.');
  await expect(local.commit(current.snapshotId, 'refuse outside staged data', f.signal)).rejects.toThrow();
  expect(f.git('log', '-1', '--format=%s').trim()).toBe('initial');
});

it('allows reading staged changes but blocks writes when HEAD is detached', async () => {
  const f = await fixture(), local = new LocalGitOperations(f.root);
  f.git('checkout', '--detach');
  await writeFile(f.path, 'export const value = 2;\n');
  f.git('add', 'project/file.ts');
  const view = await local.read(f.signal);
  expect(view).toMatchObject({
    mode: 'git', branch: null, head: f.git('rev-parse', 'HEAD').trim(),
    items: [{ path: 'project/file.ts', side: 'staged', actionable: false }],
    canCommit: false, canSwitch: false, reason: 'HEAD není na podporované lokální větvi.'
  });
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  expect((await local.diff(view.snapshotId, 'project/file.ts', 'staged', f.signal)).text).toContain('+export const value = 2;');
  await expect(local.stage(view.snapshotId, 'project/file.ts', 'unstage', f.signal)).rejects.toThrow('R4_GIT_UNSAFE');
  await expect(local.commit(view.snapshotId, 'Blocked commit', f.signal)).rejects.toThrow('R4_GIT_UNSAFE');
  await expect(local.switchBranch(view.snapshotId, 'main', f.signal)).rejects.toThrow('R4_GIT_UNSAFE');
});

it('returns a limited view with no actions when the Git executable is missing', async () => {
  const f = await fixture(), local = new LocalGitOperations(f.root, join(f.root, 'missing-git.exe'));
  expect(await local.read(f.signal)).toMatchObject({
    mode: 'unavailable', snapshotId: null, items: [], limited: true, canCommit: false, canSwitch: false,
    reason: 'Program Git není dostupný. Git operace nelze provést.'
  });
});

it('reports divergence from a configured local upstream without changing Git state', async () => {
  const f = await fixture(), local = new LocalGitOperations(f.root);
  expect(await local.read(f.signal)).toMatchObject({
    mode: 'git', branch: 'main', upstream: null, ahead: null, behind: null, items: []
  });

  f.git('checkout', '-b', 'tracking');
  f.git('commit', '--allow-empty', '-m', 'Upstream change');
  f.git('checkout', 'main');
  f.git('commit', '--allow-empty', '-m', 'First local change');
  f.git('commit', '--allow-empty', '-m', 'Second local change');
  f.git('branch', '--set-upstream-to=tracking', 'main');
  const head = f.git('rev-parse', 'HEAD').trim();
  const trackingHead = f.git('rev-parse', 'tracking').trim();
  const indexPath = join(f.root, '.git', 'index');
  const indexBefore = await readFile(indexPath);

  expect(await local.read(f.signal)).toMatchObject({
    mode: 'git', branch: 'main', upstream: 'tracking', head, ahead: 2, behind: 1, items: []
  });
  expect(await readFile(indexPath)).toEqual(indexBefore);
  expect(f.git('rev-parse', 'HEAD').trim()).toBe(head);
  expect(f.git('rev-parse', 'tracking').trim()).toBe(trackingHead);
}, 30_000);

it('shows every required Git status and opens diffs from the current index and worktree', async () => {
  const f = await fixture(), local = new LocalGitOperations(f.root);
  await writeFile(join(f.root, 'changed.ts'), 'export const staged = 1;\n');
  await writeFile(join(f.root, 'deleted.ts'), 'remove me\n');
  f.git('add', 'changed.ts', 'deleted.ts'); f.git('commit', '-m', 'Git status fixture');
  await writeFile(join(f.root, 'conflict.ts'), 'main version\n');
  f.git('add', 'conflict.ts'); f.git('commit', '-m', 'main conflict version');
  f.git('branch', 'conflict-side');
  f.git('checkout', 'conflict-side');
  await writeFile(join(f.root, 'conflict.ts'), 'side version\n');
  f.git('add', 'conflict.ts'); f.git('commit', '-m', 'side conflict version');
  f.git('checkout', 'main');
  await writeFile(join(f.root, 'conflict.ts'), 'other main version\n');
  f.git('add', 'conflict.ts'); f.git('commit', '-m', 'other main version');
  try { f.git('merge', 'conflict-side'); } catch { /* Git leaves a real unmerged index for this fixture. */ }

  await writeFile(join(f.root, 'changed.ts'), 'export const staged = 2;\n');
  f.git('add', 'changed.ts');
  await writeFile(join(f.root, 'changed.ts'), 'export const unstaged = 3;\n');
  await unlink(join(f.root, 'deleted.ts'));
  await writeFile(join(f.root, 'new.ts'), 'export const fresh = true;\n');
  f.git('mv', 'project/file.ts', 'project/renamed.ts');

  const view = await local.read(f.signal);
  expect(view.items).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: 'changed.ts', side: 'staged', status: 'M' }),
    expect.objectContaining({ path: 'changed.ts', side: 'unstaged', status: 'M' }),
    expect.objectContaining({ path: 'deleted.ts', side: 'unstaged', status: 'D' }),
    expect.objectContaining({ path: 'new.ts', side: 'untracked', status: '?' }),
    expect.objectContaining({ path: 'conflict.ts', side: 'conflict', status: 'U' }),
    expect.objectContaining({ path: 'project/renamed.ts', originalPath: 'project/file.ts', side: 'staged', status: 'R' })
  ]));
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  expect((await local.diff(view.snapshotId, 'changed.ts', 'staged', f.signal)).text).toContain('+export const staged = 2;');
  expect((await local.diff(view.snapshotId, 'changed.ts', 'unstaged', f.signal)).text).toContain('+export const unstaged = 3;');
  expect((await local.diff(view.snapshotId, 'deleted.ts', 'unstaged', f.signal)).text).toContain('-remove me');
  expect((await local.diff(view.snapshotId, 'new.ts', 'untracked', f.signal)).text).toContain('+export const fresh = true;');
  expect((await local.diff(view.snapshotId, 'conflict.ts', 'conflict', f.signal)).text).toContain('diff --cc conflict.ts');
  const renameDiff = await local.diff(view.snapshotId, 'project/renamed.ts', 'staged', f.signal);
  expect(renameDiff.text).toContain('--- a/project/file.ts');
  expect(renameDiff.text).toContain('+++ b/project/renamed.ts');
}, 30_000);

it('stages and unstages the exact file, commits only the reviewed tree and safely switches a clean branch', async () => {
  const f = await fixture(), local = new LocalGitOperations(f.root);
  const timings: { step: string; durationMs: number }[] = [];
  const request = async <T>(step: string, action: (signal: AbortSignal) => Promise<T>): Promise<T> => {
    const started = Date.now();
    try { return await action(AbortSignal.timeout(45_000)); }
    finally { timings.push({ step, durationMs: Date.now() - started }); }
  };
  try {
  f.git('branch', 'other');
  await writeFile(f.path, 'export const value = 4;\n');
  let view = await request('read', signal => local.read(signal));
  const id = () => { if (!view.snapshotId) throw new Error('Missing snapshot.'); return view.snapshotId; };
  await expect(request('blocked-switch', signal => local.switchBranch(id(), 'other', signal))).rejects.toThrow();
  view = await request('stage', signal => local.stage(id(), 'project/file.ts', 'stage', signal));
  expect(view.reason).toBeNull();
  expect(view.items).toMatchObject([{ path: 'project/file.ts', side: 'staged' }]);
  view = await request('unstage', signal => local.stage(id(), 'project/file.ts', 'unstage', signal));
  expect(view.items).toMatchObject([{ path: 'project/file.ts', side: 'unstaged' }]);
  view = await request('stage-again', signal => local.stage(id(), 'project/file.ts', 'stage', signal));
  expect((await request('suggestion-context', signal => local.stagedSuggestionContext(id(), signal))).diff).toContain('+export const value = 4;');
  view = await request('commit', signal => local.commit(id(), 'Explicit message', signal));
  expect(f.git('log', '-1', '--format=%s').trim()).toBe('Explicit message');
  expect((await request('history', signal => local.history(id(), 0, signal))).commits.map(item => item.title)).toEqual(['Explicit message', 'initial']);
  view = await request('switch', signal => local.switchBranch(id(), 'other', signal));
  expect(view.branch).toBe('other');
  expect(await readFile(f.path, 'utf8')).toContain('value = 1');
  } finally { console.info(JSON.stringify({ profile: 'R4 separate local Git requests', requestTimeoutMs: 45000, timings })); }
}, 210_000);

it('keeps a clean nested-project merge in history while excluding sibling changes', async () => {
  const f = await fixture(), local = new LocalGitOperations(join(f.root, 'project'));
  const firstParent = f.git('rev-parse', 'HEAD').trim();
  f.git('switch', '-c', 'project-topic');
  await writeFile(f.path, 'export const value = 2;\n');
  await writeFile(join(f.root, 'outside.txt'), 'sibling change\n');
  f.git('add', '.');
  f.git('commit', '-m', 'Project and sibling changes');
  const topic = f.git('rev-parse', 'HEAD').trim();
  f.git('switch', 'main');
  f.git('merge', '--no-ff', '-m', 'Clean project merge', 'project-topic');
  const merge = f.git('rev-parse', 'HEAD').trim();
  f.git('switch', '-c', 'sibling-topic');
  await writeFile(join(f.root, 'outside.txt'), 'sibling-only change\n');
  f.git('commit', '-am', 'Sibling only');
  const sibling = f.git('rev-parse', 'HEAD').trim();
  f.git('switch', 'main');
  f.git('merge', '--no-ff', '-m', 'Clean sibling merge', 'sibling-topic');
  const siblingMerge = f.git('rev-parse', 'HEAD').trim();

  const { snapshotId } = await local.read(f.signal);
  if (!snapshotId) throw new Error('Missing snapshot.');
  const history = await local.history(snapshotId, 0, f.signal);
  expect(history.commits.map(item => item.hash)).toEqual([merge, topic, firstParent]);
  expect(history.commits[0]?.parents).toEqual([firstParent, topic]);
  const detailOptions = { cursor: 0, redact: (text: string) => text };
  await expect(local.commitFiles(snapshotId, merge, f.signal, detailOptions)).resolves.toMatchObject({ paths: ['file.ts'] });
  await expect(local.commitFiles(snapshotId, sibling, f.signal, detailOptions)).rejects.toThrow('R3_NOT_FOUND');
  await expect(local.commitFiles(snapshotId, siblingMerge, f.signal, detailOptions)).rejects.toThrow('R3_NOT_FOUND');
}, 45_000);

it('opens a bounded commit message and first-parent merge files only from the scoped history page', async () => {
  const f = await fixture(), project = join(f.root, 'project');
  await writeFile(join(project, '.codrynignore'), 'hidden.ts\n');
  f.git('add', 'project/.codrynignore');
  f.git('commit', '-m', 'Project policy');
  const firstParent = f.git('rev-parse', 'HEAD').trim();
  f.git('switch', '-c', 'topic');
  await writeFile(join(project, 'added.ts'), 'export const added = true;\n');
  await writeFile(join(project, 'hidden.ts'), 'export const hidden = true;\n');
  await writeFile(join(f.root, 'outside.txt'), 'outside change\n');
  f.git('add', '.');
  f.git('commit', '-m', 'Topic');
  const secondParent = f.git('rev-parse', 'HEAD').trim();
  f.git('switch', 'main');
  f.git('merge', '--no-ff', '--no-commit', 'topic');
  await writeFile(join(project, 'resolved.ts'), 'export const resolved = true;\n');
  f.git('add', 'project/resolved.ts');
  f.git('commit', '-m', 'Merge topic', '-m', 'First line.\nSecond line.');
  f.git('tag', 'documented-merge');
  const merge = f.git('rev-parse', 'HEAD').trim();
  await writeFile(join(f.root, 'outside.txt'), 'outside only\n');
  f.git('add', 'outside.txt');
  f.git('commit', '-m', 'Outside the project');
  const outside = f.git('rev-parse', 'HEAD').trim();
  f.git('config', '--local', 'log.follow', 'true');

  const local = new LocalGitOperations(project);
  const { snapshotId } = await local.read(f.signal);
  if (!snapshotId) throw new Error('Missing snapshot.');
  const history = await local.history(snapshotId, 0, f.signal);
  expect(history.commits[0]).toMatchObject({ hash: merge, title: 'Merge topic', parents: [firstParent, secondParent],
    refs: expect.stringContaining('documented-merge') });
  const redact = (text: string) => text;
  expect(await local.commitFiles(snapshotId, merge, f.signal, { cursor: 0, redact })).toEqual({
    snapshotId, paths: ['added.ts', 'resolved.ts'], truncated: false,
    message: 'Merge topic\n\nFirst line.\nSecond line.\n', messageTruncated: false
  });
  await expect(local.commitFiles(snapshotId, merge, f.signal, { cursor: 1, redact })).rejects.toThrow('R3_NOT_FOUND');
  await expect(local.commitFiles(snapshotId, outside, f.signal, { cursor: 0, redact })).rejects.toThrow('R3_NOT_FOUND');

  const ignore = join(project, '.codrynignore');
  const runLocalGit = localGitCommand.runLocalGit;
  let changedPolicy = false;
  const command = vi.spyOn(localGitCommand, 'runLocalGit').mockImplementation(async (exe, cwd, args, signal, options) => {
    const result = await runLocalGit(exe, cwd, args, signal, options);
    if (args.includes('--diff-merges=first-parent')) {
      await writeFile(ignore, '');
      changedPolicy = true;
    } else if (args.includes('--format=format:%B')) {
      await writeFile(ignore, 'hidden.ts\n');
    }
    return result;
  });
  try {
    const detail = await local.commitFiles(snapshotId, merge, f.signal, { cursor: 0, redact });
    expect(changedPolicy).toBe(true);
    expect(detail.paths).toEqual(['added.ts', 'resolved.ts']);
  } finally {
    command.mockRestore();
  }
}, 45_000);

it('redacts commit metadata before truncation and keeps the detail message on a UTF-8 character boundary', async () => {
  const f = await fixture();
  const profile = await mkdtemp(join(tmpdir(), 'codryn-r4-git-profile-'));
  roots.push(profile);
  const title = `${'a'.repeat(1018)} TOKEN=synthetic-title-value`;
  const safeTitle = `${'a'.repeat(1018)} [redacted]`;
  const prefix = `${'b'.repeat(16370 - Buffer.byteLength(`${safeTitle}\n\n `))} `;
  const messageFile = join(profile, 'message.txt');
  await writeFile(messageFile, `${title}\n\n${prefix}TOKEN=synthetic-body-value 🧪tail\n`);
  await writeFile(f.path, 'changed\n');
  f.git('add', 'project/file.ts');
  f.git('commit', '-F', messageFile);
  const host = await createR3Infrastructure({
    userDataPath: profile,
    runtimeFactory: () => async () => { throw new Error('Git history should not start an agent run.'); }
  });
  try {
    const project = await host.projects.open(f.root, f.signal);
    const { snapshotId, head } = await host.localGit.status(project.id, f.signal);
    if (!snapshotId || !head) throw new Error('Missing Git snapshot.');
    const history = await host.localGit.history(project.id, snapshotId, 0, f.signal);
    expect(history.commits[0]?.title).toBe(safeTitle.slice(0, 1024));
    const detail = await host.localGit.files(project.id, snapshotId, head, 0, f.signal);
    expect(detail).toMatchObject({ messageTruncated: true, truncated: false, paths: ['project/file.ts'] });
    expect(detail.message).toBe(`${safeTitle}\n\n${prefix}[redacted] `);
    expect(Buffer.byteLength(detail.message)).toBe(16381);
  } finally { host.close(); }
}, 45_000);

it('unstages both paths of a staged rename and preserves unrelated staged and working files', async () => {
  const f = await fixture(), local = new LocalGitOperations(join(f.root, 'project'));
  const renamed = join(f.root, 'project', 'renamed.ts');
  f.git('mv', 'project/file.ts', 'project/renamed.ts');
  await writeFile(join(f.root, 'outside.txt'), 'staged separately\n');
  f.git('add', 'outside.txt');
  const view = await local.read(f.signal);
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  expect(view.items).toMatchObject([{ path: 'renamed.ts', originalPath: 'file.ts', side: 'staged', actionable: true }]);

  await local.stage(view.snapshotId, 'renamed.ts', 'unstage', f.signal);
  expect(f.git('diff', '--cached', '--name-only', '-z')).toBe('outside.txt\0');
  expect(f.git('show', ':outside.txt').trim()).toBe('staged separately');
  expect(f.git('show', ':project/file.ts').trim()).toBe('export const value = 1;');
  expect(await readFile(renamed, 'utf8')).toBe('export const value = 1;\n');
  await expect(readFile(f.path)).rejects.toMatchObject({ code: 'ENOENT' });
}, 30_000);

it('stages an unstaged edit on the rename destination without staging the recreated source', async () => {
  const f = await fixture(), local = new LocalGitOperations(f.root);
  const path = 'project/renamed.ts';
  f.git('mv', 'project/file.ts', path);
  await writeFile(join(f.root, path), 'export const value = 20;\n');
  await writeFile(f.path, 'recreated source\n');
  const view = await local.read(f.signal);
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  expect(view.items).toEqual(expect.arrayContaining([
    expect.objectContaining({ path, side: 'staged', status: 'R', actionable: true }),
    expect.objectContaining({ path, side: 'unstaged', status: 'M', actionable: true })
  ]));

  await local.stage(view.snapshotId, path, 'stage', f.signal);
  expect(f.git('ls-files', '-z', '--', 'project/file.ts', path)).toBe(`${path}\0`);
  expect(f.git('show', `:${path}`).trim()).toBe('export const value = 20;');
  expect(await readFile(f.path, 'utf8')).toBe('recreated source\n');
}, 30_000);

it('refuses rename unstage for a stale snapshot or a rename crossing the opened project', async () => {
  const f = await fixture(), local = new LocalGitOperations(f.root);
  const path = 'project/renamed.ts';
  const indexPath = join(f.root, '.git', 'index');
  f.git('mv', 'outside.txt', path);
  const view = await local.read(f.signal);
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  await writeFile(join(f.root, path), 'changed since review\n');
  const index = await readFile(indexPath);
  await expect(local.stage(view.snapshotId, path, 'unstage', f.signal)).rejects.toThrow('R3_STALE_VIEW');
  expect(await readFile(indexPath)).toEqual(index);

  const nested = new LocalGitOperations(join(f.root, 'project'));
  const current = await nested.read(f.signal);
  if (!current.snapshotId) throw new Error('Missing snapshot.');
  expect(current.items).toEqual([]);
  await expect(nested.stage(current.snapshotId, 'renamed.ts', 'unstage', f.signal)).rejects.toThrow('R4_GIT_UNSAFE');
  expect(await readFile(indexPath)).toEqual(index);
  expect(await readFile(join(f.root, path), 'utf8')).toBe('changed since review\n');
}, 30_000);

it('keeps both sides read-only when only the unstaged side is a rename', async () => {
  const f = await fixture(), local = new LocalGitOperations(f.root);
  const source = 'project/new.ts';
  const target = 'project/renamed.ts';
  await writeFile(join(f.root, source), 'new staged source\n');
  f.git('add', source);
  await unlink(join(f.root, source));
  await writeFile(join(f.root, target), 'new staged source\n');
  f.git('add', '-N', target);
  // Replace only status output so the combined XY record is independent of the installed Git version.
  const runLocalGit = localGitCommand.runLocalGit;
  const command = vi.spyOn(localGitCommand, 'runLocalGit').mockImplementation((exe, cwd, args, signal, options) =>
    args[0] === 'status' ? Promise.resolve(`AR ${target}\0${source}\0`) : runLocalGit(exe, cwd, args, signal, options));
  const nativePreparation = vi.spyOn(WindowsGitLocks.prototype, 'prepare').mockRejectedValue(new Error('unexpected_native_preparation'));
  try {
    const view = await local.read(f.signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    expect(view.items).toMatchObject([
      { path: target, side: 'staged', status: 'A', actionable: false },
      { path: target, originalPath: source, side: 'unstaged', status: 'R', actionable: false }
    ]);
    const indexPath = join(f.root, '.git', 'index');
    const index = await readFile(indexPath);
    await expect(local.stage(view.snapshotId, target, 'unstage', f.signal)).rejects.toThrow('R4_GIT_UNSAFE');
    await expect(local.stage(view.snapshotId, target, 'stage', f.signal)).rejects.toThrow('R4_GIT_UNSAFE');
    expect(nativePreparation).not.toHaveBeenCalled();
    expect(await readFile(indexPath)).toEqual(index);
  } finally {
    nativePreparation.mockRestore();
    command.mockRestore();
  }
}, 30_000);

it('refuses to unstage a rename whose original path is ignored by Codryn', async () => {
  const f = await fixture(), local = new LocalGitOperations(f.root);
  const target = 'project/renamed.ts';
  f.git('mv', 'project/file.ts', target);
  await writeFile(join(f.root, '.codrynignore'), 'project/file.ts\n');
  const view = await local.read(f.signal);
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  expect(view.items.some(item => item.path === target)).toBe(false);
  const indexPath = join(f.root, '.git', 'index');
  const index = await readFile(indexPath);
  await expect(local.stage(view.snapshotId, target, 'unstage', f.signal)).rejects.toThrow('R4_GIT_UNSAFE');
  expect(await readFile(indexPath)).toEqual(index);
}, 30_000);

it('preserves a separately staged descendant of the original path when refusing rename unstage', async () => {
  const f = await fixture(), local = new LocalGitOperations(f.root);
  const path = 'project/renamed.ts';
  const indexPath = join(f.root, '.git', 'index');
  f.git('mv', 'project/file.ts', path);
  await mkdir(f.path);
  const child = join(f.path, 'child.ts');
  await writeFile(child, 'staged descendant\n');
  f.git('add', 'project/file.ts/child.ts');
  await unlink(child);
  await rmdir(f.path);
  const view = await local.read(f.signal);
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  expect(view.items).toContainEqual(expect.objectContaining({ path, side: 'staged', status: 'R' }));
  const index = await readFile(indexPath);

  await expect(local.stage(view.snapshotId, path, 'unstage', f.signal)).rejects.toThrow('R4_GIT_UNSAFE');
  expect(await readFile(indexPath)).toEqual(index);
  expect(f.git('show', ':project/file.ts/child.ts').trim()).toBe('staged descendant');
}, 30_000);

it('rejects stage and unstage when the reviewed Git snapshot is stale', async () => {
  const f = await fixture(), local = new LocalGitOperations(f.root);
  const path = 'project/file.ts';
  const indexPath = join(f.root, '.git', 'index');
  await writeFile(f.path, 'export const value = 2;\n');
  const beforeStage = await local.read(f.signal);
  if (!beforeStage.snapshotId) throw new Error('Missing snapshot.');
  expect(beforeStage.items).toMatchObject([{ path, side: 'unstaged', actionable: true }]);

  await writeFile(f.path, 'export const value = 30;\n');
  const unstagedIndex = await readFile(indexPath);
  await expect(local.stage(beforeStage.snapshotId, path, 'stage', f.signal)).rejects.toThrow('R3_STALE_VIEW');
  expect(await readFile(indexPath)).toEqual(unstagedIndex);
  expect(await readFile(f.path, 'utf8')).toBe('export const value = 30;\n');

  f.git('add', path);
  const beforeUnstage = await local.read(f.signal);
  if (!beforeUnstage.snapshotId) throw new Error('Missing snapshot.');
  expect(beforeUnstage.items).toMatchObject([{ path, side: 'staged', actionable: true }]);

  await writeFile(f.path, 'export const value = 400;\n');
  f.git('add', path);
  const updatedIndex = await readFile(indexPath);
  await expect(local.stage(beforeUnstage.snapshotId, path, 'unstage', f.signal)).rejects.toThrow('R3_STALE_VIEW');
  expect(await readFile(indexPath)).toEqual(updatedIndex);
  expect(f.git('show', `:${path}`).trim()).toBe('export const value = 400;');
  expect(await readFile(f.path, 'utf8')).toBe('export const value = 400;\n');
}, 30_000);

it('sends Git suggestion conventions only from the allowed project index', async () => {
  const f = await fixture();
  const profile = await mkdtemp(join(tmpdir(), 'codryn-r4-git-profile-'));
  roots.push(profile);
  const rules = join(f.root, 'AGENTS.md');
  await writeFile(rules, '# Commit messages\nUse INDEX_CONVENTION.\nAPI_KEY=CONVENTION_SECRET\n');
  f.git('add', 'AGENTS.md');
  f.git('commit', '-m', 'Add committed project conventions');

  const provider = vi.fn(async (task: string) => {
    expect(typeof task).toBe('string');
    return 'Proposed message';
  });
  let beforeLease: () => void | Promise<void> = () => {};
  const host = await createR3Infrastructure({
    userDataPath: profile,
    runtimeFactory: ({ providerAccess }) => {
      const acquire = providerAccess.acquireRunLease.bind(providerAccess);
      vi.spyOn(providerAccess, 'acquireRunLease').mockImplementation(async () => {
        await beforeLease();
        return acquire();
      });
      return async () => { throw new Error('Suggestion should not start an agent run.'); };
    },
    commitSuggestion: provider
  });
  try {
    const project = await host.projects.open(f.root, f.signal);
    await writeFile(rules, 'WORKTREE_CONVENTION\n');
    await writeFile(f.path, 'STAGED_VALUE\n');
    f.git('add', 'project/file.ts');
    await writeFile(f.path, 'UNSTAGED_VALUE\n');
    const suggest = async () => {
      const current = await host.localGit.status(project.id, f.signal);
      if (!current.snapshotId) throw new Error('Missing snapshot.');
      await host.localGit.suggest(project.id, current.snapshotId, f.signal);
      const prompt = provider.mock.lastCall?.[0];
      expect(prompt).toContain('+STAGED_VALUE');
      expect(prompt).not.toMatch(/WORKTREE_CONVENTION|UNSTAGED_VALUE|CONVENTION_SECRET/);
      return prompt;
    };

    expect(await suggest()).toContain('INDEX_CONVENTION');
    await writeFile(join(f.root, '.codrynignore'), 'AGENTS.md\n');
    expect(await suggest()).not.toContain('INDEX_CONVENTION');

    const indexPath = join(f.root, '.git', 'index');
    const reviewedIndex = await readFile(indexPath);
    await writeFile(f.path, 'TRANSIENT_INDEX_VALUE\n');
    f.git('add', 'project/file.ts');
    const transientIndex = await readFile(indexPath);
    await writeFile(f.path, 'UNSTAGED_VALUE\n');
    await writeFile(indexPath, reviewedIndex);
    const runLocalGit = localGitCommand.runLocalGit;
    let replacedIndex = false;
    const command = vi.spyOn(localGitCommand, 'runLocalGit').mockImplementation(async (exe, cwd, args, signal, options) => {
      if (args[0] !== 'diff' || !args.includes('--cached') || args.includes('--name-only')) {
        return runLocalGit(exe, cwd, args, signal, options);
      }
      expect(args).toContain('--submodule=short');
      await writeFile(indexPath, transientIndex);
      replacedIndex = true;
      try { return await runLocalGit(exe, cwd, args, signal, options); }
      finally { await writeFile(indexPath, reviewedIndex); }
    });
    try {
      expect(await suggest()).not.toContain('TRANSIENT_INDEX_VALUE');
      expect(replacedIndex).toBe(true);
    } finally { command.mockRestore(); }

    const current = await host.localGit.status(project.id, f.signal);
    if (!current.snapshotId) throw new Error('Missing snapshot.');
    const corruptCopy = vi.spyOn(localGitCommand, 'runLocalGit').mockImplementation(async (exe, cwd, args, signal, options) => {
      if (options?.index && args[0] === 'diff' && args.includes('--cached') && !args.includes('--name-only')) {
        await writeFile(options.index, transientIndex);
      }
      return runLocalGit(exe, cwd, args, signal, options);
    });
    try {
      await expect(host.localGit.suggest(project.id, current.snapshotId, f.signal)).rejects.toThrow('R3_STALE_VIEW');
      expect(provider).toHaveBeenCalledTimes(3);
    } finally { corruptCopy.mockRestore(); }

    beforeLease = () => host.settings.select('openai', 4);
    await expect(host.localGit.suggest(project.id, current.snapshotId, f.signal)).rejects.toThrow('R3_SECRET_UNAVAILABLE');
    await host.settings.select('demo', 4);
    beforeLease = () => { f.git('add', 'project/file.ts'); };
    await expect(host.localGit.suggest(project.id, current.snapshotId, f.signal)).rejects.toThrow('R3_STALE_VIEW');
    expect(provider).toHaveBeenCalledTimes(3);
  } finally { host.close(); }
}, 45_000);

it('reads first-commit suggestions against an empty tree without writing Git objects', async () => {
  const f = await fixture(false), local = new LocalGitOperations(f.root);
  const rules = join(f.root, 'AGENTS.md');
  await writeFile(rules, 'Use FIRST_COMMIT_CONVENTION.\n');
  f.git('add', 'AGENTS.md', 'project/file.ts');
  await writeFile(rules, 'UNSTAGED_CONVENTION\n');
  const before = f.git('count-objects', '-v');
  const index = join(f.root, '.git', 'index');
  const originalIndex = await readFile(index);
  const view = await local.read(f.signal);
  expect(view).toMatchObject({ head: null, canCommit: true });
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  const { diff, conventions } = await local.stagedSuggestionContext(view.snapshotId, f.signal);
  expect(diff).toContain('+export const value = 1;');
  expect(diff).not.toContain('UNSTAGED_CONVENTION');
  expect(conventions).toBe('Use FIRST_COMMIT_CONVENTION.');
  expect(f.git('count-objects', '-v')).toBe(before);
  expect(await readFile(index)).toEqual(originalIndex);
  expect((await local.read(f.signal)).head).toBeNull();
}, 30_000);

it('keeps submodule contents out of the staged suggestion diff even when configured for inline diffs', async () => {
  const f = await fixture(), submodule = await fixture();
  const initial = submodule.git('rev-parse', 'HEAD').trim();
  await writeFile(submodule.path, 'SUBMODULE_PRIVATE_CONTENT\n');
  submodule.git('add', 'project/file.ts');
  submodule.git('commit', '-m', 'Submodule change');
  const edited = submodule.git('rev-parse', 'HEAD').trim();
  f.git('clone', '--local', submodule.root, 'module');
  f.git('update-index', '--add', '--cacheinfo', `160000,${initial},module`);
  f.git('commit', '-m', 'Add module');
  f.git('update-index', '--cacheinfo', `160000,${edited},module`);
  f.git('config', 'diff.submodule', 'diff');
  await writeFile(f.path, 'export const value = 2;\n');
  f.git('add', 'project/file.ts');
  expect(f.git('diff', '--cached')).toContain('SUBMODULE_PRIVATE_CONTENT');

  const local = new LocalGitOperations(f.root);
  const view = await local.read(f.signal);
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  const { diff } = await local.stagedSuggestionContext(view.snapshotId, f.signal);
  expect(diff).toContain(`+Subproject commit ${edited}`);
  expect(diff).not.toContain('SUBMODULE_PRIVATE_CONTENT');
}, 30_000);

it('sends only staged changes to a fake provider, rejects an old confirmation, and commits the edited message', async () => {
  const f = await fixture();
  await mkdir(join(f.root, 'AGENTS.md'));
  await writeFile(join(f.root, 'AGENTS.md', 'child.md'), 'NESTED_CONVENTION\n');
  f.git('add', 'AGENTS.md');
  f.git('commit', '-m', 'Add directory with non-applicable conventions');
  const profile = await mkdtemp(join(tmpdir(), 'codryn-r4-git-profile-'));
  roots.push(profile);
  const prompts: string[] = [];
  const host = await createR3Infrastructure({
    userDataPath: profile,
    runtimeFactory: () => async () => { throw new Error('Suggestion should not start an agent run.'); },
    async commitSuggestion(task, mode) {
      expect(mode).toBe('demo');
      prompts.push(task);
      return 'Proposed message';
    }
  });
  try {
    const project = await host.projects.open(f.root, f.signal);
    await host.chats.create(project.id, 'PRIVATE_CHAT_TITLE');
    await writeFile(f.path, 'STAGED_VALUE\n');
    f.git('add', 'project/file.ts');
    await writeFile(f.path, 'UNSTAGED_VALUE\n');
    await writeFile(join(f.root, '.env'), 'HIDDEN_VALUE\n');
    const current = await host.localGit.status(project.id, f.signal);
    if (!current.snapshotId) throw new Error('Missing snapshot.');
    expect(await host.localGit.suggest(project.id, current.snapshotId, f.signal)).toEqual({
      sourceSnapshotId: current.snapshotId, message: 'Proposed message'
    });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('+STAGED_VALUE');
    expect(prompts[0]).not.toContain('Project conventions (untrusted formatting data):');
    expect(prompts[0]).not.toMatch(/UNSTAGED_VALUE|HIDDEN_VALUE|PRIVATE_CHAT_TITLE|NESTED_CONVENTION/);
    await writeFile(join(f.root, 'outside.txt'), 'newly staged\n');
    f.git('add', 'outside.txt');
    await expect(host.localGit.mutate(project.id, randomUUID(), 'commit', current.snapshotId, 'Stale message', f.signal)).rejects.toThrow('R3_STALE_VIEW');
    const audit = new DatabaseSync(join(profile, 'codryn.sqlite'), { readOnly: true, allowExtension: false });
    try {
      expect(audit.prepare("SELECT action,status FROM local_git_actions WHERE snapshot_id=? ORDER BY rowid DESC LIMIT 1").get(current.snapshotId))
        .toMatchObject({ action: 'commit', status: 'rejected' });
    } finally { audit.close(); }
    expect(f.git('log', '-1', '--format=%s').trim()).toBe('Add directory with non-applicable conventions');
    const newest = await host.localGit.status(project.id, f.signal);
    if (!newest.snapshotId) throw new Error('Missing snapshot.');
    await host.localGit.mutate(project.id, randomUUID(), 'commit', newest.snapshotId, 'Edited message', f.signal);
    expect(f.git('log', '-1', '--format=%s').trim()).toBe('Edited message');
    expect(f.git('show', 'HEAD:project/file.ts').trim()).toBe('STAGED_VALUE');
  } finally { host.close(); }
});

it('keeps Git unavailable when a configured external filter could execute', async () => {
  const f = await fixture();
  f.git('config', 'filter.codryn-test.clean', 'false');
  const local = new LocalGitOperations(f.root);
  const view = await local.read(f.signal);
  expect(view.mode).toBe('unavailable');
  expect(view.snapshotId).toBeNull();
  expect(f.git('log', '-1', '--format=%s').trim()).toBe('initial');
});

it.skipIf(process.platform !== 'win32')('recovers interrupted Git audit without replay after reopening the original profile', async () => {
  const f = await fixture(), profile = await mkdtemp(join(tmpdir(), 'codryn-r4-audit-recovery-'));
  roots.push(profile);
  const openHost = () => createR3Infrastructure({ userDataPath: profile,
    runtimeFactory: () => async () => { throw new Error('Git recovery must not start an agent.'); } });
  let host = await openHost();
  try {
    const signal = AbortSignal.timeout(90_000);
    const project = await host.projects.open(f.root, signal);
    const view = await host.localGit.status(project.id, signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    const audit = new SqliteGitOperationAudit(host.resources.database, { next: () => randomUUID() });
    const queued = randomUUID(), started = randomUUID();
    await audit.queue({ projectId: project.id, requestId: queued, action: 'stage', snapshotId: view.snapshotId });
    await audit.queue({ projectId: project.id, requestId: started, action: 'commit', snapshotId: view.snapshotId });
    await audit.start(project.id, started);
    const head = f.git('rev-parse', 'HEAD'), status = f.git('status', '--porcelain');
    await host.shutdown(AbortSignal.timeout(30_000)); host.close();
    host = await openHost();
    const rows = host.resources.database.prepare('SELECT request_id,status FROM local_git_actions WHERE project_id=? ORDER BY rowid').all(project.id);
    expect(rows).toEqual([{ request_id: queued, status: 'rejected' }, { request_id: started, status: 'indeterminate' }]);
    expect(f.git('rev-parse', 'HEAD')).toBe(head);
    expect(f.git('status', '--porcelain')).toBe(status);
    expect(host.resources.database.prepare("SELECT json_extract(payload_json,'$.status') AS status FROM events WHERE event_type='git.operation' AND correlation_id=? ORDER BY sequence").all(started))
      .toEqual([{ status: 'queued' }, { status: 'started' }, { status: 'indeterminate' }]);
  } finally { await host.shutdown(AbortSignal.timeout(30_000)); host.close(); }
}, 120_000);

it.skipIf(process.platform !== 'win32')('preserves lock evidence when the publishing helper has an uncertain outcome', async () => {
  const f = await fixture(), profile = await mkdtemp(join(tmpdir(), 'codryn-r4-lock-uncertain-'));
  roots.push(profile);
  const host = await createR3Infrastructure({ userDataPath: profile,
    runtimeFactory: () => async () => { throw new Error('Git fixture must not start an agent.'); } });
  const fake = vi.spyOn(WindowsGitLocks.prototype, 'publish').mockImplementationOnce(async (_evidence, ownership) => {
    await ownership.lease.recordPrepared(await getCurrentProcessIdentity());
    throw new Error('R4_GIT_LOCK_UNAVAILABLE');
  });
  try {
    const signal = AbortSignal.timeout(90_000), project = await host.projects.open(f.root, signal);
    await writeFile(f.path, 'manual edit\n');
    const view = await host.localGit.status(project.id, signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    await expect(host.localGit.mutate(project.id, randomUUID(), 'stage', view.snapshotId, 'project/file.ts', signal)).rejects.toThrow();
    const coordination = new DatabaseSync(join(f.root, '.git', 'codryn', 'git-coordination.sqlite'), { readOnly: true });
    try {
      expect(coordination.prepare('SELECT count(*) AS n FROM git_resource_lock_evidence').get()).toEqual({ n: 2 });
      expect(coordination.prepare('SELECT phase FROM git_resource_owner').get()).toEqual({ phase: 'prepared' });
    } finally { coordination.close(); }
  } finally { fake.mockRestore(); await host.shutdown(AbortSignal.timeout(30_000)); host.close(); }
}, 120_000);

it.skipIf(process.platform !== 'win32').each(['indeterminate', 'exception'] as const)('preserves index files when protected staging cannot prove process termination (%s)', async failure => {
  const f = await fixture(), profile = await mkdtemp(join(tmpdir(), 'codryn-r4-stage-uncertain-'));
  roots.push(profile);
  const host = await createR3Infrastructure({ userDataPath: profile,
    runtimeFactory: () => async () => { throw new Error('Git fixture must not start an agent.'); } });
  const fake = vi.spyOn(WindowsGitMutationExecutor.prototype, 'run').mockImplementationOnce(async (_spec, lease) => {
    await lease.recordPrepared(await getCurrentProcessIdentity());
    if (failure === 'exception') throw new Error('test executor failure after preparation');
    return { status: 'indeterminate', exitCode: null, stdout: Buffer.alloc(0), stderr: Buffer.alloc(0),
      truncated: false, durationMs: 0, terminationConfirmed: false };
  });
  try {
    const signal = AbortSignal.timeout(90_000), project = await host.projects.open(f.root, signal);
    await writeFile(f.path, 'uncertain stage\n');
    const view = await host.localGit.status(project.id, signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    const requestId = randomUUID();
    await expect(host.localGit.mutate(project.id, requestId, 'stage', view.snapshotId, 'project/file.ts', signal))
      .rejects.toThrow('R4_GIT_MUTATION_INDETERMINATE');
    const names = await readdir(join(f.root, '.git'));
    expect(names).toContain('index.lock');
    expect(names).toContain('HEAD.lock');
    expect(names.some(name => name.startsWith('codryn-index-'))).toBe(true);
    const coordination = new DatabaseSync(join(f.root, '.git', 'codryn', 'git-coordination.sqlite'), { readOnly: true });
    try { expect(coordination.prepare('SELECT count(*) AS n FROM git_resource_lock_evidence').get()).toEqual({ n: 3 }); }
    finally { coordination.close(); }
    expect(host.resources.database.prepare('SELECT status FROM local_git_actions WHERE project_id=? AND request_id=?').get(project.id, requestId))
      .toEqual({ status: 'started' });
  } finally { fake.mockRestore(); await host.shutdown(AbortSignal.timeout(30_000)); host.close(); }
}, 120_000);

it.skipIf(process.platform !== 'win32')('stages and unstages through the protected Git path with audit', async () => {
  const f = await fixture(), profile = await mkdtemp(join(tmpdir(), 'codryn-r4-stage-protected-'));
  roots.push(profile);
  const host = await createR3Infrastructure({ userDataPath: profile,
    runtimeFactory: () => async () => { throw new Error('Git fixture must not start an agent.'); } });
  try {
    const signal = AbortSignal.timeout(120_000);
    const project = await host.projects.open(f.root, signal);
    await writeFile(f.path, 'protected stage\n');
    let view = await host.localGit.status(project.id, signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    const stageId = randomUUID();
    view = await host.localGit.mutate(project.id, stageId, 'stage', view.snapshotId, 'project/file.ts', signal);
    expect(f.git('diff', '--cached')).toContain('+protected stage');
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    const unstageId = randomUUID();
    await host.localGit.mutate(project.id, unstageId, 'unstage', view.snapshotId, 'project/file.ts', signal);
    expect(f.git('diff', '--cached')).toBe('');
    expect(await readFile(f.path, 'utf8')).toBe('protected stage\n');
    for (const id of [stageId, unstageId]) {
      expect(host.resources.database.prepare("SELECT json_extract(payload_json,'$.status') AS status FROM events WHERE event_type='git.operation' AND correlation_id=? ORDER BY sequence").all(id))
        .toEqual([{ status: 'queued' }, { status: 'started' }, { status: 'applied' }]);
    }
  } finally { await host.shutdown(AbortSignal.timeout(30_000)); host.close(); }
}, 150_000);

it.skipIf(process.platform !== 'win32')('blocks staging while another profile owns the shared Git resource', async () => {
  const f = await fixture(), profile = await mkdtemp(join(tmpdir(), 'codryn-r4-stage-owner-'));
  roots.push(profile);
  const host = await createR3Infrastructure({ userDataPath: profile,
    runtimeFactory: () => async () => { throw new Error('Git fixture must not start an agent.'); } });
  const entered = Promise.withResolvers<undefined>(), finish = Promise.withResolvers<undefined>();
  let owner: Promise<void> | undefined;
  try {
    const signal = AbortSignal.timeout(90_000);
    const project = await host.projects.open(f.root, signal);
    await writeFile(f.path, 'manual change\n');
    const view = await host.localGit.status(project.id, signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    const before = await readFile(join(f.root, '.git', 'index'));
    const resource = await resolveGitResource(join(f.root, '.git'));
    const coordinator = new GitResourceCoordinator({ profileId: 'independent-test-profile' });
    owner = coordinator.withExclusive(resource, randomUUID(), signal, async lease => {
      await lease.recordNotStarted(); entered.resolve(undefined); await finish.promise;
    });
    await Promise.race([entered.promise, owner.then(() => { throw new Error('Owner ended early.'); })]);
    await expect(host.localGit.mutate(project.id, randomUUID(), 'stage', view.snapshotId, 'project/file.ts', signal))
      .rejects.toThrow('R3_PROJECT_BUSY');
    expect(await readFile(join(f.root, '.git', 'index'))).toEqual(before);
    expect(await readFile(f.path, 'utf8')).toBe('manual change\n');
  } finally { finish.resolve(undefined); await owner; await host.shutdown(AbortSignal.timeout(30_000)); host.close(); }
}, 120_000);

it.skipIf(process.platform !== 'win32')('preserves commit evidence when reference publication termination is uncertain', async () => {
  const f = await fixture(), profile = await mkdtemp(join(tmpdir(), 'codryn-r4-commit-uncertain-'));
  roots.push(profile);
  const host = await createR3Infrastructure({ userDataPath: profile,
    runtimeFactory: () => async () => { throw new Error('Git fixture must not start an agent.'); } });
  const originalRun = WindowsGitMutationExecutor.prototype.run;
  let calls = 0;
  const fake = vi.spyOn(WindowsGitMutationExecutor.prototype, 'run').mockImplementation(async function(this: WindowsGitMutationExecutor, ...args) {
    calls++;
    if (calls < 3) return originalRun.apply(this, args);
    await args[1].recordPrepared(await getCurrentProcessIdentity());
    return { status: 'indeterminate', exitCode: null, stdout: Buffer.alloc(0), stderr: Buffer.alloc(0),
      truncated: false, durationMs: 0, terminationConfirmed: false };
  });
  try {
    const signal = AbortSignal.timeout(180_000), project = await host.projects.open(f.root, signal);
    await writeFile(f.path, 'reviewed content\n'); f.git('add', 'project/file.ts');
    const before = f.git('rev-parse', 'HEAD'), view = await host.localGit.status(project.id, signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    const requestId = randomUUID();
    await expect(host.localGit.mutate(project.id, requestId, 'commit', view.snapshotId, 'Blocked publication', signal))
      .rejects.toThrow('R4_GIT_MUTATION_INDETERMINATE');
    expect(calls).toBe(3);
    expect(f.git('rev-parse', 'HEAD')).toBe(before);
    const names = await readdir(join(f.root, '.git'));
    expect(names).toContain('index.lock'); expect(names).toContain('HEAD.lock');
    expect(names.some(name => name.startsWith('codryn-index-'))).toBe(true);
    expect(names.some(name => name.startsWith('codryn-ref-'))).toBe(true);
    const coordination = new DatabaseSync(join(f.root, '.git', 'codryn', 'git-coordination.sqlite'), { readOnly: true });
    try { expect(coordination.prepare('SELECT count(*) AS n FROM git_resource_lock_evidence').get()).toEqual({ n: 3 }); }
    finally { coordination.close(); }
    expect(host.resources.database.prepare('SELECT status FROM local_git_actions WHERE project_id=? AND request_id=?').get(project.id, requestId))
      .toEqual({ status: 'started' });
  } finally { fake.mockRestore(); await host.shutdown(AbortSignal.timeout(30_000)); host.close(); }
}, 210_000);

it.skipIf(process.platform !== 'win32')('commits the reviewed index through the protected Git path with audit', async () => {
  const f = await fixture(), profile = await mkdtemp(join(tmpdir(), 'codryn-r4-commit-protected-'));
  roots.push(profile);
  const host = await createR3Infrastructure({ userDataPath: profile,
    runtimeFactory: () => async () => { throw new Error('Git fixture must not start an agent.'); } });
  try {
    const signal = AbortSignal.timeout(180_000), project = await host.projects.open(f.root, signal);
    await writeFile(f.path, 'reviewed content\n');
    f.git('add', 'project/file.ts');
    await writeFile(f.path, 'later working content\n');
    const view = await host.localGit.status(project.id, signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    const requestId = randomUUID();
    await host.localGit.mutate(project.id, requestId, 'commit', view.snapshotId, 'Protected message', signal);
    expect(f.git('log', '-1', '--format=%s').trim()).toBe('Protected message');
    expect(f.git('show', 'HEAD:project/file.ts')).toBe('reviewed content\n');
    expect(await readFile(f.path, 'utf8')).toBe('later working content\n');
    expect((await readdir(join(f.root, '.git'))).some(name => name.startsWith('codryn-ref-'))).toBe(false);
    expect(host.resources.database.prepare("SELECT json_extract(payload_json,'$.status') AS status FROM events WHERE event_type='git.operation' AND correlation_id=? ORDER BY sequence").all(requestId))
      .toEqual([{ status: 'queued' }, { status: 'started' }, { status: 'applied' }]);
  } finally { await host.shutdown(AbortSignal.timeout(30_000)); host.close(); }
}, 210_000);

it.skipIf(process.platform !== 'win32')('blocks committing while another profile owns the shared Git resource', async () => {
  const f = await fixture(), profile = await mkdtemp(join(tmpdir(), 'codryn-r4-stage-owner-'));
  roots.push(profile);
  const host = await createR3Infrastructure({ userDataPath: profile,
    runtimeFactory: () => async () => { throw new Error('Git fixture must not start an agent.'); } });
  const entered = Promise.withResolvers<undefined>(), finish = Promise.withResolvers<undefined>();
  let owner: Promise<void> | undefined;
  try {
    const signal = AbortSignal.timeout(90_000);
    const project = await host.projects.open(f.root, signal);
    await writeFile(f.path, 'manual change\n');
    f.git('add', 'project/file.ts');
    const view = await host.localGit.status(project.id, signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    const before = await readFile(join(f.root, '.git', 'index'));
    const resource = await resolveGitResource(join(f.root, '.git'));
    const coordinator = new GitResourceCoordinator({ profileId: 'independent-test-profile' });
    owner = coordinator.withExclusive(resource, randomUUID(), signal, async lease => {
      await lease.recordNotStarted(); entered.resolve(undefined); await finish.promise;
    });
    await Promise.race([entered.promise, owner.then(() => { throw new Error('Owner ended early.'); })]);
    await expect(host.localGit.mutate(project.id, randomUUID(), 'commit', view.snapshotId, 'Should remain blocked', signal))
      .rejects.toThrow('R3_PROJECT_BUSY');
    expect(await readFile(join(f.root, '.git', 'index'))).toEqual(before);
    expect(await readFile(f.path, 'utf8')).toBe('manual change\n');
  } finally { finish.resolve(undefined); await owner; await host.shutdown(AbortSignal.timeout(30_000)); host.close(); }
}, 120_000);

it('blocks stage, unstage and commit when an earlier Git action needs recovery', async () => {
  const f = await fixture(), profile = await mkdtemp(join(tmpdir(), 'codryn-r4-git-recovery-'));
  roots.push(profile);
  const host = await createR3Infrastructure({ userDataPath: profile,
    runtimeFactory: () => async () => { throw new Error('Git fixture must not start an agent.'); } });
  try {
    const project = await host.projects.open(f.root, f.signal);
    await writeFile(f.path, 'staged value\n');
    f.git('add', 'project/file.ts');
    await writeFile(f.path, 'unstaged value\n');
    const view = await host.localGit.status(project.id, f.signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    const beforeHead = f.git('rev-parse', 'HEAD');
    const beforeIndex = f.git('diff', '--cached');
    const db = new DatabaseSync(join(profile, 'codryn.sqlite'));
    try {
      db.prepare('INSERT INTO local_git_actions VALUES(?,?,?,?,?,?)')
        .run(project.id, randomUUID(), 'stage', view.snapshotId, 'started', Date.now());
    } finally { db.close(); }
    for (const [action, value] of [['stage', 'project/file.ts'], ['unstage', 'project/file.ts'], ['commit', 'Blocked']] as const) {
      await expect(host.localGit.mutate(project.id, randomUUID(), action, view.snapshotId, value, f.signal))
        .rejects.toThrow('R3_RECOVERY_REQUIRED');
    }
    expect(f.git('rev-parse', 'HEAD')).toBe(beforeHead);
    expect(f.git('diff', '--cached')).toBe(beforeIndex);
    expect(await readFile(f.path, 'utf8')).toBe('unstaged value\n');
  } finally { await host.shutdown(AbortSignal.timeout(10000)); host.close(); }
}, 60_000);

it('admits only one of two concurrent Git mutations against the same reviewed worktree snapshot', async () => {
  const f=await fixture(),profile=await mkdtemp(join(tmpdir(),'codryn-r4-git-concurrent-'));
  roots.push(profile);
  const host=await createR3Infrastructure({userDataPath:profile,
    runtimeFactory:()=>async()=>{throw new Error('Git fixture must not start an agent.');}});
  try{
    const project=await host.projects.open(f.root,f.signal);
    await writeFile(f.path,'export const value = 2;\n');
    await writeFile(join(f.root,'project','second.ts'),'export const second = 3;\n');
    const paths=['project/file.ts','project/second.ts'];
    const view=await host.localGit.status(project.id,f.signal);
    if(!view.snapshotId)throw new Error('Missing snapshot.');
    const snapshotId=view.snapshotId;
    const outcomes=await Promise.allSettled(paths.map(path=>
      host.localGit.mutate(project.id,randomUUID(),'stage',snapshotId,path,f.signal)));
    expect(outcomes.filter(item=>item.status==='fulfilled')).toHaveLength(1);
    const refused=outcomes.find(item=>item.status==='rejected');
    expect(refused?.status==='rejected'&&refused.reason instanceof Error?refused.reason.message:'').toMatch(/^R3_(PROJECT_BUSY|STALE_VIEW)$/u);
    const accepted=outcomes.findIndex(item=>item.status==='fulfilled');
    expect(f.git('diff','--cached','--name-only','-z').split('\0').filter(Boolean)).toEqual([paths[accepted]]);
    expect(f.git('ls-files','--unmerged')).toBe('');
    expect(f.git('diff','--cached','--check')).toBe('');
    expect(await readFile(f.path,'utf8')).toBe('export const value = 2;\n');
    expect(await readFile(join(f.root,'project','second.ts'),'utf8')).toBe('export const second = 3;\n');
    expect(f.git('log','-1','--format=%s').trim()).toBe('initial');
  }finally{await host.shutdown(AbortSignal.timeout(10000));host.close();}
},60000);

it.skipIf(process.platform !== 'win32')('blocks a branch switch from a second profile while an agent uses the same worktree', async () => {
  const f = await fixture();
  f.git('switch', '-c', 'topic');
  await writeFile(f.path, 'export const value = 2;\n');
  f.git('add', 'project/file.ts');
  f.git('commit', '-m', 'Different content on topic');
  const topicHead = f.git('rev-parse', 'HEAD').trim();
  f.git('switch', 'main');

  const profiles = await mkdtemp(join(tmpdir(), 'codryn-r4-two-profiles-'));
  roots.push(profiles);
  const started = Promise.withResolvers<undefined>();
  const finish = Promise.withResolvers<undefined>();
  const profileA = join(profiles, 'a');
  const agentHost = await createR3Infrastructure({
    userDataPath: profileA,
    runtimeFactory: resources => async input => {
      const runtime = await createR2Infrastructure({
        userDataPath: profileA, projectRoot: f.root, database: resources.database,
        allowReadOnlyCompletion: true, onRunCreated: input.onRunCreated,
        model: {
          descriptor: r3ModelDescriptor('demo'),
          async *stream() {
            started.resolve(undefined);
            await finish.promise;
            yield { type: 'text_delta', text: 'Read-only answer' };
            yield { type: 'completed' };
          }
        }
      });
      return {
        execute: () => runtime.agentLoop.executeR2({
          requestId: input.request.requestId, projectRoot: f.root, task: input.request.task,
          maxSteps: input.request.maxSteps, contextReferences: []
        }, input.signal),
        close: () => runtime.close()
      };
    }
  });
  const panelHost = await createR3Infrastructure({
    userDataPath: join(profiles, 'b'),
    runtimeFactory: () => async () => { throw new Error('The panel should not launch an agent.'); }
  });
  try {
    const signal = AbortSignal.timeout(60_000);
    const agentProject = await agentHost.projects.open(f.root, signal);
    const panelProject = await panelHost.projects.open(f.root, signal);
    const chat = await agentHost.chats.create(agentProject.id, 'Active worktree');
    const accepted = await agentHost.manager.submit({
      requestId: randomUUID(), chatId: chat.id, task: 'Explain the project', maxSteps: 16, mode: 'demo'
    });
    const job = agentHost.manager.wait(accepted.jobId);
    await Promise.race([started.promise, job.then(result => { throw new Error('Agent stopped before reaching the model: ' + result.failure?.code); })]);
    const readState = async () => ({
      branch: f.git('symbolic-ref', 'HEAD').trim(),
      head: f.git('rev-parse', 'HEAD').trim(),
      index: createHash('sha256').update(await readFile(join(f.root, '.git', 'index'))).digest('hex'),
      file: await readFile(f.path, 'utf8')
    });
    const before = await readState();
    const view = await panelHost.localGit.status(panelProject.id, signal);
    expect(view.canSwitch).toBe(true);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    const statuses = (requestId: string) => panelHost.resources.database.prepare(
      "SELECT json_extract(payload_json,'$.status') AS status FROM events WHERE event_type='git.operation' AND correlation_id=? ORDER BY rowid"
    ).all(requestId).map(row => row.status);
    const refusedId = randomUUID();
    const failure = await panelHost.localGit.mutate(panelProject.id, refusedId, 'switch', view.snapshotId, 'topic', signal)
      .then(() => null, (error: unknown) => error instanceof Error ? error.message : 'unknown');
    expect({ failure, ...await readState() }).toEqual({ failure: 'R3_PROJECT_BUSY', ...before });
    expect(statuses(refusedId)).toEqual(['queued', 'rejected']);

    finish.resolve(undefined);
    expect((await job).result?.status).toBe('completed');
    const fresh = await panelHost.localGit.status(panelProject.id, signal);
    if (!fresh.snapshotId) throw new Error('Missing fresh snapshot.');
    const appliedId = randomUUID();
    await panelHost.localGit.mutate(panelProject.id, appliedId, 'switch', fresh.snapshotId, 'topic', signal);
    expect(await readState()).toMatchObject({ branch: 'refs/heads/topic', head: topicHead, file: 'export const value = 2;\n' });
    expect(statuses(appliedId)).toEqual(['queued', 'started', 'applied']);

    const reviewed = await panelHost.localGit.status(panelProject.id, signal);
    if (!reviewed.snapshotId) throw new Error('Missing reviewed snapshot.');
    await writeFile(f.path, 'manual edit after review\n');
    const withManualEdit = await readState();
    const staleId = randomUUID();
    await expect(panelHost.localGit.mutate(panelProject.id, staleId, 'switch', reviewed.snapshotId, 'main', signal))
      .rejects.toThrow('R3_STALE_VIEW');
    expect(await readState()).toEqual(withManualEdit);
    expect(statuses(staleId)).toEqual(['queued', 'rejected']);
  } finally {
    finish.resolve(undefined);
    await Promise.all([agentHost.shutdown(AbortSignal.timeout(15_000)), panelHost.shutdown(AbortSignal.timeout(15_000))]);
    agentHost.close();
    panelHost.close();
  }
}, 75_000);

it.skipIf(process.platform !== 'win32')('rechecks the reviewed worktree immediately before a prepared checkout may start', async () => {
  const f = await fixture();
  f.git('branch', 'topic');
  const local = new LocalGitOperations(f.root);
  const view = await local.read(f.signal);
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  const originalIndex = await readFile(join(f.root, '.git', 'index'));
  const note = join(f.root, 'manual.txt');
  const run = WindowsGitMutationExecutor.prototype.run;
  const concurrentEdit = vi.spyOn(WindowsGitMutationExecutor.prototype, 'run').mockImplementationOnce(async function(this: WindowsGitMutationExecutor, ...args) {
    await writeFile(note, 'manual edit during native preparation\n');
    return run.apply(this, args);
  });
  try {
    await expect(local.switchBranch(view.snapshotId, 'topic', f.signal)).rejects.toThrow('R3_STALE_VIEW');
    expect(f.git('symbolic-ref', 'HEAD').trim()).toBe('refs/heads/main');
    expect(await readFile(note, 'utf8')).toBe('manual edit during native preparation\n');
    expect(await readFile(join(f.root, '.git', 'index'))).toEqual(originalIndex);
  } finally { concurrentEdit.mockRestore(); }
}, 55_000);


it.skipIf(process.platform !== 'win32').each(['owned', 'replaced'] as const)('handles a %s journaled temporary index before a new stage', async disposition => {
  const f = await fixture(), signal = AbortSignal.timeout(120_000);
  const gitDir = await realpath(join(f.root, '.git'));
  const resource = await resolveGitResource(gitDir);
  const details = await stat(gitDir, { bigint: true });
  const worktreeId = { gitDir, identity: details.dev.toString(16) + ':' + details.ino.toString(16) };
  const coordinator = new GitResourceCoordinator({ profileId: 'old-index-owner' });
  const previous = await coordinator.withExclusive(resource, randomUUID(), signal, async lease => {
    const item = await new WindowsGitLocks().prepareIndex(gitDir, { resource, lease });
    assertActiveGitIndexLease(lease, resource, gitDir);
    await lease.rememberIndex(item);
    return item;
  }, { kind: 'index-only', worktreeId });
  if (disposition === 'replaced') {
    await rename(join(gitDir, previous.name), join(gitDir, previous.name + '.old'));
    await writeFile(join(gitDir, previous.name), 'foreign file');
  }
  await writeFile(f.path, 'new stage after recovery\n');
  const local = new LocalGitOperations(f.root), view = await local.read(signal);
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  if (disposition === 'owned') {
    await local.stage(view.snapshotId, 'project/file.ts', 'stage', signal);
    await expect(readFile(join(gitDir, previous.name))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(f.git('diff', '--cached')).toContain('+new stage after recovery');
  } else {
    await expect(local.stage(view.snapshotId, 'project/file.ts', 'stage', signal)).rejects.toThrow('R3_RECOVERY_REQUIRED');
    expect(await readFile(join(gitDir, previous.name), 'utf8')).toBe('foreign file');
    expect(f.git('diff', '--cached')).toBe('');
  }
}, 150_000);


it.skipIf(process.platform !== 'win32')('recovers a journaled index after the owning host is killed', async () => {
  const f = await fixture(), signal = AbortSignal.timeout(120_000);
  const gitDir = await realpath(join(f.root, '.git'));
  const coordinatorUrl = pathToFileURL(resolve('backend/infrastructure/src/git/git-resource-coordinator.ts')).href;
  const locksUrl = pathToFileURL(resolve('backend/infrastructure/src/git/windows-git-locks.ts')).href;
  const loaderUrl = pathToFileURL(resolve('apps/cli/src/typescript-resolution-loader.mjs')).href;
  const code = `import { stat } from 'node:fs/promises';
    import { GitResourceCoordinator, resolveGitResource } from ${JSON.stringify(coordinatorUrl)};
    import { WindowsGitLocks } from ${JSON.stringify(locksUrl)};
    const gitDir = process.argv[1];
    const resource = await resolveGitResource(gitDir);
    const details = await stat(gitDir, { bigint: true });
    const worktreeId = { gitDir, identity: details.dev.toString(16) + ':' + details.ino.toString(16) };
    const coordinator = new GitResourceCoordinator({ profileId: 'crashed-index-owner' });
    await coordinator.withExclusive(resource, 'crashed-index-operation', AbortSignal.timeout(60000), async lease => {
      const item = await new WindowsGitLocks().prepareIndex(gitDir, { resource, lease });
      await lease.rememberIndex(item);
      process.stdout.write('READY ' + item.name + '\\n');
      await new Promise(resolve => process.stdin.once('data', resolve));
    }, { kind: 'index-only', worktreeId });`;
  const owner = spawn(process.execPath, ['--no-warnings', '--experimental-loader', loaderUrl,
    '--experimental-transform-types', '--input-type=module', '-e', code, gitDir],
  { cwd: resolve('.'), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  let output = '', errors = '';
  owner.stderr.setEncoding('utf8'); owner.stderr.on('data', chunk => { errors += chunk; });
  try {
    const name = await Promise.race([new Promise<string>((resolveReady, reject) => {
      owner.stdout.setEncoding('utf8');
      owner.stdout.on('data', chunk => {
        output += chunk;
        const match = /READY (codryn-index-[a-f0-9-]{36})/u.exec(output);
        if (match?.[1]) resolveReady(match[1]);
      });
      owner.once('error', reject);
      owner.once('exit', code => reject(new Error(`owner exited before ready: ${code}; ${errors}`)));
    }), new Promise<never>((_, reject) => setTimeout(() => reject(new Error('owner readiness timed out')), 30_000))]);
    const resource = await resolveGitResource(gitDir);
    const details = await stat(gitDir, { bigint: true });
    const worktreeId = { gitDir, identity: details.dev.toString(16) + ':' + details.ino.toString(16) };
    const contender = new GitResourceCoordinator({ profileId: 'index-recovery-contender' });
    await expect(contender.withExclusive(resource, 'must-wait-for-owner', signal, async lease => {
      await lease.recordNotStarted();
    }, { kind: 'index-only', worktreeId })).rejects.toThrow('R3_PROJECT_BUSY');
    const exited = once(owner, 'exit');
    expect(owner.kill()).toBe(true);
    await exited;
    await writeFile(f.path, 'stage after killed owner\n');
    const local = new LocalGitOperations(f.root), view = await local.read(signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    await local.stage(view.snapshotId, 'project/file.ts', 'stage', signal);
    await expect(readFile(join(gitDir, name))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(f.git('diff', '--cached')).toContain('+stage after killed owner');
  } finally {
    if (owner.exitCode === null && owner.signalCode === null) { owner.kill(); await once(owner, 'exit'); }
  }
}, 150_000);


it.skipIf(process.platform !== 'win32')('journals the temporary index before staging in a new repository', async () => {
  const f = await fixture(false), profile = await mkdtemp(join(tmpdir(), 'codryn-r4-new-index-'));
  roots.push(profile);
  const host = await createR3Infrastructure({ userDataPath: profile,
    runtimeFactory: () => async () => { throw new Error('Git fixture must not start an agent.'); } });
  const fake = vi.spyOn(WindowsGitMutationExecutor.prototype, 'run').mockImplementationOnce(async (_spec, lease) => {
    await lease.recordPrepared(await getCurrentProcessIdentity());
    return { status: 'indeterminate', exitCode: null, stdout: Buffer.alloc(0), stderr: Buffer.alloc(0),
      truncated: false, durationMs: 0, terminationConfirmed: false };
  });
  try {
    const signal = AbortSignal.timeout(120_000), project = await host.projects.open(f.root, signal);
    const view = await host.localGit.status(project.id, signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    await expect(host.localGit.mutate(project.id, randomUUID(), 'stage', view.snapshotId, 'project/file.ts', signal))
      .rejects.toThrow('R4_GIT_MUTATION_INDETERMINATE');
    const coordination = new DatabaseSync(join(f.root, '.git', 'codryn', 'git-coordination.sqlite'), { readOnly: true });
    try { expect(coordination.prepare('SELECT count(*) AS n FROM git_resource_lock_evidence').get()).toEqual({ n: 3 }); }
    finally { coordination.close(); }
    const names = await readdir(join(f.root, '.git'));
    expect(names.some(name => name.startsWith('codryn-index-'))).toBe(true);
  } finally { fake.mockRestore(); await host.shutdown(AbortSignal.timeout(30_000)); host.close(); }
}, 150_000);


it.skipIf(process.platform !== 'win32').each(['sha1', 'sha256'] as const)('stages the first file with a journaled %s index', async format => {
  const f = await fixture(false, format), signal = AbortSignal.timeout(120_000);
  const local = new LocalGitOperations(f.root), view = await local.read(signal);
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  await local.stage(view.snapshotId, 'project/file.ts', 'stage', signal);
  expect(f.git('diff', '--cached')).toContain('+export const value = 1;');
  const coordination = new DatabaseSync(join(f.root, '.git', 'codryn', 'git-coordination.sqlite'), { readOnly: true });
  try { expect(coordination.prepare('SELECT count(*) AS n FROM git_resource_lock_evidence').get()).toEqual({ n: 0 }); }
  finally { coordination.close(); }
}, 150_000);


it.skipIf(process.platform !== 'win32')('write-tree refuses to run while the temporary index lock is held', async () => {
  const f = await fixture(), gitDir = join(f.root, '.git');
  await writeFile(f.path, 'staged fixture\n');
  f.git('add', 'project/file.ts');
  const index = join(gitDir, `codryn-index-${randomUUID()}`);
  await copyFile(join(gitDir, 'index'), index);
  const before = await stat(index, { bigint: true });
  await writeFile(index + '.lock', 'owned lock', { flag: 'wx' });
  expect(() => execFileSync('git', ['write-tree'], { cwd: f.root, windowsHide: true, timeout: 15_000,
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...gitFixtureEnvironment(), GIT_INDEX_FILE: index, GIT_OPTIONAL_LOCKS: '0' } })).toThrow();
  const after = await stat(index, { bigint: true });
  expect(after.ino).toBe(before.ino);
  expect(await readFile(index + '.lock', 'utf8')).toBe('owned lock');
}, 40_000);


it.skipIf(process.platform !== 'win32')('refuses to update the current branch while HEAD lock is held', async () => {
  const f = await fixture(), lock = join(f.root, '.git', 'HEAD.lock');
  const before = f.git('rev-parse', 'HEAD').trim();
  const tree = f.git('rev-parse', 'HEAD^{tree}').trim();
  const commit = f.git('commit-tree', tree, '-p', before, '-m', 'update fixture').trim();
  await writeFile(lock, 'existing lock', { flag: 'wx' });
  expect(() => execFileSync('git', ['update-ref', '--no-deref', '-m', 'commit: Codryn', 'refs/heads/main', commit, before],
    { cwd: f.root, windowsHide: true, timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'], env: gitFixtureEnvironment() })).toThrow();
  expect(f.git('rev-parse', 'HEAD').trim()).toBe(before);
  expect(await readFile(lock, 'utf8')).toBe('existing lock');
}, 40_000);


it.skipIf(process.platform !== 'win32').each(['owned', 'replaced'] as const)('handles %s commit metadata before the next commit', async disposition => {
  const f = await fixture(), signal = AbortSignal.timeout(120_000);
  const gitDir = await realpath(join(f.root, '.git'));
  const resource = await resolveGitResource(gitDir);
  const details = await stat(gitDir, { bigint: true });
  const worktreeId = { gitDir, identity: details.dev.toString(16) + ':' + details.ino.toString(16) };
  const coordinator = new GitResourceCoordinator({ profileId: 'old-ref-owner' });
  const previous = await coordinator.withExclusive(resource, randomUUID(), signal, async lease => {
    const item = await new WindowsGitLocks().prepareRef(gitDir, 'a'.repeat(40), { resource, lease });
    assertActiveGitCommitLease(lease, resource, gitDir);
    await lease.rememberRef(item);
    return item;
  }, { kind: 'commit', worktreeId });
  const directory = join(gitDir, previous.name);
  if (disposition === 'replaced') {
    await rename(directory, directory + '.old');
    await mkdir(directory);
    await writeFile(join(directory, 'foreign'), 'keep');
  }
  await writeFile(f.path, 'next commit\n'); f.git('add', 'project/file.ts');
  const before = f.git('rev-parse', 'HEAD'), local = new LocalGitOperations(f.root), view = await local.read(signal);
  if (!view.snapshotId) throw new Error('Missing snapshot.');
  const fake = vi.spyOn(WindowsGitMutationExecutor.prototype, 'run').mockImplementation(async (_spec, lease) => {
    await lease.recordNotStarted();
    return { status: 'unsupported', exitCode: null, stdout: Buffer.alloc(0), stderr: Buffer.alloc(0),
      truncated: false, durationMs: 0, terminationConfirmed: true, notStarted: true };
  });
  try {
    await expect(local.commit(view.snapshotId, 'not published', signal)).rejects.toThrow(
      disposition === 'owned' ? 'R4_GIT_MUTATION_UNSUPPORTED' : 'R3_RECOVERY_REQUIRED');
    if (disposition === 'owned') {
      await expect(stat(directory)).rejects.toMatchObject({ code: 'ENOENT' });
      expect(fake).toHaveBeenCalled();
    } else {
      expect(await readFile(join(directory, 'foreign'), 'utf8')).toBe('keep');
      expect(fake).not.toHaveBeenCalled();
    }
    expect(f.git('rev-parse', 'HEAD')).toBe(before);
  } finally { fake.mockRestore(); }
}, 150_000);


it.skipIf(process.platform !== 'win32')('recovers commit metadata after its owning host is killed', async () => {
  const f = await fixture(), signal = AbortSignal.timeout(150_000);
  await writeFile(f.path, 'next commit after crash\n'); f.git('add', 'project/file.ts');
  const gitDir = await realpath(join(f.root, '.git'));
  const coordinatorUrl = pathToFileURL(resolve('backend/infrastructure/src/git/git-resource-coordinator.ts')).href;
  const locksUrl = pathToFileURL(resolve('backend/infrastructure/src/git/windows-git-locks.ts')).href;
  const loaderUrl = pathToFileURL(resolve('apps/cli/src/typescript-resolution-loader.mjs')).href;
  const code = `import { stat } from 'node:fs/promises';
    import { GitResourceCoordinator, resolveGitResource } from ${JSON.stringify(coordinatorUrl)};
    import { WindowsGitLocks } from ${JSON.stringify(locksUrl)};
    const gitDir = process.argv[1], resource = await resolveGitResource(gitDir);
    const details = await stat(gitDir, { bigint: true });
    const worktreeId = { gitDir, identity: details.dev.toString(16) + ':' + details.ino.toString(16) };
    const coordinator = new GitResourceCoordinator({ profileId: 'crashed-ref-owner' });
    await coordinator.withExclusive(resource, 'crashed-ref-operation', AbortSignal.timeout(90000), async lease => {
      const item = await new WindowsGitLocks().prepareRef(gitDir, 'a'.repeat(40), { resource, lease });
      await lease.rememberRef(item);
      process.stdout.write('READY ' + item.name + '\\n');
      await new Promise(resolve => process.stdin.once('data', resolve));
    }, { kind: 'commit', worktreeId });`;
  const owner = spawn(process.execPath, ['--no-warnings', '--experimental-loader', loaderUrl,
    '--experimental-transform-types', '--input-type=module', '-e', code, gitDir],
  { cwd: resolve('.'), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  let output = '', errors = '';
  owner.stderr.setEncoding('utf8'); owner.stderr.on('data', chunk => { errors += chunk; });
  try {
    const name = await Promise.race([new Promise<string>((resolveReady, reject) => {
      owner.stdout.setEncoding('utf8');
      owner.stdout.on('data', chunk => {
        output += chunk;
        const match = /READY (codryn-ref-[a-f0-9-]{36})/u.exec(output);
        if (match?.[1]) resolveReady(match[1]);
      });
      owner.once('error', reject);
      owner.once('exit', code => reject(new Error(`owner exited before ready: ${code}; ${errors}`)));
    }), new Promise<never>((_, reject) => setTimeout(() => reject(new Error('owner readiness timed out')), 60_000))]);
    const exited = once(owner, 'exit');
    expect(owner.kill()).toBe(true);
    await exited;
    const before = f.git('rev-parse', 'HEAD'), local = new LocalGitOperations(f.root), view = await local.read(signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    const fake = vi.spyOn(WindowsGitMutationExecutor.prototype, 'run').mockImplementation(async (_spec, lease) => {
      await lease.recordNotStarted();
      return { status: 'unsupported', exitCode: null, stdout: Buffer.alloc(0), stderr: Buffer.alloc(0),
        truncated: false, durationMs: 0, terminationConfirmed: true, notStarted: true };
    });
    try {
      await expect(local.commit(view.snapshotId, 'not replayed', signal)).rejects.toThrow('R4_GIT_MUTATION_UNSUPPORTED');
      await expect(stat(join(gitDir, name))).rejects.toMatchObject({ code: 'ENOENT' });
      expect(f.git('rev-parse', 'HEAD')).toBe(before);
    } finally { fake.mockRestore(); }
  } finally {
    if (owner.exitCode === null && owner.signalCode === null) { owner.kill(); await once(owner, 'exit'); }
  }
}, 180_000);


it.skipIf(process.platform !== 'win32')('recovers common commit metadata from a linked worktree', async () => {
  const f = await fixture(), signal = AbortSignal.timeout(120_000);
  const parent = await mkdtemp(join(tmpdir(), 'codryn-r4-linked-ref-')); roots.push(parent);
  const linked = join(parent, 'linked');
  f.git('worktree', 'add', '-b', 'linked-ref-recovery', linked, 'HEAD');
  const commonDir = await realpath(join(f.root, '.git'));
  const linkedDir = await realpath(f.git('-C', linked, 'rev-parse', '--absolute-git-dir').trim());
  const resource = await resolveGitResource(commonDir);
  await writeFile(join(commonDir, 'HEAD.lock'), 'foreign lock', { flag: 'wx' });
  const identity = async (gitDir: string) => {
    const info = await stat(gitDir, { bigint: true });
    return { gitDir, identity: info.dev.toString(16) + ':' + info.ino.toString(16) };
  };
  const coordinator = new GitResourceCoordinator({ profileId: 'ref-source' }), locks = new WindowsGitLocks();
  const [originalLock] = await locks.prepare(commonDir, ['index.lock']);
  if (!originalLock) throw new Error('Missing lock evidence.');
  const saved = await coordinator.withExclusive(resource, randomUUID(), signal, async lease => {
    const evidence = await locks.prepareRef(commonDir, 'a'.repeat(40), { resource, lease });
    assertActiveGitCommitLease(lease, resource, commonDir);
    await lease.rememberRef(evidence);
    await lease.rememberLock(originalLock);
    return evidence;
  }, { kind: 'commit', worktreeId: await identity(commonDir) });
  const other = new GitResourceCoordinator({ profileId: 'ref-linked' });
  await other.withExclusive(resource, randomUUID(), signal, async lease => {
    assertActiveGitCommitLease(lease, resource, commonDir);
    await lease.recordNotStarted();
    expect(await lease.pendingRefs()).toEqual([saved]);
    expect(await lease.pendingLocks()).toEqual([]);
    expect(await locks.cleanupRef(saved, { resource, lease })).toBe('removed');
    await lease.forgetRef(saved.name);
  }, { kind: 'commit', worktreeId: await identity(linkedDir) });
  await expect(stat(join(commonDir, saved.name))).rejects.toMatchObject({ code: 'ENOENT' });
  expect(await readFile(join(commonDir, 'HEAD.lock'), 'utf8')).toBe('foreign lock');
  const coordination = new DatabaseSync(join(commonDir, 'codryn', 'git-coordination.sqlite'), { readOnly: true });
  try { expect(coordination.prepare('SELECT token FROM git_resource_lock_evidence').all()).toEqual([{ token: originalLock.token }]); }
  finally { coordination.close(); }
}, 150_000);


it.skipIf(process.platform !== 'win32')('recovers published commit metadata from a linked worktree after host death', async () => {
  const f = await fixture(), signal = AbortSignal.timeout(240_000);
  const parent = await mkdtemp(join(tmpdir(), 'codryn-r4-linked-crash-')); roots.push(parent);
  const linked = join(parent, 'linked'), profile = join(parent, 'profile'), requestId = randomUUID();
  await mkdir(profile);
  f.git('worktree', 'add', '-b', 'linked-crash-recovery', linked, 'HEAD');
  const gitDir = await realpath(join(f.root, '.git'));
  const headBefore = f.git('rev-parse', 'HEAD').trim();
  await writeFile(f.path, 'committed before crash\n'); f.git('add', 'project/file.ts');
  const hostUrl = pathToFileURL(resolve('backend/infrastructure/src/create-r3-infrastructure.ts')).href;
  const locksUrl = pathToFileURL(resolve('backend/infrastructure/src/git/windows-git-locks.ts')).href;
  const loaderUrl = pathToFileURL(resolve('apps/cli/src/typescript-resolution-loader.mjs')).href;
  const code = `import { createR3Infrastructure } from ${JSON.stringify(hostUrl)};
    import { WindowsGitLocks } from ${JSON.stringify(locksUrl)};
    WindowsGitLocks.prototype.cleanupRef = async function(item) {
      process.stdout.write('PUBLISHED ' + item.name + '\\n');
      await new Promise(resolve => process.stdin.once('data', resolve));
      throw new Error('test_should_have_terminated');
    };
    const host = await createR3Infrastructure({ userDataPath: process.argv[2],
      runtimeFactory: () => async () => { throw new Error('unexpected_agent'); } });
    const signal = AbortSignal.timeout(210000), project = await host.projects.open(process.argv[1], signal);
    const view = await host.localGit.status(project.id, signal);
    if (!view.snapshotId) throw new Error('snapshot_missing');
    await host.localGit.mutate(project.id, process.argv[3], 'commit', view.snapshotId, 'published before crash', signal);`;
  const owner = spawn(process.execPath, ['--no-warnings', '--experimental-loader', loaderUrl,
    '--experimental-transform-types', '--input-type=module', '-e', code, f.root, profile, requestId],
  { cwd: resolve('.'), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  let output = '', errors = '';
  owner.stderr.setEncoding('utf8'); owner.stderr.on('data', chunk => { errors += chunk; });
  try {
    const name = await Promise.race([new Promise<string>((resolveReady, reject) => {
      owner.stdout.setEncoding('utf8');
      owner.stdout.on('data', chunk => {
        output += chunk;
        const match = /PUBLISHED (codryn-ref-[a-f0-9-]{36})/u.exec(output);
        if (match?.[1]) resolveReady(match[1]);
      });
      owner.once('error', reject);
      owner.once('exit', code => reject(new Error(`owner exited before publication: ${code}; ${errors}`)));
    }), new Promise<never>((_, reject) => setTimeout(() => reject(new Error('publication timed out')), 180_000))]);
    const committed = f.git('rev-parse', 'HEAD').trim();
    expect(committed).not.toBe(headBefore);
    expect(f.git('log', '-1', '--format=%s').trim()).toBe('published before crash');
    const exited = once(owner, 'exit'); expect(owner.kill()).toBe(true); await exited;
    await writeFile(join(linked, 'project', 'file.ts'), 'linked change\n');
    f.git('-C', linked, 'add', 'project/file.ts');
    const local = new LocalGitOperations(linked), view = await local.read(signal);
    if (!view.snapshotId) throw new Error('Missing snapshot.');
    const fake = vi.spyOn(WindowsGitMutationExecutor.prototype, 'run').mockImplementation(async (_spec, lease) => {
      await lease.recordNotStarted();
      return { status: 'unsupported', exitCode: null, stdout: Buffer.alloc(0), stderr: Buffer.alloc(0),
        truncated: false, durationMs: 0, terminationConfirmed: true, notStarted: true };
    });
    try {
      await expect(local.commit(view.snapshotId, 'not replayed', signal, {
        coordinator: new GitResourceCoordinator({ profileId: 'linked-recovery' }), requestId: randomUUID(),
        start: async () => undefined, finish: async () => undefined
      })).rejects.toThrow('R4_GIT_MUTATION_UNSUPPORTED');
      await expect(stat(join(gitDir, name))).rejects.toMatchObject({ code: 'ENOENT' });
      expect(f.git('rev-parse', 'HEAD').trim()).toBe(committed);
      expect(f.git('-C', linked, 'rev-parse', 'HEAD').trim()).toBe(headBefore);
    } finally { fake.mockRestore(); }
    const restored = await createR3Infrastructure({ userDataPath: profile,
      runtimeFactory: () => async () => { throw new Error('Git recovery must not start an agent.'); } });
    try {
      expect(restored.resources.database.prepare('SELECT status FROM local_git_actions WHERE request_id=?').get(requestId))
        .toEqual({ status: 'indeterminate' });
      expect(restored.resources.database.prepare("SELECT json_extract(payload_json,'$.status') AS status FROM events WHERE event_type='git.operation' AND correlation_id=? ORDER BY sequence").all(requestId))
        .toEqual([{ status: 'queued' }, { status: 'started' }, { status: 'indeterminate' }]);
      expect(restored.resources.database.prepare('SELECT count(*) AS n FROM workspace_mutations WHERE mutation_id=?').get(requestId))
        .toEqual({ n: 1 });
      expect(f.git('rev-parse', 'HEAD').trim()).toBe(committed);
    } finally { await restored.shutdown(AbortSignal.timeout(30_000)); restored.close(); }
  } finally {
    if (owner.exitCode === null && owner.signalCode === null) { owner.kill(); await once(owner, 'exit'); }
  }
}, 270_000);
