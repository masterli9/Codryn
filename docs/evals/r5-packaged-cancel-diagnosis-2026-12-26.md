# R5: diagnostika packaged cancel — 26. prosince 2026

Stav: diagnostika dokončena. Úplná invokace v1 FAILED, samostatný cílený cancel PASS, úplná invokace v2 FAILED. Kořenová příčina pomalosti zůstává nepotvrzená. Žádné produkční změny, změny očekávání ani limitů.

## Zachovaný neúspěch

Původní `.r3-artifacts/r5-app-validation-2026-12-26-v1.json` a `.log` zachycují úspěšný package a základní packaged 4/4. Osmifázová R3 invokace selhala; sedm dílčích reportů prošlo, cancel nikoli. `.r3-artifacts/packaged-0A4Vvo/r3-diagnostic.json` uvádí `phase=cancel`, `step=permission_wait`, `errorName=TimeoutError`, `elapsedMs=20566`; run_submit začal v 1068 ms, permission_wait v 7244 ms. Finální osmifázový report nevznikl.

## Co přesně dovoluje kód tvrdit

- `apps/desktop/src/smoke/run-r3-smoke.ts:18`: cancel používá jediný sdílený signál 25 000 ms, vytvořený před inicializací hostu; počátek měření diagnostiky je teprve na řádku 21. Údaj 20 566 ms tedy sám nedokazuje samostatný 20s timeout.
- Řádky 44–46: timeout je při čekání na pending permission či ukončení běhu. Kód dosud neprovedl answerPermission, čekání na PID, stop ani kontrolu stromu. Z tohoto selhání nelze vyvodit vadu ukončování procesů.
- `apps/desktop/src/main.ts:142` podporuje samostatný `--r3-phase=cancel`; `scripts/verify-packaged-r3.mjs:9` jej spouští s vnějším limitem 30 000 ms.
- `apps/desktop/src/testing/desktop-test-provider.ts:39–55`: cancel používá pevný scénář stream a demo provider; nevyžaduje placený model ani předchozí fáze ukládání klíče.

Hypotézy k rozlišení: vyčerpání sdíleného časového rozpočtu před zobrazením oprávnění; pomalá příprava runtime/běhu; nebo problém přechodu/projekce oprávnění. Přesná příčina dosud není potvrzená. Nelze ji připsat prostředí, modelovým nákladům ani aktualizaci závislostí.

## Nejmenší cílený protokol

Jediná fáze nad stejným ověřeným buildem, nový vlastní profil pod `.r3-artifacts/`, žádný přepis selhaných důkazů. Node 24.19.0 pouze přes lokální PATH. Před a po `verifyBuild()`, ASAR 609cb7face4ee36c6c2e5454a7b225a1501a25a614db72bf2a34cc560fb52196, EXE 904cba03c94c7e107aee3d2ef11c3a1cf5f74cc37484c1cafb0c088a695591d0, source ebd3f483f9ff9dee5c8a68891e296233b7400db820676367dacfe18bdbffb42d. Přes `scripts/with-system-awake.ps1` dočasný požadavek napájení. Host volá `runGate(build.executable,['--r3-smoke','--r3-user-data-dir='+profile,'--r3-phase=cancel'],{timeoutMs:30000,env:{ELECTRON_RUN_AS_NODE:undefined,CODRYN_DESKTOP_E2E:undefined}})`. Vnitřní 25s limit zůstává.

Po běhu zachovat report/failure/diagnostic, zapsat bezpečný souhrn, ověřit identitu buildu a nepřítomnost procesů podle vlastního profilu. Při dalším selhání nejdřív read-only časová rekonstrukce a bezpečné agregace databáze; žádný produkční fix bez koordinace. Jeden cílený úspěch nenahrazuje neúspěšnou osmifázovou invokaci.

## Skutečný cílený výsledek v1

Po `RUN_CANCEL_DIAG` proběhl právě jeden cílený cancel, **PASS**, exit 0; session 9632 skončila. Začátek 15:23:48.308Z, konec 15:24:04.018Z (15,710 s). Profil `.r3-artifacts/r5-cancel-diag-v1-HnxXrv` je nový a zachovaný. Spuštění přes původní CLI, původní `runGate`, 30s vnější / 25s vnitřní limit, Node host 24.19.0, dočasný požadavek napájení. Žádné jiné fáze, nový build, placený model ani klíč.

Report potvrzuje `passed=true`, `cancelTreePassed=true`, `noPlaintextPassed=true`, skutečný runtime Electron 43.10.1 / Node 24.24.0 / win32. `verifyBuild` před i po má totožné tři otisky uvedené výše. Host, log a původní výstup jsou `.r3-artifacts/r5-packaged-cancel-diag-2026-12-26-v1.{mjs,log,json}`. Bezpečná kopie s otisky ověřovacího kódu je [souhrn](r5-packaged-cancel-2026-12-26-v1-summary.json).

Read-only SQL bez payloadů a identit relací poskytlo [časovou osu](r5-packaged-cancel-timings-2026-12-26-v1.json):

| Bod | Původní neúspěšný cancel UTC | Nový cílený cancel UTC |
| --- | --- | --- |
| job created | 15:19:17.423 | 15:23:52.940 |
| job started | 15:19:27.066 | 15:23:57.100 |
| conversation.context_selected | 15:19:28.432 | 15:23:57.924 |
| context.assembled | není zapsáno | 15:23:59.948 |
| model.requested | není zapsáno | 15:23:59.950 |
| tool_call.waiting_for_approval | není zapsáno | 15:23:59.978 |
| tool_call.permission_decided | není zapsáno | 15:24:01.185 |
| tool_call.started | není zapsáno | 15:24:01.189 |
| agent_run.cancelled | 15:19:31.348 | 15:24:03.759 |

Původní job mezi created a started spotřeboval 9,643 s; nový 4,160 s. Původní zachované události neobsahují model.requested, dokončenou přípravu context.assembled ani čekání nástroje na schválení. Záznam permission_wait tedy označuje čekající smoke pozorovatel; nedokazuje selhání schvalovací odpovědi. Přesná pomalá operace uvnitř přípravy či přesné rozdělení nákladů host inicializace nejsou změřené. Úspěšný cílený běh závadu stabilně nereprodukuje a nepotvrzuje kauzální vztah k závislostem nebo prostředí.

[Ověření ukončení](r5-packaged-cancel-termination-2026-12-26-v1.json) v 15:24:44Z: úspěšný CIM dotaz, žádný proces s vlastním profilem/host skriptem, žádný ze dvou fixture PID živý, late-marker neexistuje. První CIM pokus v omezeném sandboxu byl odmítnut; jeho nula se nepoužívá jako důkaz. Platný je až následný povolený CIM dotaz.

## Klasifikace a další rozhodnutí

Cílený izolovaný cancel prošel na shodném buildu s nezměněnými limity. Původní osmifázová invokace zůstává FAILED; nový úspěch ji nepřepisuje a nenahrazuje kompletní desktopovou bránu ani neúspěšnou zdrojovou regresi. Přesná kořenová příčina původního timeoutu je otevřená; prokázána je fáze před modelem/oprávněním a vyšší doba přípravy jobu. Žádný produkční ani testový fix nebyl proveden; další běh nebo instrumentace vyžaduje koordinátorovo rozhodnutí.

## Druhá úplná invokace v2: nový neúspěch, jiná fáze

Tento oddíl doplňuje samostatný cílený PASS výše; nemění jeho výsledek ani původní FAILED v1. `.r3-artifacts/r5-app-followup-2026-12-26-v2.{json,log,mjs}` zachycuje celou R3 fázi za 125,617 s, výsledný `R3_GATE_EXIT_1`; vnitřní brána skončila `R3_GATE_TIMEOUT` při cancel. Session 27812 skončila exit 1. Desktop se nespustil.

Nový profil `.r3-artifacts/packaged-L2WY7r` má diagnostic `phase=cancel`, `step=cancel`, `TimeoutError`, `elapsedMs=23387`. Časy `steps` jsou **kumulativní od diagnostického startedAt**, nikoli délky kroků: permission_wait 5545 → permission_answer 21809 představuje čekání 16 264 ms; samotná answer trvala 821 ms do cancel v 22630; od vstupu cancel do diagnostic uplynulo 757 ms. Nešlo tedy o 16s provádění answerPermission. Timer 25 s vznikl před inicializací hostu, diagnostické měření až po ní; 23,387 s není nový limit.

[Nový bezpečný souhrn v2](r5-packaged-cancel-2026-12-26-v2-summary.json) obsahuje jen stavy, časy, identitu vlastněných procesů a přítomnost souborů, bez argumentů, textu zpráv či databázových payloadů:

- Job created 18:17:13.637Z, started 18:17:25.994Z: mezera 12,357 s.
- context.assembled 18:17:29.749Z, model.requested 29.752Z, model.response_received 29.790Z. Jde o pevný fake/demo provider; model.requested není doklad placeného síťového API volání.
- Čekání oprávnění 29.849Z, permission.decided 30.734Z, tool_call.started 30.738Z.
- Zachovaný job je stopping, command.run running, ended_at null; ownership stopped=0, žádný uložený stdout/stderr chunk. Při čtení chyběl pids.json i late-marker.
- Chybí r3-cancel.json, r3-failure.json i finální r3-report.json. Absence failure je slučitelná s ukončením rodičem dřív, než doběhl finally a outer catch; není to samostatný důkaz úspěšného cleanup.

### Vymezení místa a konkrétní mezery ověřovací brány

`run-r3-smoke.ts:49` nejprve čeká na pids.json, potom načte PID. Řádek 50 čeká na oba výstupy; teprve řádek 51 volá produktové stop a wait. V2 nedokládá dosažení tohoto explicitního stop. Pids soubor chybí a výstupy nejsou uložené; odpovídá to timeoutu při prvním čekání na PID, avšak jediný obecný diagnostic krok cancel nedokáže nezávisle určit přesný subawait.

`run-r3-smoke.ts:68` při chybě volá shutdown s vlastním limitem 10 s. `create-r3-infrastructure.ts:362` volá manager.shutdown; `run-manager.ts:58,62` nastaví stopping a abortuje běhový controller. Proto stav stopping sám nedokazuje dosažení explicitního testovaného stop. `r2-command-runner.ts:132,148,162` posílá cancel workeru při abortu, dovoluje spuštění pozastaveného cíle až po trvalém zapsání ownership a čeká na close workeru. Worker má vlastní ukončovací mechanismus (`r2-command-job.cs:333–345,378–421`); aktuální data sama neurčují, která operace spotřebovala čas.

Konkrétní ověřitelný problém hostní brány: `verify-packaged-r3.mjs:9` dává cancel vnějšímu procesu 30 s, zatímco vnitřní 25s deadline a následný až 10s cleanup nemají společně vyhrazený prostor. Vnější kill tedy může přerušit cleanup a zápis failure. Navíc `r3-run-gate.mjs:3` při timeoutu spustí taskkill a okamžitě rejectne bez čekání na taskkill nebo potvrzený exit dítěte. Promise timeoutu proto negarantuje dokončené ukončení vlastněných procesů. To je nezávisle doložitelná mezera ovladače; nejde o prokázanou příčinu pomalé přípravy jobu ani prokázanou chybu produktového zastavení stromu.

Žádný další runtime experiment, test, build ani změna limitu či kódu v této diagnostice neproběhly. Koordinátor samostatně zajišťuje kontrolu a případný bounded cleanup vlastněných procesů v2. Případná instrumentace konkrétních await operací nebo oprava hostní brány patří do samostatně koordinovaného úkolu.

Doplněné ukončení v2 od vlastníka validation_resume: eskalovaný read-only CIM obou přesných DB PID 63292 a 46300 potvrdil alive=false; žádný proces vlastního profilu ani stream-child/delayed-child, pids.json a late-marker absent. Dodatečné kill nebylo potřeba. Session 27812 skončila exit 1. Toto skutečné následné ověření nenahrazuje chybějící potvrzení ukončení přímo z timeout Promise brány.
