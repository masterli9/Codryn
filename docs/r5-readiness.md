# R5 — příprava první obhajoby

Stav k 26. prosinci 2026: **příprava, R4 ani R5 nejsou přijaté**.
Historický výchozí main po fetchi: `611bc20edc70fafe99c4323bf2d17e1d5979fd76`.
Tento dokument nemění [PRD v1.1](../PRD_v1.1.md) ani
[pořadí roadmapy](product/ROADMAP.md#r4-integration-followup).
Souběžná UI větev není součástí tohoto výchozího bodu ani jeho důkazů.

Aktuální pokračování a hranice historických důkazů jsou v
[souhrnu 26. prosince](evals/r5-security-followup-2026-12-26.md).
Nová úplná zdrojová regrese v1 **selhala: 965/6/4 z 975 za 2 031,58 s**.
Nové sestavení, balíček a desktop zůstávají **PENDING**;
starší build `6efa4de...108a9` nový runtime a lockfile nedokládá.

## Brány před stabilizací

| Oblast | Co nyní platí | Co je potřeba doložit |
| --- | --- | --- |
| Bezpečnost Gitu | R4 zůstává otevřené | Vlastnictví náhradního indexu commitu, uzavření okna výměny metadat, konec procesů a obnova registrace agenta; vymahatelná hranice nepřímého Gitu ze shellu. [Předání](r4-git-handoff.md). |
| Izolace shellu | Autor zvolil A, plný kontrakt zůstává | Tři [kandidátní politiky](evals/r5-appcontainer-protocol.md) celkově neuspěly; [mikrokompatibilita v1/v2](evals/r5-appcontainer-compatibility-2026-12-20.md) má vždy 6/11 a nativní pipe diagnostika není produkční oprava; nutné technické posouzení kompatibility, úplná matice a ověřená produkční integrace. |
| Zdrojová regrese | Historický v5 prošel 971/0/4; nová regrese v1 po aktualizacích selhala 965/6/4 (975 testů, 150 souborů: 145 passed / 2 failed / 3 skipped); starší v2/v4 zůstávají failed a v3 bez reportu | [Cílená následná diagnostika](evals/r5-native-regression-diagnosis-2026-12-26.md) guarded 13/13 a Git 3/3 prošla; full neúspěch nenahrazuje, úklid po deadline zůstává otevřený. Skipy: tři packaged přepínače a jeden symlink test závislý na Windows oprávnění. Další změna zdrojů nebo lockfile potřebuje nové odpovídající ověření. [Historická diagnostika R4](evals/r4-stabilization-followup-2026-12-20.md). |
| Bezpečnost závislostí | Platný audit v2 po cílených opravách: 68 položek, 2 critical / 44 high / 19 moderate / 3 low; critical zůstávají tar a websocket-driver | [Kompatibilní opravy a platný audit](evals/r5-compatible-tooling-updates-2026-12-20.md); další nálezy a nové úplné ověření runtime/nástrojů zůstávají otevřené. |
| Aktuální aplikace | Historický shodný build `6efa4de...108a9`: packaged 4/4, R3 všech 8 fází a konečný desktop 36/36 v 10 souborech bez skipů prošly; v1–v3 zůstávají failed. | Nová validace aktualizovaného runtime a lockfile PENDING. Brána má 600 s na soubor / 25 min celkem, původní 60s workflow limit a kontrolu úplnosti i identity. Obecná pádová matice Gitu a nové ověření po bezpečnostních/dependency opravách zůstávají samostatné. [Výsledky](evals/r4-stabilization-followup-2026-12-20.md). |
| Povinné požadavky O1 | Matice obsahuje otevřené položky a historické důkazy | Aktualizovat [matici](r4-requirement-matrix.md) po jednotlivých důkazech, zejména FR-CTX-17, FR-LLM-12 a AC-O1-25; uzavřít i vypsané mezery R3. |
| Osobní přijetí | Dosud nepotvrzené | [Průchod autora](r3-author-checklist.md) na přesně identifikovaném buildu; agent jej nezaškrtává. |

## Co lze připravovat nezávisle

Připravený [podklad vysvětlení architektury](defense/o1-architecture-notes.md)
lze používat už nyní. Jeho existence nepotvrzuje znalost autora ani zkoušku.

Následující pořadí je pracovní protokol, nikoli výsledek generální zkoušky.
Všechny zdejší akceptační kroky zůstávají **neprovedené**, dokud nemají vlastní
datovaný důkaz. Release větev ani obhajovací tag zatím nevznikají.

1. Připravit malý syntetický TypeScript/React projekt bez klíčů a osobních dat,
   zvolit přesné zadání a očekávaný výsledek. Existující
   [TypeScript fixture](../tests/support/fixtures/r4-ts-project/package.json)
   a [Git/non-Git průchod](../backend/infrastructure/test/r4-ts-workflow.test.ts)
   jsou technický základ opravy, schválení kontrol, chyby testu, opravy a návratu;
   nejsou samy hotový uživatelský demonstrační fallback.
2. Pro tentýž úkol připravit živý i fake scénář se stejnou očekávanou změnou,
   relevantní kontrolou, diffem a bezpečným návratem. Fake musí být viditelně
   označen jako připravený model, používat skutečný backend a nevyžadovat API.
   Dosavadní R3 demo má vlastní referenční profil; jeho automatická záměna
   za libovolný R4 TypeScript úkol by byla nepodložená.
3. Na novém buildu provést 10/10 deterministických průchodů bez ručních zásahů
   do interních dat (AC-O1-02/03). Samostatně simulovat nedostupné API a
   doložit přechod na odpovídající fake scénář (AC-O1-12).
4. Před novými placenými požadavky předložit autorovi konkrétní scénář,
   model, počet pokusů, finanční limit a způsob zastavení. Po souhlasu
   zachovat všech pět pokusů, chyby, latenci i dostupnou spotřebu
   (AC-O1-04/25). Historický živý výsledek se nepřejmenovává na nový.
5. Na čistém podporovaném účtu Windows 11 zaznamenat instalaci, první spuštění
   a otevření projektu do dvou minut (AC-O1-01). Ověřit skutečné požadavky
   na Node, Git a TypeScript; vývojářský počítač s předinstalovanými nástroji
   není důkaz čisté instalace.
6. Na skutečném projektoru časovat celý scénář a fallback. Zkontrolovat chat,
   aktivitu, oprávnění, výsledek, diff a kritické prázdné/chybové stavy
   (AC-O1-15). Navázat na osobní checklist, uložit lokální záložní video.
7. Teprve po uzavření bran vytvořit `release/o1`; po generální zkoušce opatřit
   přesný commit anotovaným tagem `obhajoba/o1-vN`. Archivovat instalační
   soubor, kontrolní otisky, výsledky, omezení, fixture a verzi scénáře.

## Použití existujících kontrol

Použít Node 24.19.0 a npm 11.x podle repozitáře. Kontroly s procesy pouštět
postupně, aby se navzájem nezatěžovaly; časové limity neprodlužovat jen kvůli
zelenému výsledku. Každý nový pokus uchovat odděleně včetně selhání.

Desktopový spouštěč nyní vyžaduje všechny aktuální R3/R4 soubory a odmítá
neznámou skupinu, chybějící report i jakýkoli skip. Má nejvýše 600 s na
soubor / 25 min celkem; workflow případy si ponechávají původní 60s limit.
Jednotlivé čekací kroky sdílejí jeho zbývající čas. Pro dlouhé ověřování
na vývojovém Windows lze použít `scripts/with-system-awake.ps1`; nepředstavuje
změnu produktu ani záruku proti ručnímu uspání. Přesné skutečné invokace
a dřívější chyby rozpočtů jsou v navazujícím záznamu.

| Účel | Existující vstup | Hranice důkazu |
| --- | --- | --- |
| Zdrojové kontroly | `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run check:deps`, `npm.cmd test` | Nejde o zabalenou aplikaci. |
| Opakovatelnost základu | `npm.cmd run test:r1-repeatability`, `npm.cmd run test:r2-repeatability` | Nenahrazuje nový hlavní R5 scénář. |
| Strukturální TypeScript dotazy | `npm.cmd run eval:r4-typescript -- <nový-report.json>` | Nový výstup ukládat zvlášť, nepřepsat historický report. |
| Identita balíčku | `npm.cmd run package`, potom `verifyBuild()` ze `scripts/r3-build-identity.mjs` | Identita není test chování ani přijetí. |
| Zabalená aplikace | `npm.cmd run test:r3-packaged`, `npm.cmd run test:r4-typescript-packaged` | Pouze pokryté scénáře; nikoli celá pádová záruka R4. |
| Desktop | `npm.cmd run test:r3-desktop` | Předem vyžaduje shodnou identitu; úzký výběr není úspěch celé brány. |
| Osobní a živá evidence | [Pravidla evidence](evidence/README.md), [šablona průchodu](evidence/r3-author-session-template.md) | Šablona bez výsledků není důkaz. |

Účet, cloudová synchronizace, lokální model ani nový bezpečnostní sandbox
nejsou tímto dokumentem zařazené do implementačního rozsahu.
