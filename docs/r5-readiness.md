# R5 — příprava první obhajoby

Aktuálně: [oprava přípravy UI návratu a ověřený offline obhajobový balíček](evals/r5-ui-preparation-offline-kit-2026-12-30.md).
Zdroj `c486275` má cílené zelené kontroly, nový package ale čeká na uvolnění
paměti Windows autorem. Nová UI série ani make nezačaly. Offline ZIP s fixture,
galerií a NOT_RUN formuláři je hotový; neznamená nové přijetí kritérií.

Nejnověji: [cílené backendové návraty 10/10 a nový EXE/ZIP](evals/r5-return-repeat-installer-2026-12-30.md).
Produkt `333853ce…`, distribuční commit `d1a49e4`, obsah archivů 4/4.
Jde o připravené návraty bez UI/modelu a R3 přípravy, nikoli novou celou
fake sérii. Historické 9/10 zůstává FAILED. Instalátor se nespouštěl;
R4/R5 nejsou přijaté. Hotové sady se neopakovaly.

Aktuálně: [úspornější package a jeden návrat PASS](evals/r5-low-memory-return-2026-12-30.md).
Produkt `333853ce…` již obsahuje diagnostiku `c579afe`; běžný fake 1/1
potvrdil úplný návrat včetně PriceCard.tsx a Git indexu. Historická série
9/10 zůstává FAILED. Série, statické kontroly ani make se neopakovaly;
starý instalátor novou opravu neobsahuje. R4/R5 nejsou přijaté.

Nejnověji: [oprava diagnostiky odmítnutí `c579afe`](evals/r5-revert-diagnostics-2026-12-30.md)
má cílené regrese, SQLite i nativní testy a prošlé dotčené typy/lint/hranice.
Nový package ale blokuje OutOfMemory při kompilaci; desktopový případ nezačal.
Historické 9/10 zůstává FAILED, konkrétní původní příčina není určená.
Série ani make se neopakovaly; R4/R5 nejsou přijaté.

Aktuálně 30. prosince: [běžná série současného balíčku](evals/r5-current-ten-failed-2026-12-30.md)
**FAILED 9/10**. Desátý návrat dokončil jen tři soubory; `src/PriceCard.tsx`
zůstalo v konfliktu. Konkrétní důvod odmítnutí se neuložil; cizí změna není
prokázaná. Nový make se podle podmínky autora nespustil. Starý instalátor
opravu `c9b92bf` neobsahuje. R4/R5 zůstávají otevřené; další krok je úzká
diagnostika odmítnutí čtvrtého návratu, bez opakování hotových sad.

Nejnovější oprava: [sdílení a rušení Git kontrol](evals/r5-project-inspection-2026-12-29.md),
commit `c9b92bf`. Prokázaný red 0/3 → green 3/3, navazující sada 19/19,
typy/lint/hranice závislostí prošly. Nový aplikační balíček a jediný běžný
fake průchod **1/1** nad produktem `f00015fb…` prošly bez sondy a s přesným
návratem. Staré 10/10 a desktopové
pokrytí 37 patří `35c79ed3…`, nikoli automaticky této opravě. Instalační
EXE/ZIP opravu neobsahují. Příčina historického vizuálního timeoutu není
definitivně prokázaná. **R4/R5 nejsou přijaté.**

Nejnovější stav: [vizuální pokusy V1/V2](evals/r5-visual-2026-12-29.md).
V1 FAILED na `R3_WORKSPACE_QUEUE_TIMEOUT` po prvním patchi; příčina čekání
není ověřená ani opravená. V2 PASS 1/1 včetně skutečných kontrol, přesného
návratu a sedmi snímků 1280 × 720. Úspěšné opakování neuzavírá tuto závadu.
Připravené jsou [galerie a postup prezentace](defense/o1-rehearsal-runbook.md),
[dílčí index důkazů](defense/o1-evidence-index.md) a
[prompt pro R4 session](defense/r4-new-session-prompt.md). Projektor, live,
video, čistý testovací účet a tři zkoušky autora zůstávají neověřené.
Produkt a distribuce `35c79ed3…` se nemění. **R4/R5 nejsou přijaté.**
Následující checkpointy zachovávají výsledky v době jejich vzniku.

Aktuálně: [přebalení a desktopové pokrytí](evals/r5-repack-desktop-2026-12-29.md).
Nový EXE/ZIP obsahuje `35c79ed3…`; obsah archivů souhlasí s balíčkem.
Desktopové pokrytí má **37 úspěšných případů v 11 souborech**, složených
z ověřených reportů stejného produktu; původní failed brány zůstávají failed.
Fake 10/10 a řízený HTTP 503 → Demo 1/1 se neopakovaly. Úplná zdrojová regrese
se neopakovala a instalátor se nespouštěl. R4/R5 nejsou přijaté.
Bezpečnost R4 je oddělená v novém worktree; [předání](defense/next-session-handoff.md).

Nejnověji: [simulace HTTP 503 → Demo](evals/r5-api-outage-2026-12-29.md)
prošla **1/1** nad stejným produktem `35c79ed3…`: skutečný API adaptér dostal
místní chybovou odpověď, bez předání požadavku síti; po ručním přepnutí
stejný úkol dokončil fake včetně kontrol a návratu. Produkce se neměnila,
build/full/fake 10/10 se neopakovaly a žádný placený požadavek nevznikl.
Jde o řízený HTTP 503 důkaz; živá série a ostatní brány R4/R5 zůstávají otevřené.

Nejnovější ověření: [fake cenová kartička 10/10](evals/r5-fake-ten-2026-12-29.md)
na `08c1a82` / produktu `35c79ed3…`, bez sondy, skipů a náhradních pokusů.
Každý průchod ověřil kontroly, přehled a přesný návrat původních bajtů a indexu.
Oprava sdíleného načítání má cílených **12/12**, skutečné návraty **3/3**
a prošlé typy/lint/hranice závislostí. Úplná regrese se neopakovala a nový
instalátor se nevytvářel. **R4/R5 nejsou přijaté**; výpadek API a živé demo
zůstávají otevřené. Níže jsou historické checkpointy svých produktů.

Aktuálně (29. prosince): [nový distribuční kandidát](evals/r5-final-candidate-2026-12-29.md)
ze společné větve má **úplnou regresi 1063/0/4**, celé typy/lint/hranice vrstev,
novou základní packaged sadu **4/4** a nový ověřený EXE/ZIP. Instalátor se
nespouštěl. Fake série **selhala 1 passed / 1 failed / 8 NOT RUN** při načtení
přehledu po potvrzeném návratu; 10/10 chybí. Nový audit po souhlasu autora
nevrátil platný JSON. **R4/R5 nejsou přijaté.** Následují historické checkpointy.

Předchozí checkpoint (29. prosince): [desktopové pokusy cenové kartičky](evals/r5-price-card-desktop-followup-2026-12-28.md).
Úplná regrese **1046/0/4** a instalačka prošly na `59b5678`, ale následné
produkční opravy vyžadují nové ověření. Instrumentovaný fake V6 prošel **1/1**;
běžný V7 **selhal 1/1** kvůli timeoutu TS definice. Oprava již potvrzeného
návratu je commitnutá; náhradní textové dohledání při timeoutu má cílených
**19/19**, nový desktop a úplná regrese ještě chybějí. **Fake 10/10 ani R5
nejsou hotové.** Následující odstavce jsou historické checkpointy svých zdrojů.

Aktuálně: [oddělení fronty a čtení workspace](evals/r5-workspace-scan-budget-2026-12-28.md)
má desktop **3/3** včetně návratu, nový package a základní packaged sadu **4/4**.
Celé typy/lint/hranice vrstev prošly. Finální zdrojová regrese však **selhala
1044/2/4**; po opravě synchronizace jednoho testu prošly dva dotčené soubory
**18/18**, celá regrese se znovu neopakovala. Nová instalačka proto nevznikla.
R4/R5 nejsou přijaté. Tři Git průchody nejsou celé desktopové ověření ani
cenová kartička 10/10.

Předchozí [navazující ověření](evals/r5-finalization-followup-2026-12-28.md):
sdílené rušení je opravené a záložní model cenové kartičky zapojený.
Typy/lint/hranice vrstev prošly; úplná regrese selhala 994/8/4 se třemi chybami
startu workerů. Následná cílená sada po opravě očekávání migrace prošla 98/0/1
a skutečný test šifrovaného úložiště 2/2. Nový package z `9d1c766` v desktopu
dokončil ověřenou změnu, ale Git případ vyčerpal 60 s při načítání diffu ještě
před vyžádáním návratu. Nová instalačka nevznikla. R4/R5 nejsou přijaté;
starší důkazy níže zůstávají historií svých konkrétních zdrojů.

Nový [společný kandidát z 28. prosince](evals/first-defense-build-desktop-2026-12-28.md) obsahuje aktuální UI a R5 opravy. Packaged 4/4 a desktop adverse 4/4 prošly; Git série selhala ve třetím běhu na R1_INTERNAL_ERROR s následným timeoutem. Distribuce je pouze kandidát se známou regresí, R4/R5 nejsou přijaté.

Aktuální společný zdroj pro další dokončení: **codex/first-defense-finalization** v hlavní složce projektu. [Pravidla větví](first-defense-source.md), [nová integrační kontrola 199/199](evals/first-defense-consolidation-2026-12-27.md). Níže uvedené dosavadní balíčky bezpečnostní větve nejsou důkaz nově spojeného UI/R5 stromu.

Stav k 28. prosinci 2026: **příprava, R4 ani R5 nejsou přijaté**.
Historický výchozí main po fetchi: `611bc20edc70fafe99c4323bf2d17e1d5979fd76`.
Tento dokument nemění [PRD v1.1](../PRD_v1.1.md) ani
[pořadí roadmapy](product/ROADMAP.md#r4-integration-followup).
Souběžná UI větev není součástí tohoto výchozího bodu ani jeho důkazů.

Historie kontrol z 26. prosince a hranice jejich důkazů jsou v
[souhrnu 26. prosince](evals/r5-security-followup-2026-12-26.md).
Nová úplná zdrojová regrese v1 **selhala: 965/6/4 z 975 za 2 031,58 s**.
Balíček z 26. prosince a základní packaged sada 4/4 prošly; obě celé osmifázové R3
kontroly selhaly. Nezávislý desktop v1 skutečně běžel a selhal v prvním
souboru (3 passed / 1 failed), dalších devět souborů se nespustilo.
[Cílené GUI ověření opravy scanu](evals/r5-desktop-persistence-scan-2026-12-26.md)
prošlo 1 passed / 0 failed / 3 skipped filtrem. Celá nová desktopová brána
v2 **selhala a je neúplná**: tři dokončené soubory mají 10 úspěšných případů,
workflow byl přerušen po Git timeoutu při návratu změny a šest R4 souborů
neběželo. [Výsledek v2](evals/r5-runtime-desktop-v2-2026-12-26-summary.json). Starší build `6efa4de...108a9` nový runtime a lockfile
nedokládá. [Aktuální aplikační důkazy](evals/r5-runtime-validation-2026-12-26.md).

## Pokračování 27. prosince

Nový [kandidát aktualizace nástrojů](evals/r5-critical-dependencies-2026-12-27.md) má audit 0 critical / 10 high / 16 moderate; skutečný native compile/load a izolovaná HMR v2 prošly. Nový balíček, distribuční EXE/ZIP a základní packaged 4/4 prošly; úplná nová desktopová regrese chybí. Opravy rušení inicializace a izolace prostředí R0 jsou commitnuté a mají cílené testy. Nová [Git série 1–5](evals/r5-git-first-five-2026-12-27.md) prošla 5/5 při původních limitech a sdílené historii; dalších 15 případů bylo filtrováno. Tyto důkazy nenahrazují neúspěšnou úplnou regresi ani celý desktop z 26. prosince.

Reinstalace Windows se neprovádí. [Připravená relokace s novými profily](evals/r5-relocated-app-2026-12-27.md) prošla v R0 i R3 non-Git se shodou 242 souborů; sama nedokládá čistý testovací účet podle AC-O1-01. Varianta A a všechny povinné brány zůstávají platné.

## Brány před stabilizací

| Oblast | Co nyní platí | Co je potřeba doložit |
| --- | --- | --- |
| Bezpečnost Gitu | R4 zůstává otevřené | Vlastnictví náhradního indexu commitu, uzavření okna výměny metadat, konec procesů a obnova registrace agenta; vymahatelná hranice nepřímého Gitu ze shellu. [Předání](r4-git-handoff.md). |
| Izolace shellu | Autor zvolil A, plný kontrakt zůstává | Tři [kandidátní politiky](evals/r5-appcontainer-protocol.md) celkově neuspěly; [mikrokompatibilita v1/v2](evals/r5-appcontainer-compatibility-2026-12-20.md) má vždy 6/11 a nativní pipe diagnostika není produkční oprava; nutné technické posouzení kompatibility, úplná matice a ověřená produkční integrace. |
| Zdrojová regrese | Historický v5 prošel 971/0/4; nová regrese v1 po aktualizacích selhala 965/6/4 (975 testů, 150 souborů: 145 passed / 2 failed / 3 skipped); starší v2/v4 zůstávají failed a v3 bez reportu | [Cílená následná diagnostika](evals/r5-native-regression-diagnosis-2026-12-26.md) guarded 13/13 a Git 3/3 prošla; full neúspěch nenahrazuje, úklid po deadline zůstává otevřený. Skipy: tři packaged přepínače a jeden symlink test závislý na Windows oprávnění. Další změna zdrojů nebo lockfile potřebuje nové odpovídající ověření. [Historická diagnostika R4](evals/r4-stabilization-followup-2026-12-20.md). |
| Bezpečnost závislostí | Kandidát 27. prosince: 26 položek, 0 critical / 10 high / 16 moderate; dřívější audit 68 položek je historický | [Aktuální opravy a audit](evals/r5-critical-dependencies-2026-12-27.md); package/make a základní runtime ověření prošly; úplná regrese a zbývající nálezy zůstávají otevřené. |
| Aktuální aplikace | Společný kandidát 28. prosince: package/make a identity PASS, packaged 4/4, adverse 4/4. Git 2 passed / 1 failed, 2 vybrané NOT RUN a 15 filtrováno. | [Nové důkazy](evals/first-defense-build-desktop-2026-12-28.md); vyřešit R1_INTERNAL_ERROR třetího navazujícího Git běhu a poté odpovídající regresi. Celá desktopová brána ani R5 demo nejsou doložené. |
| Povinné požadavky O1 | Matice obsahuje otevřené položky a historické důkazy | Aktualizovat [matici](r4-requirement-matrix.md) po jednotlivých důkazech, zejména FR-CTX-17, FR-LLM-12 a AC-O1-25; uzavřít i vypsané mezery R3. |
| Osobní přijetí | Dosud nepotvrzené | [Průchod autora](r3-author-checklist.md) na přesně identifikovaném buildu; agent jej nezaškrtává. |

Autor schválil [cenovou kartičku s 10% slevou](defense/o1-demo-contract-draft.md)
a matematické zaokrouhlení na celé Kč včetně 105 → 95. Offline příprava
`9fd9b5b` je dokončená a [ověřená 11/11 kontrolami](evals/r5-demo-preparation-2026-12-26.md):
počátek i reference prošly typy, testy a buildem, nezávislé kontroly skutečně
vykreslily React a klikaly na checkbox; obnova otisků zachovala ruční poznámku.
Původní běh použil instalované závislosti worktree. Nová [samostatná příprava](evals/r5-price-card-standalone-2026-12-28.md)
má vlastní lockfile, ověřenou offline instalaci a lokální závislosti mimo
pracovní strom; typy, sestavení a 18 testů prošly. Vyžaduje naplněnou npm cache.
Čistý testovací účet Windows 11 a skutečný živý/fake průchod nástroji Codrynu
zůstávají PENDING. Výsledek neuzavírá 10/10, výpadek API ani přijetí evidence a není
souhlasem s placenými požadavky.

## Co lze připravovat nezávisle

Připravený [podklad vysvětlení architektury](defense/o1-architecture-notes.md)
lze používat už nyní. Jeho existence nepotvrzuje znalost autora ani zkoušku.

Následující pořadí je pracovní protokol, nikoli výsledek generální zkoušky.
Příprava fixture v kroku 1 je hotová v uvedeném offline rozsahu; akceptační
průchody zůstávají **neprovedené**, dokud nemají vlastní
datovaný důkaz. Release větev ani obhajovací tag zatím nevznikají.

1. Použít připravenou [cenovou kartičku](../tests/support/fixtures/r5-price-card/README.md)
   se zmrazeným počátkem, přesným zadáním a oddělenou referencí. Offline
   ověření je hotové v rozsahu uvedeném výše včetně samostatného lockfile.
   Podklady samy nedokládají průchod Codrynem.
2. Pro tentýž úkol ověřit živý i fake scénář se stejnou očekávanou změnou,
   relevantní kontrolou, diffem a bezpečným návratem. Fake musí být viditelně
   označen jako připravený model, používat skutečný backend a nevyžadovat API.
   [Záložní adaptér je implementovaný](evals/r5-price-card-provider-2026-12-28.md);
   jeho cílený modelový test a samostatná kontrola vydaných patchů nenahrazují
   průchod desktopovými nástroji a návrat změn.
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
