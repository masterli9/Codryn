import { execFileSync } from 'node:child_process';
import { createR2Project, gitFixtureEnvironment } from '@codryn/test-support';
import { expect, it } from 'vitest';
import { createR3Profile, launchR3Desktop } from '../support/src/r3-desktop.js';

it('switches a clean Git branch from the packaged desktop', async () => {
  const project = await createR2Project('git');
  let desktop: Awaited<ReturnType<typeof launchR3Desktop>> | undefined;
  try {
    const git = (...args: string[]) => execFileSync('git', args, {
      cwd: project.root, env: gitFixtureEnvironment(), windowsHide: true, timeout: 5000, encoding: 'utf8'
    }).trim();
    git('branch', 'desktop-topic');
    desktop = await launchR3Desktop({
      executable: process.env.CODRYN_PACKAGED_EXE ?? 'apps/desktop/out/Codryn-win32-x64/Codryn.exe',
      profileRoot: await createR3Profile('r4-git-switch'), projectRoot: project.root, scenario: 'git-commit-message'
    });
    const page = desktop.window;
    await page.getByRole('button', { name: 'Otevřít projekt', exact: true }).click();
    const chat = page.getByRole('dialog', { name: 'Nový chat' });
    await chat.getByRole('textbox', { name: 'Název chatu' }).fill('Přepnutí větve');
    await chat.getByRole('button', { name: 'Uložit chat', exact: true }).click();
    await chat.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Lokální Git', exact: true }).click();
    const panel = page.getByRole('dialog', { name: 'Lokální Git' });
    await panel.getByLabel('Cílová větev').selectOption('desktop-topic');
    await panel.getByRole('button', { name: 'Přepnout větev', exact: true }).click();
    await panel.getByRole('button', { name: 'Potvrdit přepnutí', exact: true }).click();
    await expect.poll(() => git('branch', '--show-current'), { timeout: 60_000 }).toBe('desktop-topic');
    await panel.getByText('desktop-topic', { exact: true }).waitFor();
  } finally {
    try { await desktop?.close(); }
    finally { await project.close(); }
  }
}, 120_000);
