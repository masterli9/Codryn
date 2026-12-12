import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { createR2Project, gitFixtureEnvironment } from '@codryn/test-support';
import { createR3Profile, launchR3Desktop } from '../support/src/r3-desktop.js';

it('reviews an editable staged-only proposal again after the index changes externally', async () => {
  const external = await createR2Project('git');
  const externalGit = join(external.root, '.git');
  const externalFiles = ['config', 'index', 'refs/heads/main'].map(path => join(externalGit, path));
  let fixture: Awaited<ReturnType<typeof createR2Project>> | undefined;
  let desktop: Awaited<ReturnType<typeof launchR3Desktop>> | undefined;
  try {
    const externalState = await Promise.all(externalFiles.map(path => readFile(path)));
    vi.stubEnv('GIT_DIR', externalGit);
    vi.stubEnv('GIT_WORK_TREE', external.root);
    vi.stubEnv('GIT_INDEX_FILE', join(externalGit, 'index'));
    vi.stubEnv('GIT_COMMON_DIR', externalGit);
    vi.stubEnv('GIT_CONFIG_GLOBAL', join(externalGit, 'config'));
    vi.stubEnv('GIT_CONFIG_COUNT', '1');
    vi.stubEnv('GIT_CONFIG_KEY_0', 'core.bare');
    vi.stubEnv('GIT_CONFIG_VALUE_0', 'true');
    fixture = await createR2Project('git');
    const projectRoot = fixture.root;
    const git = (...args: string[]) => execFileSync('git', args, {
      cwd: projectRoot, env: gitFixtureEnvironment(), windowsHide: true, timeout: 5000, encoding: 'utf8'
    }).trim();
    git('config', 'user.name', 'Codryn Test');
    git('config', 'user.email', 'test@example.invalid');
    git('config', 'core.autocrlf', 'false');
    const firstPath = join(fixture.root, 'desktop-proof.txt');
    await writeFile(firstPath, 'CODE_REVIEW_STAGED\n');
    await writeFile(join(fixture.root, 'desktop-external.txt'), 'CODE_REVIEW_EXTERNAL\n');
    const initialHead = git('rev-parse', 'HEAD');
    const profileRoot = await createR3Profile('r4-git');
    desktop = await launchR3Desktop({
      executable: process.env.CODRYN_PACKAGED_EXE ?? 'apps/desktop/out/Codryn-win32-x64/Codryn.exe',
      profileRoot, projectRoot: fixture.root, scenario: 'git-commit-message'
    });
    const page = desktop.window;
    await page.getByRole('button', { name: 'Otevřít projekt', exact: true }).click();
    const newChat = page.getByRole('dialog', { name: 'Nový chat' });
    await newChat.getByRole('textbox', { name: 'Název chatu' }).fill('Git zkouška');
    await newChat.getByRole('button', { name: 'Uložit chat', exact: true }).click();
    await newChat.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Lokální Git', exact: true }).click();
    const panel = page.getByRole('dialog', { name: 'Lokální Git' });
    await panel.getByRole('button', { name: 'Přidat do indexu desktop-proof.txt' }).click();
    await panel.getByRole('button', { name: 'Odebrat z indexu desktop-proof.txt' }).waitFor({ timeout: 60_000 });
    await panel.getByRole('button', { name: 'Zavřít dialog', exact: true }).click();
    await writeFile(firstPath, 'CODE_REVIEW_UNSTAGED\n');

    // Keep the panel's initial load and IPC live while preventing periodic refresh from winning the race.
    const clockStart = Date.now();
    await page.clock.install({ time: clockStart });
    await page.clock.pauseAt(clockStart + 1000);
    await page.getByRole('button', { name: 'Lokální Git', exact: true }).click();
    await panel.getByRole('heading', { name: 'Připravené', exact: true }).locator('..').getByRole('button', { name: /· desktop-proof\.txt/ }).click();
    await panel.getByText('+CODE_REVIEW_STAGED', { exact: false }).waitFor();
    const message = panel.getByRole('textbox', { name: 'Zpráva commitu' });
    await panel.getByRole('button', { name: 'Navrhnout zprávu' }).click();
    await panel.getByText('Upravitelný návrh ze souborů připravených v indexu.').waitFor();
    expect(await message.inputValue()).toBe('Desktop staged proposal');
    await message.fill('Desktop Git proof');
    await panel.getByRole('button', { name: 'Vytvořit commit' }).click();
    const confirmCommit = panel.getByRole('button', { name: 'Potvrdit commit' });
    await confirmCommit.waitFor();
    expect(git('rev-parse', 'HEAD')).toBe(initialHead);

    git('add', '--', 'desktop-external.txt');
    await confirmCommit.click();
    await panel.getByRole('alert').filter({ hasText: 'R3_STALE_VIEW' }).waitFor();
    await confirmCommit.waitFor({ state: 'hidden' });
    expect(git('rev-parse', 'HEAD')).toBe(initialHead);
    expect(git('diff', '--cached', '--name-only').split(/\r?\n/u)).toEqual(['desktop-external.txt', 'desktop-proof.txt']);
    expect(await message.inputValue()).toBe('Desktop Git proof');

    await panel.getByRole('button', { name: 'Odebrat z indexu desktop-external.txt' }).waitFor();
    await panel.getByRole('button', { name: /· desktop-external\.txt/ }).click();
    await panel.getByText('+CODE_REVIEW_EXTERNAL', { exact: false }).waitFor();
    await panel.getByRole('button', { name: 'Vytvořit commit' }).click();
    await confirmCommit.click();
    await page.clock.resume();
    await confirmCommit.waitFor({ state: 'hidden', timeout: 120_000 });
    expect(await message.inputValue()).toBe('');
    await expect.poll(() => git('log', '-1', '--format=%s'), { timeout: 15_000 }).toBe('Desktop Git proof');
    expect(git('show', 'HEAD:desktop-proof.txt')).toBe('CODE_REVIEW_STAGED');
    expect(git('show', 'HEAD:desktop-external.txt')).toBe('CODE_REVIEW_EXTERNAL');
    expect(git('diff', '--', 'desktop-proof.txt')).toContain('+CODE_REVIEW_UNSTAGED');

    await desktop.close();
    desktop = undefined;
    const audit = new DatabaseSync(join(profileRoot, 'codryn.sqlite'), { readOnly: true, allowExtension: false });
    try {
      const entries = audit.prepare("SELECT status,snapshot_id FROM local_git_actions WHERE action='commit' ORDER BY rowid").all();
      expect(entries.map(entry => entry.status)).toEqual(['rejected', 'applied']);
      expect(entries[0]?.snapshot_id).not.toBe(entries[1]?.snapshot_id);
    } finally { audit.close(); }
    expect(await Promise.all(externalFiles.map(path => readFile(path)))).toEqual(externalState);
  } finally {
    vi.unstubAllEnvs();
    try { await desktop?.close(); }
    finally { await Promise.all([fixture?.close(), external.close()]); }
  }
}, 180_000);
