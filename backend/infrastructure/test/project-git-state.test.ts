import { execFile } from 'node:child_process';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createR2Project, gitFixtureEnvironment } from '@codryn/test-support';
import { ProjectGitState } from '../src/git/project-git-state.js';
import { promisify } from 'node:util';
import * as commands from '../src/git/local-git-command.js';

const execFileAsync = promisify(execFile);

describe('ProjectGitState', () => {
  it('rejects repeated index changes across status reads without overwriting the external index', async () => {
    const fixture = await createR2Project('git');
    const run = commands.runLocalGit;
    let changes = 0;
    const spy = vi.spyOn(commands, 'runLocalGit').mockImplementation(async (...args) => {
      const output = await run(...args);
      if (args[2][0] === 'status') {
        await writeFile(join(fixture.root, 'README.md'), `External ${++changes}\n`);
        await execFileAsync('git', ['add', 'README.md'], { cwd: fixture.root, env: gitFixtureEnvironment(), timeout: 5000, windowsHide: true });
      }
      return output;
    });
    try {
      await expect(new ProjectGitState(fixture.root).inspect(AbortSignal.timeout(20000)))
        .rejects.toThrow('R2_GIT_SNAPSHOT_UNSTABLE');
      expect(changes).toBe(2);
      expect((await execFileAsync('git', ['show', ':README.md'], { cwd: fixture.root, env: gitFixtureEnvironment(), timeout: 5000, windowsHide: true })).stdout)
        .toBe('External 2\n');
    } finally { spy.mockRestore(); await fixture.close(); }
  }, 30000);
  it('observes a dirty repository without changing its index', async () => {
    const fixture = await createR2Project('git');
    try {
      const indexPath = join(fixture.root, '.git', 'index');
      await writeFile(join(fixture.root, 'README.md'), '# staged change\n', 'utf8');
      await execFileAsync('git', ['add', 'README.md'], { cwd: fixture.root, env: gitFixtureEnvironment(), shell: false, timeout: 5000, windowsHide: true });
      const stagedIndex = await readFile(indexPath);
      await writeFile(join(fixture.root, 'README.md'), '# unstaged change\n', 'utf8');

      const git = new ProjectGitState(fixture.root);
      const first = await git.inspect(new AbortController().signal);
      await writeFile(join(fixture.root, 'README.md'), '# second unstaged change\n', 'utf8');
      const next = await git.inspect(new AbortController().signal);

      expect(first.mode).toBe('git');
      expect(next.mode).toBe('git');
      if (first.mode !== 'git' || next.mode !== 'git') throw new Error('Expected Git baselines');
      expect(first.status).toEqual(expect.arrayContaining([{ path: 'README.md', xy: 'MM' }]));
      expect(first.indexHash).toBe(next.indexHash);
      expect(next.status).toEqual(expect.arrayContaining([{ path: 'README.md', xy: 'MM' }]));
      expect(await readFile(indexPath)).toEqual(stagedIndex);
    } finally {
      await fixture.close();
    }
  }, 30_000);

  it('distinguishes non-repository roots', async () => {
    const fixture = await createR2Project('non-git');
    try {
      await expect(new ProjectGitState(fixture.root).inspect(new AbortController().signal))
        .resolves.toEqual({ mode: 'non-git', reason: 'not_repository' });
    } finally {
      await fixture.close();
    }
  }, 30_000);

  it('recognizes the enclosing worktree and scopes status to the opened subdirectory', async () => {
    const fixture = await createR2Project('git');
    try {
      const nested = join(fixture.root, 'nested');
      await mkdir(nested);
      await writeFile(join(nested, 'inside.txt'), 'inside\n');
      await writeFile(join(fixture.root, 'outside.txt'), 'outside\n');
      const baseline = await new ProjectGitState(nested).inspect(AbortSignal.timeout(10_000));
      expect(baseline).toMatchObject({
        mode: 'git',
        worktreeIdentity: await realpath(fixture.root),
        status: [{ path: 'inside.txt', xy: '??' }],
        conflicts: []
      });
    } finally {
      await fixture.close();
    }
  }, 30_000);
});
