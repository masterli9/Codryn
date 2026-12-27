import assert from 'node:assert/strict';
import { mkdir, mkdtemp, copyFile, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron } from 'playwright';
import { verifyBuild } from './r3-build-identity.mjs';

// Creates real offline demo history through the packaged application's UI.
// Each preparation gets its own profile and projects; existing user data is untouched.
const build = await verifyBuild();
const root = await mkdtemp(resolve('.r3-artifacts/december-consultation-'));
const profile = join(root, 'profile');
const screenshots = join(root, 'screenshots');
await mkdir(profile);
await mkdir(screenshots);
const projects = [];
const layoutChecks = [];
const uiChecks = [];
let app;
let page;
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'ELECTRON_RUN_AS_NODE'));

async function launch(scenario) {
  app = await _electron.launch({ executablePath: build.executable,
    args: [`--r3-test-profile=${profile}`, ...(scenario ? [`--r3-test-scenario=${scenario}`] : [])],
    cwd: resolve('.'), env, timeout: 30000 });
  page = await app.firstWindow();
  page.setDefaultTimeout(30000);
  await page.getByRole('button', { name: 'Otevřít projekt', exact: true }).waitFor();
  await resizeWindow(1440, 720);
  await page.getByRole('combobox', { name: 'Motiv', exact: true }).selectOption('light');
}
async function resizeWindow(width, height) {
  const expected = await app.evaluate(({ BrowserWindow, screen }, size) => {
    const window = BrowserWindow.getAllWindows()[0];
    const workArea = screen.getDisplayMatching(window.getBounds()).workArea;
    const width = Math.min(size.width, workArea.width - 32);
    const height = Math.min(size.height, workArea.height - 80);
    window.unmaximize();
    window.setContentSize(width, height);
    window.center();
    return { width, height };
  }, { width, height });
  // Electron's page.setViewportSize emulates content without resizing the native
  // window. Resize BrowserWindow instead, respecting the display's usable area.
  await page.waitForFunction(size => Math.abs(globalThis.innerWidth - size.width) <= 2 &&
    Math.abs(globalThis.innerHeight - size.height) <= 2, expected);
}
async function verifyLayout() {
  for (const theme of ['light', 'dark']) {
    await page.getByRole('combobox', { name: 'Motiv', exact: true }).selectOption(theme);
    for (const [width, height] of [[900, 640], [1099, 700], [1280, 720], [1440, 720]]) {
      await resizeWindow(width, height);
      const actual = await page.evaluate(() => ({
        width: globalThis.innerWidth, height: globalThis.innerHeight,
        documentWidth: globalThis.document.documentElement.scrollWidth,
        documentHeight: globalThis.document.documentElement.scrollHeight
      }));
      const native = await app.evaluate(({ BrowserWindow, screen }) => {
        const window = BrowserWindow.getAllWindows()[0];
        return { content: window.getContentBounds(), bounds: window.getBounds(),
          workArea: screen.getDisplayMatching(window.getBounds()).workArea };
      });
      assert.ok(Math.abs(actual.width - native.content.width) <= 2);
      assert.ok(Math.abs(actual.height - native.content.height) <= 2);
      assert.ok(actual.documentWidth <= actual.width);
      assert.ok(actual.documentHeight <= actual.height);
      assert.ok(native.bounds.x >= native.workArea.x && native.bounds.y >= native.workArea.y);
      assert.ok(native.bounds.x + native.bounds.width <= native.workArea.x + native.workArea.width + 2);
      assert.ok(native.bounds.y + native.bounds.height <= native.workArea.y + native.workArea.height + 2);
      await page.getByRole('button', { name: 'Zavřít detail', exact: true }).click();
      await page.getByRole('button', { name: 'Zobrazit detail', exact: true }).click();
      await page.getByRole('button', { name: 'Zavřít detail', exact: true }).waitFor({ state: 'visible' });
      await capture(`layout-${width}x${height}-${theme}`);
      layoutChecks.push({ requested: { width, height }, theme, actual, native, passed: true });
    }
  }
  await resizeWindow(1440, 720);
  await page.getByRole('combobox', { name: 'Motiv', exact: true }).selectOption('light');
}
async function close() {
  if (app) await app.close();
  app = undefined;
}
async function projectAndChat(label) {
  const container = await mkdtemp(join(tmpdir(), 'codryn-consultation-'));
  const name = ['01-hotovy-projekt', '02-zamitnuty-prikaz', '03-prubeh-prace'][projects.length];
  const project = join(container, name);
  await mkdir(project);
  for (const file of ['sum.mjs', 'sum.test.mjs']) {
    await copyFile(resolve('tests/support/fixtures/r2-project', file), join(project, file));
  }
  await writeFile(join(project, 'README.md'), `# ${label}\n\nSamostatný demonstrační projekt konzultace za prosinec 2026.\n`);
  projects.push({ label, path: project });
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [folder] });
  }, project);
  await page.getByRole('button', { name: 'Otevřít projekt', exact: true }).click();
  await page.getByRole('textbox', { name: 'Název chatu' }).fill(label);
  await page.getByRole('button', { name: 'Uložit chat', exact: true }).click();
  await page.getByRole('textbox', { name: 'Zadání úkolu' }).waitFor();
  return project;
}
async function submit() {
  await page.getByRole('textbox', { name: 'Zadání úkolu' }).fill('Oprav součet v sum.mjs a ověř výsledek testem.');
  await page.getByRole('button', { name: 'Odeslat úkol', exact: true }).click();
}
async function capture(name) {
  await page.screenshot({ path: join(screenshots, `${name}.png`), fullPage: true });
  await writeFile(join(screenshots, `${name}.txt`), await page.locator('body').innerText());
}
async function expectAgent(kind, label) {
  const header = page.locator(`.workspace>header .agent-status[data-agent-state="${kind}"]`);
  const sidebar = page.locator(`.chat-navigation [aria-current="page"] .agent-status[data-agent-state="${kind}"]`);
  await header.waitFor();
  await sidebar.waitFor();
  assert.ok((await header.innerText()).includes(label));
  assert.equal(await page.getByRole('tab', { name: 'Změny', exact: true }).count(), 1);
  assert.equal(await page.getByRole('tab', { name: 'Aktivita', exact: true }).count(), 1);
  assert.equal(await page.getByRole('tab', { name: 'Kontext', exact: true }).count(), 1);
  const spacing = await page.locator('.project-navigation').evaluate(element => ({
    gap: globalThis.getComputedStyle(element).gap
  }));
  assert.equal(spacing.gap, '8px');
  uiChecks.push({ kind, label, header: await header.innerText(), sidebar: await sidebar.getAttribute('title'), spacing });
}

try {
  await launch();
  const completed = await projectAndChat('01 · Dokončená oprava a přehled změn');
  await submit();
  await page.getByRole('button', { name: 'Povolit jednou', exact: true }).waitFor();
  await expectAgent('waiting', 'Čeká');
  await capture('02-ceka-na-schvaleni');
  await page.getByRole('button', { name: 'Povolit jednou', exact: true }).click();
  await page.locator('[data-verification="verified"]').waitFor();
  await page.locator('.diff').waitFor();
  await expectAgent('finished', 'Skončil');
  assert.match(await readFile(join(completed, 'sum.mjs'), 'utf8'), /a \+ b/u);
  await capture('03-dokonceno-zmeny');
  await page.getByRole('tab', { name: 'Aktivita', exact: true }).click();
  await capture('03b-aktivita');
  await page.getByRole('tab', { name: 'Kontext', exact: true }).click();
  await capture('03c-kontext');
  await page.getByRole('tab', { name: 'Změny', exact: true }).click();
  await page.getByRole('button', { name: 'Nový chat', exact: true }).click();
  await page.getByRole('textbox', { name: 'Název chatu' }).fill('Poznámky k další práci');
  await page.getByRole('button', { name: 'Uložit chat', exact: true }).click();
  await page.getByRole('navigation', { name: 'Chaty', exact: true })
    .getByRole('button', { name: '01 · Dokončená oprava a přehled změn', exact: true }).click();
  await page.locator('[data-verification="verified"]').waitFor();
  await capture('01-projekt-a-historie');

  await projectAndChat('02 · Neúspěšný běh po zamítnutí příkazu');
  await submit();
  await page.getByRole('button', { name: 'Zamítnout', exact: true }).click();
  await page.getByRole('button', { name: 'Nový pokus', exact: true }).waitFor();
  await expectAgent('error', 'Chyba');
  await capture('04-selhalo-zamitnuty-prikaz');
  await close();

  await launch('stream');
  const streaming = await projectAndChat('03 · Průběh příkazu a zastavení');
  await writeFile(join(streaming, 'stream-child.mjs'),
    "process.stdout.write('Probíhá kontrola projektu.\\n');\nsetInterval(() => process.stdout.write('Kontrola pokračuje.\\n'), 1000);\n");
  await submit();
  await page.getByRole('button', { name: 'Povolit jednou', exact: true }).click();
  await page.getByRole('tab', { name: 'Aktivita', exact: true }).click();
  await page.getByText('Probíhá kontrola projektu.', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Zastavit', exact: true }).waitFor();
  await expectAgent('working', 'Pracuje');
  await capture('05-pracuje');
  await page.getByRole('button', { name: 'Zastavit', exact: true }).click();
  await page.getByRole('button', { name: 'Nový pokus', exact: true }).waitFor();
  await expectAgent('idle', 'Zastaven');
  await close();

  // Verify persistence using the ordinary demo provider, with no synthetic scenario.
  await launch();
  await page.getByRole('combobox', { name: 'Vybraný projekt', exact: true }).selectOption({ index: 1 });
  await page.getByRole('navigation', { name: 'Chaty', exact: true })
    .getByRole('button', { name: '01 · Dokončená oprava a přehled změn', exact: true }).click();
  await page.locator('[data-verification="verified"]').waitFor();
  await page.locator('.diff').waitFor();
  await expectAgent('finished', 'Skončil');
  await verifyLayout();
  await capture('06-historie-po-restartu');
  await close();

  await writeFile(join(root, 'Spustit-konzultaci.cmd'),
    `@echo off\r\nsetlocal\r\ncd /d "${resolve('.')}"\r\nset "ELECTRON_RUN_AS_NODE="\r\nstart "" "${build.executable}" "--r3-test-profile=${profile}"\r\n`);
  const slides = [
    ['01-projekt-a-historie', 'Projekty a historie chatů', 'Samostatné chaty nad lokální složkou projektu.'],
    ['05-pracuje', 'Agent pracuje', 'Vestavěný offline scénář: skutečný příkaz, průběžný výstup a dostupné zastavení.'],
    ['02-ceka-na-schvaleni', 'Čeká na schválení', 'Příkaz se spustí až po výslovném povolení.'],
    ['03-dokonceno-zmeny', 'Dokončeno, změny a ověření', 'Skutečná oprava souboru a úspěšný Node test.'],
    ['03b-aktivita', 'Aktivita běhu', 'Samostatná karta pro příkazy a průběh práce.'],
    ['03c-kontext', 'Kontext běhu', 'Použitý kontext a parametry běhu ve vlastní kartě.'],
    ['04-selhalo-zamitnuty-prikaz', 'Neúspěšný běh', 'Záměrné zamítnutí příkazu; nejde o výpadek modelového API.'],
    ['06-historie-po-restartu', 'Historie po restartu', 'Uložená konverzace i ověřený výsledek zůstaly dostupné.']
  ];
  await writeFile(join(root, 'Zalozni-ukazka.html'), `<!doctype html>
<html lang="cs"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Codryn — konzultace za prosinec 2026</title>
<style>body{font:18px/1.5 system-ui,sans-serif;max-width:1440px;margin:2rem auto;padding:0 1rem;color:#173c2c;background:#f8faf8}section{margin:3rem 0}img{width:100%;border:1px solid #ccd8d0}a{color:inherit}p{max-width:75ch}nav a{display:inline-block;margin:0 1rem .5rem 0}@media print{section{break-before:page}nav{display:none}}</style>
<h1>Codryn — prosinec 2026</h1><p>Projekty, historie chatů, průběh práce a přehled změn. Snímky ze sestavené aplikace s odděleným demonstračním profilem, bez placeného API. Odpovědi demo modelu jsou připravené; změny souborů a test jsou skutečné.</p>
<nav>${slides.map(([id, title]) => `<a href="#${id}">${title}</a>`).join('')}</nav>
${slides.map(([id, title, caption]) => `<section id="${id}"><h2>${title}</h2><p>${caption}</p><a href="screenshots/${id}.png"><img src="screenshots/${id}.png" alt="${title}"></a></section>`).join('\n')}
</html>`);
  await writeFile(join(root, 'report.json'), JSON.stringify({
    preparedAt: new Date().toISOString(), build, profile, projects,
    offline: true, paidApiUsed: false, persistenceVerified: true, layoutChecks, uiChecks,
    uiSourceCommit: '96cc68e',
    agentStates: [...new Set(uiChecks.map(check => check.kind))],
    syntheticScenario: 'Only the working-state screenshot uses the built-in stream provider and a real fixture command; other runs use the standard offline demo.',
    source: 'output/docx/Zadavaci_list_Codryn_Zdvorak_Andrej_4ITB.docx'
  }, null, 2) + '\n');
  await writeFile(join(root, 'ZACNI-TADY.txt'), [
    'Konzultace za prosinec — 18. 12. 2026',
    '',
    '1. Otevři Spustit-konzultaci.cmd.',
    '2. V poli Vybraný projekt vyber první projekt a chat 01 · Dokončená oprava a přehled změn.',
    '3. Ukaž chaty, pravý panel změn a ověření. Nový úkol nezadávej.',
    '4. Pro čtyři stavy a případnou zálohu otevři Zalozni-ukazka.html.',
    `5. Scénář ukázky: ${resolve('docs/consultations/2026-12.md')}`,
    '',
    'Projekty (do konzultace nemazat ani nepřesouvat):',
    ...projects.map(project => `${project.label}: ${project.path}`),
    '',
    'Demo nevolá placené API. Historie je oddělená od běžného profilu.',
    'Stav práce je snímek skutečného příkazu ve vestavěném offline scénáři.',
    'Celou složku sestavené aplikace ponech na místě; samotné exe nestačí.'
  ].join('\r\n') + '\r\n');
  console.log(root);
} catch (error) {
  if (page && !page.isClosed()) await capture('preparation-error').catch(() => undefined);
  throw error;
} finally {
  await close();
}
