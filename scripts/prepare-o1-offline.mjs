import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, mkdtemp, lstat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { runGate } from './r3-run-gate.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'output');
await mkdir(output, { recursive: true });
const directory = await mkdtemp(join(output, 'Codryn-O1-offline-'));
const files = [];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
async function put(path, bytes) {
  assert(!path.includes('..') && !path.includes('\\') && !path.startsWith('/'));
  const target = join(directory, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes, { flag: 'wx' });
  files.push({ path, sha256: digest(bytes) });
}
async function copy(from, to, expected) {
  const source = join(root, from), details = await lstat(source);
  assert(details.isFile() && !details.isSymbolicLink());
  const bytes = await readFile(source);
  if (expected) assert.equal(digest(bytes), expected);
  await put(to, bytes);
}
const fixture = 'tests/support/fixtures/r5-price-card';
const baseline = JSON.parse(await readFile(join(root, fixture, 'baseline-sha256.json'), 'utf8'));
for (const [path, sha] of Object.entries(baseline)) await copy(`${fixture}/initial/${path}`, `projekt/${path}`, sha);
const lock = JSON.parse(await readFile(join(root, fixture, 'standalone/metadata.json'), 'utf8'));
await copy(`${fixture}/standalone/package-lock.json`, 'projekt/package-lock.json', lock.lockSha256);
await copy(`${fixture}/scenario.json`, 'zadani.json');
await copy(`${fixture}/baseline-sha256.json`, 'vychozi-otisky.json');
await put('zavislosti.md', Buffer.from(`# Závislosti ukázky\n\nSložka projekt už obsahuje výchozí zdroje a samostatný package-lock.json.\nPracuj s její novou samostatnou kopií. S předem připraveným Node 24.19.0, npm 11 a naplněnou místní cache spusť v této kopii:\n\n\`npm ci --offline --ignore-scripts --no-audit --no-fund --workspaces=false\`\n\nPři chybějícím balíčku se zastav. Závislosti se během prezentace neinstalují.\nKontroly projektu jsou npm run typecheck, npm run test a npm run build.\nTento návod není důkaz nově provedené instalace, čistého Windows účtu ani live modelu.\n`));
const gallery = 'docs/defense/assets/r5-fake-2026-12-29';
const manifest = JSON.parse(await readFile(join(root, gallery, 'manifest.json'), 'utf8'));
for (const frame of manifest.frames) await copy(`${gallery}/${frame.file}`, `snimky/${frame.file}`, frame.sha256);
await copy(`${gallery}/manifest.json`, 'snimky/manifest.json');
await copy(`${gallery}/index.html`, 'snimky/index.html');
for (const [from, to] of [
  ['docs/defense/o1-rehearsal-runbook.md', 'postup-prezentace.md'],
  ['docs/defense/o1-evidence-index.md', 'index-dukazu.md'],
  ['docs/evals/r5-current-ten-failed-2026-12-30.md', 'omezeni-historicke-9-z-10.md'],
  ['docs/evals/r5-return-repeat-installer-2026-12-30.md', 'dukaz-nativnich-navratu.md']
]) await copy(from, to);
await put('START.md', Buffer.from(`# Codryn — offline příprava první obhajoby

Tento balíček obsahuje přípravu, nikoli přijatou verzi R4/R5.
Aktuální zdrojová oprava c486275 omezuje duplicitní přípravu návratu a opravuje hlášku UI.
Její desktopové ověření blokuje nedostatek paměti Windows; celá UI série nezačala.
Poslední distribuovaný produkt je 333853ce… s diagnostikou c579afe a cílenými backendovými návraty 10/10.
Instalačka není součástí tohoto ZIPu. Její poslední SHA-256 je e4066512aba2cc8cd4f8b234395faa734eb65dcf5b5fdd8820acf026eee2e732.

1. Pro připravenou obrazovou zálohu otevři snimky/index.html. Jde o skutečné historické snímky fake průchodu produktu 35c79ed3…, ne aktuální živý model ani video.
2. Složka projekt obsahuje pouze výchozí cenovou kartičku a samostatný lockfile. Cílové reference v balíčku nejsou. Přesné zadání a zaokrouhlení jsou v zadani.json.
3. Předem zajisti Node 24.19.0, npm 11 a potřebnou cache. V samostatné ukázkové kopii lze použít npm ci --offline --ignore-scripts --no-audit --no-fund --workspaces=false. Při chybějící cache se zastav; během ukázky neinstaluj závislosti.
4. V Codrynu výslovně označ režim Demo. Soubory, oprávnění, testy a návrat skutečně provádí backend, odpovědi modelu jsou připravené. Hotové reference nepřidávej do výchozího projektu.
5. Postup-prezentace.md a index-dukazu.md jsou kopie projektových dokumentů; jejich odkazy zpět do repozitáře vyžadují původní repo. Galerie funguje samostatně bez sítě. Tato příprava netvrdí přijetí čitelnosti na projektoru.
6. Formuláře mají stav NOT_RUN. Vyplňují se až podle skutečných živých pokusů, instalace a tří zkoušek autora. Tento balíček neuděluje souhlas s placenými API požadavky.
7. Při částečném návratu nepovažuj projekt za obnovený. Zachovej výstup a audit, neprováděj destruktivní git reset a neopakuj běh jako údajný úspěch.

Před živým ověřením musí autor určit model dle platného PRD, počet úloh, limity kroků a finanční strop a výslovně schválit náklady.
Čistý testovací účet Windows 11 znamená ověřit instalaci, předpoklady a otevření projektu; reinstalace OS není požadována.
manifest.json obsahuje SHA-256 všech souborů. Archiv byl po vytvoření porovnán s těmito otisky.
`));
await put('live-pet-pokusu.csv', Buffer.from('pokus;stav;datum;sourceHash;adapter;model;runId;uspechNastroju;opravaPoChybe;latenceMs;cena;mena;poznamka\n' + Array.from({ length: 5 }, (_, i) => `${i + 1};NOT_RUN;;;;;;;;;;;`).join('\n') + '\n'));
await put('tri-generalni-zkousky.csv', Buffer.from('zkouska;stav;datum;zarizeni;rozliseni;projektor;otevreniSekundy;celaUkazkaSekundy;rezim;navrat;zaloha;dukaz\n' + Array.from({ length: 3 }, (_, i) => `${i + 1};NOT_RUN;;;;;;;;;;`).join('\n') + '\n'));
await put('instalace-cisty-ucet.csv', Buffer.from('stav;datum;windowsBuild;ucet;nodeVerze;instalatorSha256;instalace;otevreniSekundy;vysledek;dukaz\nNOT_RUN;;;;;;;;;\n'));
await writeFile(join(directory, 'manifest.json'), JSON.stringify({ schemaVersion: 1, gallerySourceHash: manifest.sourceHash, files }, null, 2));
const archive = directory + '.zip';
await runGate('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe', ['-NoProfile', '-File', join(root, 'scripts/archive-o1-offline.ps1'), '-Source', directory, '-Target', archive], { cwd: root, timeoutMs: 120000 });
const result = { directory, archive, bytes: (await lstat(archive)).size, sha256: digest(await readFile(archive)), filesVerified: files.length, apiRequests: 0 };
await writeFile(join(root, '.r3-artifacts/o1-offline-kit.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
