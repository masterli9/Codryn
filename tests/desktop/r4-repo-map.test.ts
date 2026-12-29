import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { createR2Project } from '@codryn/test-support';
import { createR3Profile, launchR3Desktop } from '../support/src/r3-desktop.js';

it('keeps chat input usable during the quick map and replaces outdated map evidence after a file edit', async () => {
  const fixture = await createR2Project('non-git');
  let desktop: Awaited<ReturnType<typeof launchR3Desktop>> | undefined;
  let database: DatabaseSync | undefined;
  try {
    const source = 'Focus.ts';
    const before = 'export const originalFocus = 1;\n';
    const after = 'export const updatedFocus = 2;\n';
    const fillerFiles = 768;
    await mkdir(join(fixture.root, 'src'));
    for (let first = 0; first < fillerFiles; first += 32) {
      await Promise.all(Array.from({ length: 32 }, (_, offset) => {
        const index = first + offset;
        return writeFile(join(fixture.root, 'src', `Module${index}.ts`), `export const module${index} = ${index};\n`);
      }));
    }
    await writeFile(join(fixture.root, source), before);
    await writeFile(join(fixture.root, 'AGENTS.md'), 'Use the explicit TypeScript source path.\n');
    const profileRoot = await createR3Profile('r4-repo-map');
    desktop = await launchR3Desktop({
      executable: process.env.CODRYN_PACKAGED_EXE ?? 'apps/desktop/out/Codryn-win32-x64/Codryn.exe',
      profileRoot, projectRoot: fixture.root, scenario: 'question'
    });
    const page = desktop.window;
    const readStatus = () => page.evaluate(async () => {
      const projectId = document.querySelector<HTMLSelectElement>('#project-select')?.value;
      if (!projectId) throw new Error('Project selection is missing.');
      const bridge = (window as unknown as { codryn: { r3: { invoke(request: unknown): Promise<unknown> } } }).codryn.r3;
      return bridge.invoke({ operation: 'context.map.status', requestId: crypto.randomUUID(), projectId });
    });
    const openedAt = performance.now();
    const elapsed = () => Math.round(performance.now() - openedAt);
    await page.getByRole('button', { name: 'Otevřít projekt', exact: true }).click();
    const title = page.getByRole('textbox', { name: 'Název chatu' });
    await title.waitFor();
    const beforeInput = await readStatus();
    const beforeInputMs = elapsed();
    await title.fill('Kontrola mapy');
    expect(await title.inputValue()).toBe('Kontrola mapy');
    await page.getByRole('button', { name: 'Uložit chat', exact: true }).click();
    const composer = page.getByRole('textbox', { name: 'Zadání úkolu' });
    await composer.waitFor();
    const beforeDraft = await readStatus();
    const beforeDraftMs = elapsed();
    await composer.fill('Rozpracované zadání');
    expect(await composer.inputValue()).toBe('Rozpracované zadání');
    const afterDraft = await readStatus();
    const afterDraftMs = elapsed();
    await page.locator('details.map-disclosure > summary').click();
    const ready = page.getByText('Mapa projektu je připravená', { exact: true });
    await ready.waitFor();
    const quickReadyMs = elapsed();
    console.log(JSON.stringify({ fillerFiles, beforeInputMs, beforeDraftMs, afterDraftMs, quickReadyMs, beforeInput, beforeDraft, afterDraft }));
    expect(beforeInput).toMatchObject({ ok: true, value: { mode: 'quick', state: 'indexing' } });
    expect(beforeDraft).toMatchObject({ ok: true, value: { mode: 'quick', state: 'indexing' } });
    expect(afterDraft).toMatchObject({ ok: true, value: { mode: 'quick', state: 'indexing' } });
    expect(await readStatus()).toMatchObject({ ok: true, value: { mode: 'quick', state: 'ready', entries: expect.any(Number) } });
    database = new DatabaseSync(join(profileRoot, 'codryn.sqlite'), { readOnly: true, allowExtension: false });
    const mapEntry = database.prepare(`SELECT items.generation, items.metadata_json
      FROM repo_map_items items JOIN repo_map_generations generations ON items.project_id = generations.project_id
      AND items.generation = generations.published_generation WHERE items.path = ?`);
    const quickEntry = mapEntry.get(source);
    const quickCounts = database.prepare(`SELECT COUNT(*) AS count FROM repo_map_items items JOIN repo_map_generations generations
      ON items.project_id = generations.project_id AND items.generation = generations.published_generation`).get();
    expect(Number(quickCounts?.count)).toBeGreaterThanOrEqual(fillerFiles + 1);
    expect(JSON.parse(String(quickEntry?.metadata_json))).toMatchObject({ symbols: ['originalFocus'] });

    const deepStartedMs = elapsed();
    await page.getByRole('button', { name: 'Prohloubit mapu projektu', exact: true }).click();
    await expect.poll(readStatus, { timeout: 30_000 }).toMatchObject({ ok: true, value: { mode: 'deep', state: 'ready', instructions: 1 } });
    await page.getByText(/· pravidla 1$/u).waitFor();
    const deepReadyMs = elapsed();
    const publishedBeforeEdit = mapEntry.get(source);
    expect(Number(publishedBeforeEdit?.generation)).toBeGreaterThan(Number(quickEntry?.generation));
    expect(JSON.parse(String(publishedBeforeEdit?.metadata_json))).toMatchObject({ symbols: ['originalFocus'] });
    await writeFile(join(fixture.root, source), after);
    const editedMs = elapsed();
    const task = 'Zkontroluj Focus.ts a symbol originalFocus.';
    await composer.fill(task);
    await page.getByRole('button', { name: 'Odeslat úkol' }).click();
    await page.getByRole('region', { name: 'Upřesňující otázka' }).waitFor();
    const entry = database.prepare(`SELECT e.payload_json FROM events e JOIN desktop_jobs j
      ON e.session_id = j.run_id AND e.correlation_id = j.request_id
      WHERE e.event_type = 'context.assembled' AND json_extract(j.input_json, '$.task') = ?`).get(task);
    const audit = JSON.parse(String(entry?.payload_json)) as { sources: { source: string; path?: string; status: string; reason?: string }[] };
    const focusAudit = audit.sources.filter(item => item.source === 'repo_map' && item.path === source);
    expect(focusAudit).toEqual([expect.objectContaining({ status: 'omitted', reason: 'changed' })]);
    const staleOmissionMs = elapsed();
    await page.getByRole('button', { name: 'Zastavit', exact: true }).click();
    await expect.poll(() => Number(mapEntry.get(source)?.generation), { timeout: 30_000 }).toBeGreaterThan(Number(publishedBeforeEdit?.generation));
    const rebuiltMs = elapsed();
    expect(JSON.parse(String(mapEntry.get(source)?.metadata_json))).toMatchObject({
      symbols: ['updatedFocus'], contentHash: createHash('sha256').update(after).digest('hex')
    });
    console.log(JSON.stringify({ quickEntries: quickCounts?.count, deepStartedMs, deepReadyMs, editedMs, staleOmissionMs, rebuiltMs }));
  } finally {
    database?.close();
    try { await desktop?.close(); }
    finally { await fixture.close(); }
  }
}, 90_000);
