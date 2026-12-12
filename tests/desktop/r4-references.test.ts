import { expect, it } from 'vitest';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createR2Project } from '@codryn/test-support';
import { createR3Profile, launchR3Desktop } from '../support/src/r3-desktop.js';

it('selects a project folder and a file, then retains the draft when the file changes or disappears before send', async () => {
  const fixture = await createR2Project('non-git');
  let desktop: Awaited<ReturnType<typeof launchR3Desktop>> | undefined;
  try {
    const referencePath = join(fixture.root, 'reference-only.txt');
    await writeFile(referencePath, 'first revision');
    await mkdir(join(fixture.root, 'reference-dir'));
    desktop = await launchR3Desktop({
      executable: process.env.CODRYN_PACKAGED_EXE ?? 'apps/desktop/out/Codryn-win32-x64/Codryn.exe',
      profileRoot: await createR3Profile('r4-references'), projectRoot: fixture.root
    });
    const page = desktop.window;
    await page.getByRole('button', { name: 'Otevřít projekt', exact: true }).click();
    await page.getByRole('textbox', { name: 'Název chatu' }).fill('Projektové reference');
    await page.getByRole('button', { name: 'Uložit chat', exact: true }).click();
    const composer = page.getByRole('textbox', { name: 'Zadání úkolu' });
    const submit = page.getByRole('button', { name: 'Odeslat úkol' });
    await composer.fill('Zkontroluj');
    await expect.poll(() => submit.isEnabled(), { timeout: 10_000 }).toBe(true);
    await composer.fill('Zkontroluj @reference-dir');
    await page.getByRole('option', { name: /reference-dir/ }).waitFor();
    await composer.press('Enter');
    await page.getByRole('button', { name: 'Odebrat referenci reference-dir' }).click();
    await composer.fill('Zkontroluj @reference-only');
    await page.getByRole('option', { name: /reference-only\.txt/ }).waitFor();
    await composer.press('Enter');
    await page.getByRole('button', { name: 'Odebrat referenci reference-only.txt' }).waitFor();
    await writeFile(referencePath, 'second revision');
    await submit.click();
    await page.getByRole('alert').filter({ hasText: /reference-only\.txt.*změnil/ }).waitFor();
    expect((await composer.inputValue()).trim()).toBe('Zkontroluj');
    await page.getByRole('button', { name: 'Odebrat referenci reference-only.txt' }).click();
    expect(await page.getByRole('button', { name: 'Odebrat referenci reference-only.txt' }).count()).toBe(0);

    await composer.fill('Zkontroluj @reference-only');
    await page.getByRole('option', { name: /reference-only\.txt/ }).waitFor();
    await composer.press('Enter');
    const removeReference = page.getByRole('button', { name: 'Odebrat referenci reference-only.txt' });
    await removeReference.waitFor();
    await unlink(referencePath);
    await submit.click();
    await page.getByRole('alert').filter({ hasText: /reference-only\.txt.*už na této cestě není/ }).waitFor();
    expect((await composer.inputValue()).trim()).toBe('Zkontroluj');
    expect(await removeReference.isVisible()).toBe(true);
    expect(await page.getByRole('button', { name: 'Detail běhu', exact: true }).count()).toBe(0);
  } finally {
    await desktop?.close();
    await fixture.close();
  }
}, 60_000);
