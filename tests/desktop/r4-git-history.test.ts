import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createR2Project, gitFixtureEnvironment } from '@codryn/test-support';
import { expect, it } from 'vitest';
import { createR3Profile, launchR3Desktop } from '../support/src/r3-desktop.js';

it('opens a merge commit and shows its metadata, full message and changed file', async () => {
  const project = await createR2Project('git');
  let desktop: Awaited<ReturnType<typeof launchR3Desktop>> | undefined;
  try {
    const author = 'Codryn History Fixture';
    const date = '2026-01-02T03:04:05+00:00';
    const file = 'history-proof.txt';
    const title = 'Merge history fixture';
    const body = 'This second line explains the change.';
    const git = (...args: string[]) => execFileSync('git', args, {
      cwd: project.root, windowsHide: true, timeout: 5000, encoding: 'utf8',
      env: { ...gitFixtureEnvironment(), GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }
    }).trim();
    git('config', '--local', 'user.name', author);
    git('checkout', '-b', 'history-topic');
    await writeFile(join(project.root, file), 'Content introduced on the topic branch.\n');
    git('add', '--', file);
    git('commit', '-m', 'Add history proof');
    const topicParent = git('rev-parse', 'HEAD');
    git('checkout', 'main');
    const mainParent = git('rev-parse', 'HEAD');
    git('merge', '--no-ff', '-m', title, '-m', body, 'history-topic');
    git('tag', 'history-proof');
    const merge = git('rev-parse', 'HEAD');
    expect(git('show', '-s', '--format=%P', merge)).toBe(`${mainParent} ${topicParent}`);
    const recordedDate = git('show', '-s', '--format=%aI', merge);
    expect(Date.parse(recordedDate)).toBe(Date.parse(date));

    desktop = await launchR3Desktop({
      executable: process.env.CODRYN_PACKAGED_EXE ?? 'apps/desktop/out/Codryn-win32-x64/Codryn.exe',
      profileRoot: await createR3Profile('r4-git-history'), projectRoot: project.root, scenario: 'git-commit-message'
    });
    const page = desktop.window;
    await page.getByRole('button', { name: 'Otevřít projekt', exact: true }).click();
    const chat = page.getByRole('dialog', { name: 'Nový chat' });
    await chat.getByRole('textbox', { name: 'Název chatu' }).fill('Historie Gitu');
    await chat.getByRole('button', { name: 'Uložit chat', exact: true }).click();
    await chat.waitFor({ state: 'hidden' });

    await page.getByRole('button', { name: 'Lokální Git', exact: true }).click();
    const panel = page.getByRole('dialog', { name: 'Lokální Git' });
    await panel.getByRole('button', { name: 'Načíst historii', exact: true }).click();
    const openCommit = panel.getByRole('button', { name: `${merge.slice(0, 10)} · ${title}`, exact: true });
    await openCommit.waitFor().catch(async (error: unknown) => {
      throw new Error(await panel.innerText(), { cause: error });
    });
    const row = openCommit.locator('..');
    const details = row.getByText(`${author} · ${recordedDate}`, { exact: false });
    await details.waitFor();
    expect(await details.textContent()).toContain('HEAD -> main');
    expect(await details.textContent()).toContain('tag: history-proof');
    await row.getByText(`Rodiče ${mainParent.slice(0, 10)}, ${topicParent.slice(0, 10)}`, { exact: true }).waitFor();
    await openCommit.click();
    await row.getByText(merge, { exact: true }).waitFor();
    const message = row.locator('pre');
    await message.waitFor();
    expect((await message.textContent())?.trimEnd()).toBe(`${title}\n\n${body}`);
    await row.getByText(file, { exact: true }).waitFor();
  } finally {
    try { await desktop?.close(); }
    finally { await project.close(); }
  }
}, 90_000);
