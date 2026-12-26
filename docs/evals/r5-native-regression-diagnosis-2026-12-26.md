# R5 — diagnostika nativní regrese 26. prosince 2026

Stav: diagnostika dokončena; cíleně guarded 13/13 a Git 3/3, původní úplná regrese zůstává failed. Produkční kód, testy, manifesty a limity se nemění. Žádné placené nebo živé API požadavky.

## Výchozí evidence

Worktree `r5-security-diagnostics/Codryn`, větev `codex/r5-security-diagnostics`, HEAD `4f9378f`. Existující cizí dokumentační změny zůstávají nedotčené. Autoritou jsou AGENTS.md, PROJECT_CONTEXT.md a aktuální PRD v1.1 (zejména FR-VCS-03, 05, 07, 09 a 20). Historická úspěšná série v5 není důkazem dnešního stavu.

Úplná nová zdrojová regrese `.r3-artifacts/r5-runtime-source-2026-12-26-v1.json` a stejnojmenný log: **965 passed / 6 failed / 4 skipped, 975 testů, 150 souborů; 2031,58 s**. Dva soubory selhaly. Proces skončil exit 1 / `R3_GATE_EXIT_1`; nejde o vnější 45minutový timeout. Node 24.19.0, sériový běh s awake wrapperem. Tyto neúspěchy se cíleným úspěchem nepřepisují.

## Konkrétní selhání

| Případ | Doba | Skutečná chyba a hranice závěru |
| --- | ---: | --- |
| guarded stalled ready / timeout | 5030,81 ms | `waitForFile(received)` na řádku 23, volání 134. Test nedošel k ověření přerušení a zániku procesu. |
| guarded stalled publish / timeout | 1667,71 ms | `R2_GUARD_TIMEOUT` z timeru command; stack neobsahuje await caller. |
| guarded stalled close / timeout | 1748,36 ms | Totéž. |
| shows every required Git status… | 30067,17 ms | Vitest `Test timed out in 30000ms`; následně cleanup `EBUSY` při rmdir vlastní fixture. Přesná probíhající operace není ze stacku známa. |
| stages and unstages the exact file… | 163028,58 ms | `TimeoutError: The operation was aborted due to timeout`. Poslední zaznamenaný krok commit 46053 ms při samostatném 45000ms signálu; celkový 210s limit nebyl vyčerpán. |
| unstages both paths of a staged rename… | 30018,73 ms | Vitest 30000ms deadline; navíc cleanup `EBUSY` při unlink vlastního `git-coordination.sqlite-shm`. |

Složený Git profil zaznamenal read 2027, blocked-switch 3218, stage 41876, unstage 27472, stage-again 37825, suggestion-context 2499 a commit 46053 ms. Doba sama neurčuje konkrétní pomalý podproces.

## Rozlišovací hypotézy

1. **Start workeru versus zamýšlený stalled timeout.** Test nastavuje `commandTimeoutMs=1500` také pro úvodní ready u publish/close, ještě před založením zachyceného `outcome`. Abort varianty mají 10000 ms a všechny tři prošly. Selhání ready na chybějícím received a nechycené timer chyby publish/close jsou konzistentní s ukončením workeru před dokončením startu. Nejde dosud o přímé měření milníků. Syntetický stalled.ps1 nekompiluje C#, nelze jeho zpoždění nazvat pomalou nativní kompilací.
2. **Celkový testovací deadline versus produkční operace.** Status test provádí přípravu skutečného konfliktního repozitáře, čtení a šest diffů pod společným 30s limitem. Rename kombinuje přípravu, read a chráněný zápis pod 30s limitem. Fixture signal je 45 s; vypršení Vitest testu samo neabortuje aplikovaný signal. Cleanup tak může soutěžit s pokračující operací. EBUSY tuto možnost podporuje, ale neurčuje vlastníka handle ani příčinu původního zpoždění.
3. **Regrese závislostí.** Dotčené přímé nativní cesty používají `node:child_process`, nikoli cross-spawn. Změny Zod/Electron/Vite a tranzitivních závislostí samy nejsou důkaz příčiny; testovací transformace a hostitelské prostředí zůstávají možnými vlivy. Bez kontrolovaného srovnání nelze připsat kauzalitu lockfile.
4. **Host a napájení.** Windows write probe 2/2 za 72,303 s je pomalý signál, nikoli důkaz vyčerpání prostředků či standby. Předchozí historie zná timeouty i moderní standby, ale dnešní příčina není automaticky stejná. Awake wrapper není absolutní ochrana proti ručnímu uspání.
5. **Bezpečnost.** Funkční a negativní guarded scénáře této úplné invokace prošly; samotný timeout nepotvrzuje obejití ochrany ani S0. Dostupnost a pravdivost testovací evidence však zůstávají problémem. Při dalším ověření zachovat fail-closed chování a kontrolu zániku vlastního procesu.

## Nejmenší cílené ověření

Po koordinovaném povolení `RUN_DIAGNOSTICS`: nejprve celý guarded-writer soubor (13 případů), poté přesný filtr tří neúspěšných Git případů. Oba příkazy postupně, `--maxWorkers=1 --no-file-parallelism`, pinned Node 24.19.0 `<pinned-node>/node.exe`, lokální PATH a stávající awake wrapper; nové reporty bez přepisu plné regrese. Žádné zvýšení testovacích ani produkčních limitů.

Pokud je třeba startup hypotézu rozlišit přímo, vlastní syntetická fixture zaznamená jen bezpečné časové milníky spawn/pid/ready/received/exit/close a výsledek, se stejnou 1500ms lhůtou a cleanup pouze svých procesů. Instrumentace nesmí oslabit assertion, nahrazovat nativní ochranu nebo upravit produkci. Izolovaný úspěch pouze prokáže proměnlivost výsledku; neprokáže příčinu a nenahradí neúspěšnou úplnou regresi.

## Statická kontrola vlastnictví a cleanup po deadline

`git-workflow.test.ts:21–38` registruje pouze vlastní mkdtemp kořeny v `roots[]`; afterEach je odebere přes splice a bez další koordinace spustí `rm(recursive, force)`. Fixture vrací `AbortSignal.timeout(45000)`, nikoli AbortController dostupný cleanupu, a neukládá rozpracované promise. Není zde výslovný abort ani čekání na doběhnutí celé akce po Vitest deadline.

`LocalGitOperations.diff` čeká na require/inspect, příkaz a následné require; každé diff tedy zahrnuje opakované bezpečnostní čtení. `runLocalGit` používá skutečný podproces s vlastním 5s timeoutem, signálem a callbackem execFile. Zápisová cesta přes `GitResourceCoordinator.withExclusive` otevře vlastní koordinační SQLite databázi, čeká na `run(lease)`, provede bezpečné uvolnění dle stavu a databázi uzavře v finally (`git-resource-coordinator.ts:435–765`). Cleanup testu na tento finally samostatně nečeká, jestliže test runner ukončí čekání dříve. To vysvětluje technicky možný souběh cleanupu s ještě aktivní vlastní akcí, nikoli naměřenou identitu držitele handle v původní invokaci. `EBUSY` se nesmí automaticky připsat cizí aplikaci, antiviru ani čistě hostitelským podmínkám. Oprava harnessu se nyní neimplementuje.

## Cílené ověření — guarded v1

Po koordinovaném RUN_DIAGNOSTICS proběhl celý nezměněný soubor: **13 passed / 0 failed / 0 skipped**, 16,96 s celkem, testy 10,881 s. Všechny tři timeout i tři abort případy došly k assertion ukončení vlastního workeru a nezměněného cíle. Nativní funkční i negativní bezpečnostní scénáře prošly. Report `.r3-artifacts/r5-native-guarded-target-2026-12-26-v1.json` a stejnojmenný log jsou nové; původní report se nemění. Procesní session skončila, následná omezená CIM kontrola vlastních fixture/report procesů nic nenalezla.

Variabilita je prokázaná: beze změny zdrojů a limitů se výsledek liší. Konkrétní původ původního zpoždění (host/startup/transformace/závislosti) tím prokázaný není. Původní tři chyby nepokrývají úspěšně zamýšlený timeout bezpečnostní scénář; nelze je vydávat za hotový důkaz bezpečnostního selhání ani za automaticky omluvené prostředím.

## Cílené ověření — Git v1 a předání

Přesný filtr tří neúspěšných případů prošel **3 passed / 0 failed / 44 skipped filtrem**, 111,21 s celkem. Status/diff 7734 ms, složený případ 78705 ms, rename unstage 19525 ms. Složený profil: read 382, blocked-switch 1913, stage 17567, unstage 16395, stage-again 16449, suggestion-context 1167, commit 20510, history 1043, switch 2655 ms. Testovací ani produkční limity se nezměnily. Cleanup tentokrát EBUSY nehlásil.

Nový report `.r3-artifacts/r5-native-git-target-2026-12-26-v1.json` a log jsou oddělené od původní regrese. Session skončila exit 0. Závěrečná úzká CIM kontrola Node/PowerShell/Git procesů s vlastními fixture/report názvy našla **0** shod; žádné procesy se neukončovaly. Okno nativních běhů bylo předané koordinátorovi pro další validaci. Kontrola je omezená na identifikovaný testovací scope, není inventurou celé uživatelské relace.

Bezpečný souhrn skutečných výsledků, SHA-256 reportů a očištěných původních failure stacků je v `r5-native-regression-diagnosis-2026-12-26-evidence.json`. Žádný nový test nezopakoval selhání. Není proto podklad pro produkční opravu ani pro přiřazení příčiny aktualizaci závislostí či hostu. Původní plná regrese zůstává **failed**; cílené ověření dokládá všech šest původně neúspěšných scénářů za současných izolovaných podmínek, nikoli novou úplnou regresi nebo uzavření R5. Statická mezera abort/drain v cleanupu je konkrétní samostatný návrh pro následnou opravu testovací infrastruktury po koordinaci.
