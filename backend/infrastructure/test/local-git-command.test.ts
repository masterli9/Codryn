import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { gitExecutable, runLocalGit } from '../src/git/local-git-command.js';

it('refuses direct Git mutations and output redirection on the read-only path', async () => {
  const root = await mkdtemp(join(tmpdir(), 'codryn-git-read-only-'));
  try {
    execFileSync('git', ['init', '--quiet', root], { windowsHide: true, timeout: 5000 });
    const executable = await gitExecutable();
    await writeFile(join(root, 'file.txt'), 'unchanged\n');
    const signal = AbortSignal.timeout(30_000);
    expect(await runLocalGit(executable, root, ['status', '--porcelain'], signal)).toContain('file.txt');
    for (const args of [
      ['add', '--', 'file.txt'],
      ['hash-object', '-w', '--stdin'],
      ['config', '--local', '--add', 'test.value', 'modified'],
      ['diff', '--output=output.txt'],
      ['-c', 'core.hooksPath=.', 'status']
    ]) {
      await expect(runLocalGit(executable, root, args, signal)).rejects.toThrow('R4_GIT_READ_ONLY');
    }
    expect(await readFile(join(root, 'file.txt'), 'utf8')).toBe('unchanged\n');
    expect(await runLocalGit(executable, root, ['status', '--porcelain'], signal)).toContain('?? file.txt');
    await expect(readFile(join(root, 'output.txt'))).rejects.toMatchObject({ code: 'ENOENT' });
  } finally { await rm(root, { recursive: true, force: true }); }
}, 45_000);
