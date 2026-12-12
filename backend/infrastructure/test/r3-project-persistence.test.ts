import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { R3ProjectService } from '@codryn/core';
import { gitFixtureEnvironment } from '@codryn/test-support';
import { afterEach, expect, it } from 'vitest';
import { migrations, openR0Database, runMigrations, SqliteWorkspaceStore } from '../src/index.js';
import { ProjectGitState } from '../src/git/project-git-state.js';
import { SqliteDesktopProjectStore } from '../src/persistence/sqlite-desktop-project-store.js';

const now = '2026-10-11T10:00:00Z';
const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

it('retains the mode at opening independently of later live Git inspections', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'codryn-r3-open-mode-')));
  roots.push(root);
  const worktree = join(root, 'worktree');
  const projectRoot = join(worktree, 'project');
  await mkdir(projectRoot, { recursive: true });
  execFileSync('git', ['init', '-b', 'main'], {
    cwd: worktree, windowsHide: true, timeout: 5000, env: gitFixtureEnvironment(), stdio: 'ignore'
  });
  const database = openR0Database(join(root, 'codryn.sqlite'));
  try {
    runMigrations(database, now);
    const workspace = new SqliteWorkspaceStore(database);
    const service = new R3ProjectService({
      store: new SqliteDesktopProjectStore(database, { now: () => now }),
      ids: { next: randomUUID },
      canonicalizeRoot: async (path) => {
        const canonical = await realpath(path);
        return { root: canonical, identity: canonical };
      },
      openWorkspace: async (identity, id) => workspace.open(identity, id),
      inspectGit: (path, signal) => new ProjectGitState(path).inspect(signal)
    });
    const first = await service.open(projectRoot, AbortSignal.timeout(10_000));
    expect(first.mode).toBe('git');
    const storedMode = () => database.prepare(
      'SELECT last_opened_git_mode FROM desktop_projects WHERE project_id=?'
    ).get(first.id)?.last_opened_git_mode;
    expect(storedMode()).toBe('git');

    await rename(join(worktree, '.git'), join(root, 'detached-metadata'));
    expect(await service.get(first.id)).toMatchObject({ mode: 'non-git', available: true });
    expect(await service.list()).toMatchObject([{ mode: 'non-git', available: true }]);
    expect(storedMode()).toBe('git');
    expect(await service.open(projectRoot, AbortSignal.timeout(10_000))).toMatchObject({
      id: first.id, mode: 'non-git'
    });
    expect(storedMode()).toBe('non-git');
  } finally {
    database.close();
  }
});

it('migrates existing projects without fabricating a mode at opening', async () => {
  const root = await mkdtemp(join(tmpdir(), 'codryn-r3-legacy-open-mode-'));
  roots.push(root);
  const database = openR0Database(join(root, 'codryn.sqlite'));
  try {
    for (const migration of migrations.filter(({ version }) => version <= 16)) {
      database.exec(migration.sql);
      database.prepare('INSERT INTO schema_migrations VALUES(?,?,?,?)')
        .run(migration.version, migration.name, migration.checksum, now);
    }
    const projectId = new SqliteWorkspaceStore(database).open('legacy-root', randomUUID());
    database.prepare('INSERT INTO desktop_projects (project_id, root, display_name, created_at) VALUES(?,?,?,?)')
      .run(projectId, 'legacy-root', 'Legacy project', now);

    runMigrations(database, now);

    expect(database.prepare('SELECT * FROM desktop_projects WHERE project_id=?').get(projectId)).toMatchObject({
      display_name: 'Legacy project', last_opened_git_mode: null
    });
  } finally {
    database.close();
  }
});
