import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, writeFile, readFile, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { verifyFirstDefenseSource } from './first-defense-source.mjs';

const exec = promisify(execFile);
test('requires the final source and complete committed ancestry, with bounded local Git fixtures', { timeout: 60000 }, async t => {
  const temporary = await realpath(tmpdir());
  const root = await realpath(await mkdtemp(join(temporary, 'codryn-first-defense-')));
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.toUpperCase().startsWith('GIT_')));
  Object.assign(env, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null' });
  const git = async (...args) => (await exec('git', ['--no-optional-locks', ...args], { cwd: root, env, timeout: 5000, windowsHide: true })).stdout.trim();
  const commitFile = async value => {
    await writeFile(join(root, 'tracked.txt'), value);
    await git('add', '--', 'tracked.txt');
    await git('-c', 'user.name=Codryn Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-m', value);
    return git('rev-parse', 'HEAD');
  };
  try {
    await git('init', '-b', 'final-fixture');
    const ui = await commitFile('ui'), r5 = await commitFile('r5'), documentation = await commitFile('docs');
    const requirements = { branch: 'final-fixture', baselines: { ui, r5, documentation } };
    await t.test('accepts a clean final branch with all three baselines', async () => {
      assert.deepEqual(await verifyFirstDefenseSource({ cwd: root, requirements }), { branch: 'final-fixture', commit: documentation, baselines: requirements.baselines });
    });
    await t.test('rejects another branch even with identical contents', async () => {
      await git('checkout', '-b', 'other');
      try { await assert.rejects(verifyFirstDefenseSource({ cwd: root, requirements }), /FIRST_DEFENSE_WRONG_BRANCH/u); }
      finally { await git('checkout', 'final-fixture'); }
    });
    await t.test('rejects an existing commit outside final branch ancestry', async () => {
      await git('checkout', '-b', 'side');
      const outside = await commitFile('side');
      await git('checkout', 'final-fixture');
      await assert.rejects(verifyFirstDefenseSource({ cwd: root, requirements: { ...requirements, baselines: { ...requirements.baselines, documentation: outside } } }), /FIRST_DEFENSE_MISSING_ANCESTOR: documentation/u);
    });
    await t.test('rejects unstaged and staged tracked changes', async () => {
      await writeFile(join(root, 'tracked.txt'), 'dirty');
      await assert.rejects(verifyFirstDefenseSource({ cwd: root, requirements }), /FIRST_DEFENSE_TRACKED_CHANGES/u);
      await git('add', '--', 'tracked.txt');
      await assert.rejects(verifyFirstDefenseSource({ cwd: root, requirements }), /FIRST_DEFENSE_TRACKED_CHANGES/u);
      await writeFile(join(root, 'tracked.txt'), 'docs');
      await git('add', '--', 'tracked.txt');
    });
    await t.test('allows unrelated untracked files without including them', async () => {
      await writeFile(join(root, 'untracked.txt'), 'left alone');
      assert.equal((await verifyFirstDefenseSource({ cwd: root, requirements })).commit, documentation);
    });
    await t.test('ignores inherited Git repository routing variables', async () => {
      const original = process.env.GIT_DIR;
      try { process.env.GIT_DIR = join(root, 'missing-git-directory'); assert.equal((await verifyFirstDefenseSource({ cwd: root, requirements })).commit, documentation); }
      finally { if (original === undefined) delete process.env.GIT_DIR; else process.env.GIT_DIR = original; }
    });
    await t.test('honors normal Windows CRLF normalization when checking tracked files', async () => {
      const home = join(root, 'test-home');
      await mkdir(home);
      await writeFile(join(home, '.gitconfig'), '[core]\n\tautocrlf = true\n');
      await writeFile(join(root, 'lines.txt'), 'line\n');
      await git('-c', 'core.autocrlf=true', 'add', '--', 'lines.txt');
      await git('-c', 'user.name=Codryn Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-m', 'line-ending fixture');
      await writeFile(join(root, 'lines.txt'), 'line\r\n');
      const saved = new Map(['HOME', 'USERPROFILE', 'XDG_CONFIG_HOME'].map(key => [key, process.env[key]]));
      try {
        process.env.HOME = home;
        process.env.USERPROFILE = home;
        process.env.XDG_CONFIG_HOME = home;
        const normalEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.toUpperCase().startsWith('GIT_')));
        const ordinary = await exec('git', ['diff','--no-ext-diff','--no-textconv','--numstat'], {cwd:root,env:normalEnv,timeout:5000,windowsHide:true});
        assert.equal(ordinary.stdout.trim(), '', 'CRLF content must be clean under ordinary Git normalization');
        assert.deepEqual(await readFile(join(root, 'lines.txt')), Buffer.from('line\r\n'));
        assert.match(await git('diff','--no-ext-diff','--no-textconv','--numstat'), /lines\.txt/u, 'disabling normal configuration must reproduce the old false positive');
        assert.equal((await verifyFirstDefenseSource({ cwd: root, requirements })).commit, await git('rev-parse', 'HEAD'));
      } finally {
        for (const [key, value] of saved) {
          if (value === undefined) Reflect.deleteProperty(process.env, key);
          else process.env[key] = value;
        }
      }
    });
  } finally {
    assert.equal(dirname(root), temporary);
    assert.ok(basename(root).startsWith('codryn-first-defense-'));
    await rm(root, { recursive: true, force: true });
  }
});
