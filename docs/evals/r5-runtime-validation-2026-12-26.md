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

Nové sestavení a kontroly aplikace jsou **PENDING**. Mohou být provedeny i
při neúspěšné zdrojové regresi, ale jejich případný úspěch není zelenou
celkovou branou ani přijetím R4/R5. Cílená sériová diagnostika mezitím prošla 13/13 guarded-writer a 3/3 přesně filtrované Git případy (44 skipů pouze filtrem), se stejnými původními limity. Neprokazuje příčinu variability ani nenahrazuje neúspěšnou úplnou regresi. Nové ověření aplikace již běží samostatně.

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
