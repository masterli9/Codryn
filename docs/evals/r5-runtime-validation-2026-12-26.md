# Ověření nového runtime R5 — 26. prosince 2026

Úplná nová zdrojová regrese **neprošla: 965 passed / 6 failed / 4 skipped (975)**.
Dokončila se za **2 031,58 s**, s 145 úspěšnými, dvěma neúspěšnými a třemi
přeskočenými soubory (150 celkem). Běh skončil `R3_GATE_EXIT_1`, nikoli
vnějším 45minutovým timeoutem. Log potvrzuje Node **24.19.0**.

Původní lokální JSON a log `.r3-artifacts/r5-runtime-source-2026-12-26-v1.*`
zůstávají beze změny. [Bezpečný souhrn](r5-runtime-source-v1-2026-12-26-summary.json)
obsahuje jejich SHA-256, přesné názvy selhání, doby a sanitizované stacky.
JSON uvádí začátek **2026-12-26T10:19:43.965Z** (lokální log 11:19:44).
Po dokončení byl znovu spočten produkční hash zahrnující lockfile:
`ebd3f483f9ff9dee5c8a68891e296233b7400db820676367dacfe18bdbffb42d`.
Jde o aktuální čtení po běhu na `4f9378f705ccdd51b72ad5090de5d7aca04a6029`,
ne o samostatný otisk zmrazený před začátkem běhu. Historický úspěšný hash
`6efa4de...108a9` ani jeho 971/0/4 nejsou důkazem nového stavu.

## Přesná pozorovaná selhání

| Soubor a případ | Doba | Pozorování |
| --- | ---: | --- |
| guarded-writer: `WindowsGuardedWriter bounds a stalled ready worker on timeout and removes its process` | 5 030,813 ms | Čekání na syntetický soubor `received` vypršelo; `waitForFile` ř. 23 / volání ř. 134. |
| guarded-writer: `WindowsGuardedWriter bounds a stalled publish worker on timeout and removes its process` | 1 667,709 ms | `R2_GUARD_TIMEOUT`, `windows-guarded-writer.ts` ř. 21, 121, 126. |
| guarded-writer: `WindowsGuardedWriter bounds a stalled close worker on timeout and removes its process` | 1 748,358 ms | Stejná kategorie `R2_GUARD_TIMEOUT`. |
| git-workflow: `shows every required Git status and opens diffs from the current index and worktree` | 30 067,169 ms | Log uvádí původní 30s test timeout, JSON `STACK_TRACE_ERROR`; následný úklid hlásí `EBUSY` při rmdir fixture. |
| git-workflow: `stages and unstages the exact file, commits only the reviewed tree and safely switches a clean branch` | 163 028,576 ms | `TimeoutError: The operation was aborted due to timeout` z AbortController. |
| git-workflow: `unstages both paths of a staged rename and preserves unrelated staged and working files` | 30 018,728 ms | Log uvádí původní 30s test timeout, JSON `STACK_TRACE_ERROR`; následný úklid hlásí `EBUSY` při unlink SQLite shm. |

Názvy souborů jsou `backend/infrastructure/test/guarded-writer.test.ts` a
`backend/infrastructure/test/git-workflow.test.ts`. Celý log byl prohledán
na FAIL a chyby, nikoli pouze poslední řádky. `EBUSY` označuje pozorované
selhání úklidu; samo neprokazuje příčinu předcházejícího timeoutu. Žádné
selhání není připsáno nové verzi závislosti ani AppContainer bez důkazu.
Limity a očekávání testů se kvůli výsledku nemění.

Čtyři skipy jsou samostatně přepínané R0/R2/TypeScript packaged případy a
souborový symlink podmíněný oprávněním Windows. Cílené diagnostické opakování
bude samostatný důkaz a nemůže přeznačit tuto úplnou regresi na úspěch.

Po dokončení read-only CIM dotaz našel ve scope argumentů tohoto worktree
pouze samotný kontrolní PowerShell; žádný odpovídající Node/Electron/Codryn
proces. Jde o omezený scope dotaz, nikoli inventuru nebo zásah do cizích UI
či důkaz o procesech bez identifikujícího argumentu. Nové testy/build dosud
nebyly při přípravě tohoto záznamu spuštěny.

## Samostatné další ověření aplikace

Nové sestavení a základní testy balíčku prošly; osmifázová R3 kontrola **neprošla** a desktop se nespustil. Kontroly aplikace mohou být provedeny i
při neúspěšné zdrojové regresi, ale jejich případný úspěch není zelenou
celkovou branou ani přijetím R4/R5. Cílená sériová diagnostika mezitím prošla 13/13 guarded-writer a 3/3 přesně filtrované Git případy (44 skipů pouze filtrem), se stejnými původními limity. Neprokazuje příčinu variability ani nenahrazuje neúspěšnou úplnou regresi. V tehdejším stavu před výsledky uvedenými níže již nové ověření aplikace běželo samostatně.

Plán zachovává stávající nástroje: cílený ESLint a `node --check` čtyř
AppContainer diagnostických skriptů, `scripts/package-r3.mjs`, `verifyBuild()`,
čtyři `tests/packaged` se skutečnou cestou `CODRYN_PACKAGED_EXE` a
`CODRYN_R4_TYPESCRIPT_PACKAGED=1`, všech osm fází `verify-packaged-r3.mjs`,
a kanonický `verify-r3-desktop.mjs` (10 souborů / 36 případů, nulové skipy,
600 s na soubor / 25 min celkem). Identita zdrojů, ASAR a EXE musí být nová
a shodná před i po fázích. Node bude explicitně 24.19.0 s lokálním PATH,
`ELECTRON_RUN_AS_NODE` odstraněno a wrapper `with-system-awake.ps1` dočasný.
Původní reporty se nepřepisují; nová chyba zastaví navazující fáze.

Žádné placené modelové API, produkční sandbox, zvyšování limitů, push ani PR
nejsou součástí tohoto ověření. Otevřené bezpečnostní podmínky varianty A,
čistá instalace a skutečná R5 demonstrace zůstávají oddělené.

## Skutečný výsledek nové aplikační série v1

[Bezpečný souhrn](r5-runtime-app-v1-2026-12-26-summary.json) váže nové výstupy
na SHA-256 lokálního agregátu, celého logu a jednotlivých packaged reportů.
Série začala 15:13:05Z a skončila 15:19:32Z dne 26. prosince 2026.

- Cílený ESLint a čtyři syntax kontroly prošly za 23,584 s.
- Prebuild snapshot potvrdil Node 24.19.0, lockfile SHA-256
  `15604d139e6bb3fb11dfc8c7593eb9e274bc6b336d0e7b5476541ac6efe98b47`
  a skutečný instalovaný Electron 43.10.1. Zdrojový hash je shodný s aktuálním
  čtením po zdrojové regresi, tentokrát zachycený také před sestavením.
- Nový package a `verifyBuild()` prošly za 192,384 s. ASAR má hash
  `609cb7face4ee36c6c2e5454a7b225a1501a25a614db72bf2a34cc560fb52196`, EXE
  `904cba03c94c7e107aee3d2ef11c3a1cf5f74cc37484c1cafb0c088a695591d0`.
  Původní build manifest byl archivován; nejde o převzaté historické binárky.
- `tests/packaged` prošly **4/4, bez skipů**, za 34,38 s (vnější fáze 36,186 s).
- `verify-packaged-r3.mjs` **neprošlo** za 134,716 s: sedm reportů store,
  reopen, replace, remove, removed, workflow-git a workflow-non-git má
  `passed=true`, `noPlaintextPassed=true` a shodný nový ASAR. Osmá fáze
  `cancel` selhala. Celá invokace tedy není 8/8 ani úspěšná R3 brána.
- Cancel diagnostika uvádí `permission_wait`, `TimeoutError`,
  `R3_SMOKE_INTERNAL`, `elapsedMs=20566`; zaznamenané kroky jsou fixture 0,
  project_open 31, map_wait 771, run_submit 1068, permission_wait 7244 ms.
  Tyto časy prokazují místo pozorovaného timeoutu, nikoli jeho příčinu.
  `r3-failure.json` má `phase=cancel`, `passed=false`. Výstup příkazu je
  `R3_GATE_EXIT_1`, nikoli vnější timeout. Finální `r3-report.json` nevznikl.
- Desktopová brána **nebyla spuštěna**; po předchozí chybě se série zastavila.
  Nových 36/36 ani úplný průchod aplikace se netvrdí.

Profil této série je `.r3-artifacts/packaged-0A4Vvo/`. Sedm skutečných
packaged reportů přímo dokládá runtime **Electron 43.10.1 / Node 24.24.0,
win32**, shodný s novým ASAR. PE ProductVersion a FileVersion EXE jsou
`0.0.0` (verze aplikace), proto nejsou vydávané za verzi Electronu. Dodatečný
node-mode probe, změna fuse ani nová GUI instance nebyly potřeba a neproběhly.

Po selhání `verifyBuild()` znovu potvrdilo nezměněné zdroje, ASAR i EXE.
Scope CIM kontrola našla pouze samotný dotaz, žádný proces aplikace/testů
s argumentem tohoto worktree. Napájecí wrapper skončil návratem dítěte 1;
jeho `finally` obnovuje původní napájecí požadavek. Žádné produkční změny,
změny očekávání či limitů ani automatické opakování neproběhly.

## Jediná nová úplná R3 invokace v2 po cílené diagnostice

Po samostatném úspěchu přesného cancel diagnostického případu byla výslovně
povolena jedna nová celá R3 packaged invokace na témže balíčku. Původní v1
reporty a souhrn zůstávají zmrazené. [Nový souhrn v2](r5-runtime-app-v2-2026-12-26-summary.json)
obsahuje skutečné doby, otisky ověřovacích skriptů, celého logu a nových reportů.

V2 **neprošlo**, 26. prosince 18:15:30Z–18:17:36Z, za **125,617 s**.
Profil je `.r3-artifacts/packaged-L2WY7r/`; raw/log/orchestrátor jsou
`.r3-artifacts/r5-app-followup-2026-12-26-v2.{json,log,mjs}`. Sedm jednotlivých
fází prošlo se stejným ASAR, `noPlaintextPassed=true` a skutečným runtime
Electron 43.10.1 / Node 24.24.0. Ani tato nová invokace není 8/8.

Osmou fázi cancel ukončil původní **30s limit** se `R3_GATE_TIMEOUT`;
vnější orchestrátor obdržel `R3_GATE_EXIT_1`. Její diagnostika uvádí krok
`cancel`, `TimeoutError`, `R3_SMOKE_INTERNAL`, elapsed 23 387 ms. Kroky:
fixture 0, project_open 31, map_wait 527, run_submit 762,
permission_wait 5 545, permission_answer 21 809, cancel 22 630 ms.
`r3-failure.json` ani finální `r3-report.json` nevznikly. Místo pozorovaného
selhání je odlišné od v1 permission_wait; příčina variability ani oprava
nejsou prokázané. Původní limity ani očekávání se neměnily.

Bezprostředně po pokusu R3 v2 tehdy desktop zůstával **PENDING, nespuštěn**, protože předchozí fáze selhala.
V tomto tehdejším stavu ještě žádný další test, rebuild ani zdrojová regrese po chybě neběžely; nezávislé desktopové běhy v1/v2 následovaly později a jsou popsány níže.
`verifyBuild()` před invokací a po chybě potvrdilo stejnou trojici hashů.
Session 27812 skončila kódem 1; následný omezený CIM dotaz našel pouze
samotný kontrolní PowerShell a žádný odpovídající aplikační/testovací proces.
Tato scope kontrola není důkazem o libovolném procesu bez argumentu worktree.
Úplná zdrojová regrese nadále zůstává 965/6/4 a failed; R4/R5 nejsou přijaté.

Dodatečná cílená kontrola vlastní cancel fixture:pids.json ani late-marker nevznikly. Read-only CIM dotaz na Node/Codryn/Electron/cmd s příkazy stream-child.mjs, delayed-child.mjs nebo konkrétním profilem packaged-L2WY7r vrátil nula procesů. Nebyl nalezen živý vlastní potomek a nebylo potřeba nic ukončit. Protože PID marker chybí, nelze uvést konkrétní PID a jeho start-time; toto omezení je výslovně zachované v souhrnu. Žádné cizí procesy nebyly měněny.

Následně diagnostik read-only identifikoval v DB přesné PID workeru 63292 (creation 639339058512009842) a cíle 46300 (639339058535865536). Samostatný přesný CIM dotaz na oba PID potvrdil, že ani jeden již neexistuje. Nevznikla potřeba cleanup kill; jde o silnější konkrétní důkaz konce DB procesů vedle chybějících markerů.

## Samostatné aktuální desktop QA — neúspěšný v1

Po opravě ukončovacího spouštěče byl výslovně povolen jeden samostatný
kanonický desktop běh na stejném balíčku; nebyl podmíněn úspěchem celé R3
packaged série a není akceptací. [Nový bezpečný souhrn](r5-runtime-desktop-v1-2026-12-26-summary.json)
obsahuje skutečný manifest všech deseti souborů, devět nespuštěných souborů,
otisky reportů/logu a kontrolu identity před i po běhu.

Desktop v1 **neprošel: 3 passed / 1 failed / 0 skipped**, pouze první soubor
`tests/desktop/r3-adverse.test.ts`. Vitest trval 73,28 s (fáze 74,067 s).
Zbývajících devět souborů se podle původního fail-closed pravidla nespustilo;
nejde o 36 dokončených testů ani úspěšnou skupinu R3/R4. Původní limity
600 s na soubor / 25 min celkem i limity jednotlivých případů zůstaly.

Přesný neúspěšný případ je `streams redacted data across real IPC/preload,
persists no secret and exposes truncation after restart`. Pozorovaná chyba
je **EBUSY při open** `actual-boundary-secret-6UtMTr/Network/Cookies`,
`scanForMarker` v `tests/support/src/r3-adverse.ts:51:21`, rekurze ř. 50
(volání testu ř. 51). Nejde o timeout ani o důkaz uloženého tajemství;
selhala kontrola čtení souboru a příčina zůstává k ověření.

Raw/log/orchestrátor jsou `.r3-artifacts/r5-desktop-independent-2026-12-26-v1.{json,log,mjs}`,
kanonický agregát `.r3-artifacts/desktop-gate-kcd4am/report.json`, dílčí
report `r3-adverse.json` v témže adresáři. Výstup je
`R3_DESKTOP_PHASE_FAILED`, vnější `R3_GATE_EXIT_1`; session 57518 skončila 1.
Trojice produkčních hashů, hash `r3-run-gate.mjs`
`4aeb527859e65c70fed3ec90dd888f74c4e028060aa49d0c69b4eef31f8fe377`
i kanonický spouštěč zůstaly před a po běhu shodné.

Kontrola vlastního profilu: read-only DB ukázala `stopped=1`, worker PID
44256 / creation 639339068735068556 a target PID 45496 /
639339068753429271. Přesný CIM dotaz potvrdil oba jako již neexistující;
omezený dotaz na Node/Codryn/Electron/cmd s worktree/profilovým argumentem
nevrátil další procesy. Žádné cleanup zabíjení ani opakování testů nebylo
potřeba. Původní source 965/6/4 a R3 packaged v1/v2 zůstávají failed.


## Samostatné aktuální desktop QA — neúspěšný v2 po opravě pořadí scanu

Nová jediná kanonická desktopová invokace v2 skutečně běžela **26. prosince
22:09:06Z–22:20:36Z, 690,503 s** (session 24630, konec 1). Jde o nezávislé
QA na aktuálním balíčku, nikoli akceptaci R4/R5. [Bezpečný souhrn v2](r5-runtime-desktop-v2-2026-12-26-summary.json)
odlišuje úplné reporty od dílčích workflow logů. V1 zůstává neúspěšné.

V2 **neprošlo**. Tři celé soubory prošly **10/10 bez skipů**:
`r3-adverse` 4/4 (fáze 87,903 s), `r3-lifecycle` 4/4 (119,943 s),
`r3-secrets` 2/2 (60,665 s). Původní přesný případ redakce/uložení/restartu
v adverse prošel za 20,215 s. To nepotvrzuje zbytek celé desktopové brány.

Čtvrtý soubor `r3-workflow` byl po skutečném selhání ukončen, jeho fáze
trvala 404,578 s a **nemá finální Vitest JSON ani úplné počty testů**.
Log dokládá Git pokusy 1–4 jako passed; pokus 5 failed ve fázi `return`
za 60,459 s, s permissionVisible 35,542 s a verified 46,866 s při původním
60s limitu. Následující pokus 6 má failed ve fázi submit za 60,137 s; může jít o kaskádu předchozí chyby, nikoli dvě prokázané nezávislé produkční regrese.
Průběžné titulky Vitest při timeoutu a pozdější asynchronní log mohou ukazovat
jiné číslo; zdrojem čísel je JSON audit s polem attempt. Přesná příčina
pomalejšího průchodu není potvrzená. Limity ani očekávání se nezměnily.

Kanonický spouštěč zastavuje po výsledku souboru, proto před dokončením
cíleného zastavení stihl stejný soubor dva non-Git audity passed (22,780 s,
16,747 s). Tyto logy nejsou 10/10 ani náhrada finálního reportu. Po prvním
pozorovaném selhání byla ověřena identita vlastního Vitest PID 19172 a
ukončen jeho strom přes taskkill; canonical rodič mohl zapsat dílčí agregát.
Žádný další soubor ani nový testovací příkaz se nespustil. **Šest souborů R4
zůstalo nespuštěných**; úplných 36 případů v deseti souborech doloženo není.

Raw/log/orchestrátor jsou `.r3-artifacts/r5-desktop-independent-2026-12-26-v2.{json,log,mjs}`,
agregát `.r3-artifacts/desktop-gate-rW5KtT/report.json`. Celý log byl
prohledán na failure/timeout značky; výstup je `R3_DESKTOP_PHASE_FAILED`
a vnější `R3_GATE_EXIT_1`, nikoli vnější 600s timeout. Původních 600 s na
soubor, 25 min celkem, vnějších 1 530 s a oddělený 5s drain zůstaly.

`verifyBuild()` před a po běhu potvrdilo stejný source
`ebd3f483f9ff9dee5c8a68891e296233b7400db820676367dacfe18bdbffb42d`,
ASAR `609cb7face4ee36c6c2e5454a7b225a1501a25a614db72bf2a34cc560fb52196`
a EXE `904cba03c94c7e107aee3d2ef11c3a1cf5f74cc37484c1cafb0c088a695591d0`.
Shodné zůstaly i otisky canonical/gate a upraveného testu
`85dfa555d923984b9cbd83ff56b363022e387fc1b310f68557ced5a4ca9f7f25`.
Běh používal externí Node 24.19.0 a dočasný systémový napájecí požadavek;
wrapper skončil chybou dítěte 1 po obnovení původního požadavku.

Taskkill vrátil nenulový kód kvůli třem přechodným chybám Chromium PID
86120/24328/37732. Následný přesný CIM dotaz potvrdil všechny tyto PID,
celý identifikovaný validační strom a **všech 24 worker/target PID ze 12
řádků DB** jako neexistující; všechny DB řádky mají stopped=1.
Omezený dotaz na procesy s argumentem worktree/profilu také nenašel přeživší.
Cleanup tedy prošel v tomto konkrétním rozsahu, nikoli jako záruka o
libovolných procesech bez identifikačního argumentu. Nové owners/cleanup JSON
jsou vedle raw v2 a jejich otisky jsou v souhrnu. Žádné cizí procesy se neměnily.

Úplná source regrese zůstává **965 passed / 6 failed / 4 skipped** a obě
celé R3 packaged invokace zůstávají failed. Nový balíček ani cílené úspěchy
tyto výsledky nenahrazují; R4/R5 nejsou přijaté. Žádné opakování, rebuild,
produkční změna, placený modelový požadavek ani zvýšení limitu neproběhlo.
