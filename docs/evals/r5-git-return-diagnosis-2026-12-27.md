# R5 — diagnostika Git návratu, 27. prosince 2026

Stav: připravená statická a historická diagnostika; nový desktop, nativní test ani build dosud neběžel. Produkční soubory, existující testy, manifest a lockfile se nemění. R4/R5 nejsou přijaté. Čteny AGENTS.md, PROJECT_CONTEXT.md, relevantní FR-VCS-03/05/07/09/20 aktuálního PRD v1.1, R4 akceptace a roadmapa.

## Nový rozlišovací nález

Historická DB `.r3-artifacts/git-uEFpAE/codryn.sqlite` byla otevřena pomocí Node 24.19.0 `DatabaseSync(...,{readOnly:true})`, včetně existujícího WAL. Čteny byly pouze názvy sloupců, stav, typ nástroje/události a čas; žádné arguments, payload, zdroje, klíče ani modelový obsah. Sandbox první čtení odmítl otevřít; stejné úzké read-only čtení po schválené eskalaci prošlo. DB ani historické reporty nebyly úmyslně zapisovány.

Všech **pět** vytvořených Git jobs má stav `finished`; všech pět `desktop_actions` je `finished`. **Šestý job nevznikl.** Pátý návrat obsahuje úspěšný audit `change.revert` a aplikovanou mutaci. Samotný nativní publish tedy není doložený jako zaseknutá operace. Původní neúspěch testu se tím nepřeznačuje na úspěch: UI dialog se v původním společném 60s limitu neschoval.

| Pokus | Job ended UTC | Revert audit started UTC | Revert audit succeeded UTC | Mezera ended → audit | Audit návratu |
| --- | --- | --- | --- | ---: | ---: |
| 1 | 22:14:55.069 | 22:15:03.446 | 22:15:05.131 | 8 377 ms | 1 685 ms |
| 2 | 22:15:38.676 | 22:15:46.247 | 22:15:47.746 | 7 571 ms | 1 499 ms |
| 3 | 22:16:23.355 | 22:16:34.377 | 22:16:36.226 | 11 022 ms | 1 849 ms |
| 4 | 22:17:17.490 | 22:17:27.542 | 22:17:29.304 | 10 052 ms | 1 762 ms |
| 5 | 22:18:20.607 | 22:18:32.124 | 22:18:34.070 | 11 517 ms | 1 946 ms |

Všechny časy jsou 26. prosince 2026. U pátého pokusu: `verification.recorded` 22:18:14.285, `agent_run.completed` 22:18:19.390, job ended 22:18:20.607, návrat audit started 22:18:32.124, mutation prepared 22:18:33.820, applied 22:18:34.025 a succeeded 22:18:34.070. Příprava po audit start trvá 1 696 ms, prepared → applied 205 ms, applied → succeeded 45 ms. Audit start je až uvnitř RevertChanges po preflightu a rezervaci; neoznačuje přijetí IPC požadavku. Mezera před ním směšuje UI, načtení diffu, preflight a další komponenty, které původní log nerozlišuje.

Původní `failed-5.png` ukazuje otevřený modal s tlačítkem „Vracení…“, bez zobrazené chyby. To je slučitelné s probíhajícím čekáním na odpověď i po aplikaci mutace, nikoli důkaz konkrétního čekajícího await. Pátý audit má verifiedMs 46 866 při 60 000ms case limitu; na zbytek UI návratu zbývalo jen 13 134 ms.

## Statická cesta a rozlišovací hypotézy

- `apps/desktop/src/ipc/r3-handler.ts:23,57`: `changes.revert` používá existující **10 000 ms** signal, nikoli 45s limit zdrojové Git fixture. Tento limit se nemění.
- `backend/infrastructure/src/create-r3-infrastructure.ts:340–351`: požadavek získá projektový lease, ověří busy/pending, znovu načte `diff`, zahájí desktop action, znovu vytvoří utility runtime, provede revert, dokončí action a **ještě před odpovědí UI čeká `refresh(project,signal)`**. Proto finished action neprokazuje, že UI dostalo odpověď.
- `create-r3-infrastructure.ts:161,334–350` a `create-r2-infrastructure.ts:143`: utility inicializace sama znovu pozoruje workspace přes `observer.inspect(new AbortController().signal)`; inicializace nepřebírá caller signal. Úzký kandidát pro následnou opravu je šíření nadřazeného signálu do inicializačního pozorování; příčinná souvislost s původním timeoutem zatím není změřená.
- `create-r3-infrastructure.ts:140–158`: pozorování používá sdílený in-flight scan/refresh; vlastní scanner má 5s signal. Následující caller může čekat na dřívější in-flight práci. Je nutné rozlišit čekání na rezervaci od vlastního scanu a Gitu.
- `backend/infrastructure/src/filesystem/workspace-access.ts` serializuje pozorování přes `ResourceBarrier`; revert provádí mutate rezervaci. `ProjectGitState.inspect` provádí bezpečné čtecí fáze identity/filtrů/statusu/identity; nezávislé sondy už používají `Promise.allSettled` a dočekají všechny děti. `runLocalGit` má 5s per-child limit a signal. Bez měření nelze vynechat opakované bezpečnostní kontroly ani připsat pomalost jednomu podprocesu.
- `apps/desktop/src/renderer/components/run-detail.tsx:15–17`: UI nejprve čeká changes.revert, pak zavře confirm a provádí reload. Snímek s pending modalem se vztahuje k čekání před `setConfirm(null)`; samotný pozdější UI reload nemá držet modal otevřený.

## Konkrétní mezera testovacího životního cyklu

`tests/desktop/r3-workflow.test.ts:16–57` nastaví `earlierAttemptFailed=true` teprve v asynchronním catch po odmítnutí právě čekajícího Playwright příkazu. Vitest vnější timeout 60s může skončit dříve a spustit pokus 6, zatímco catch pětky ještě neběžel. Test nemá explicitní vlastnictví rozpracované promise, abort ani dočekání operace před dalším případem. Záznam pětky končí až za 60 459 ms; šestka nemá backend job, což podporuje sekundární překrytí UI/testů. Tím není prokázána přesná příčina původní pomalosti.

Návrh pro čerstvého implementátora: synchronně evidovat vlastní rozpracovanou akci, při deadline zablokovat následné pokusy před návratem runneru, ukončit vlastní desktop/čekání a potvrdit drain před dalším případem/fixture cleanup. Zachovat 60s deadline i všechny baseline assertions. Regrese má deterministicky opožďovat vlastní akci a ověřit, že následující případ žádné submit neprovede a cleanup nepředbíhá akci; nemá maskovat chybu větším timeoutem. Příbuzná zdrojová fixture má samostatný již popsaný 45s-signal/30s-test cleanup problém; nejde o stejný konkrétní limit IPC.

## Minimální další měření po RUN_RETURN_DIAG

Před jakýmkoli cíleným desktop během po změně kritických závislostí musí vzniknout a projít nová build identita; historický ASAR `609cb7...52196` není čerstvý důkaz pro změněný lockfile. Historické reporty a profily se nepřepisují ani neotvírají aplikací.

Navržený úzký trace zapisuje pouze pevný phase token, elapsed/duration, outcome a syntetickou korelační identitu: UI return click, confirm, IPC begin, diff refresh/utility/diff end, utility init begin/end, revert preflight, reservation wait/acquire/release, audit begin, guard open/prepare/publish/close, actions.finish, post-refresh, IPC end a UI modal hidden. U Git sond jen kategorie příkazu, start/end a timeout, bez argumentů/cwd/stdout/stderr. Tak lze oddělit čas před samotným publish od post-refresh a limitu IPC.

Cílená validace má zachovat celý běžný případ a původní **60s case / 10s request / 5s child** limity, vlastní nový profil a ověřený build. Pokus 5 nebyl izolovaná fixture: následuje po čtyřech návratech nad stejným profilem. Samostatný filtr názvu pětky tedy nemusí reprodukovat historii; pokud je nutné zachovat tuto vlastnost, diagnostika provede nejvýše první pětici sekvenčně a zastaví při první chybě s dočekáním vlastní operace. Žádné slepé navyšování rozpočtu, placené API ani další celá brána nejsou touto přípravou spuštěné.

Úplná source regrese zůstává 965/6/4 failed, desktop v2 neúplný a failed; tři dokončené soubory 10/10 ani cílené guarded 13/13 a Git 3/3 nenahrazují chybějící úplný důkaz. Nový malý report sám nepotřebuje nativní test, build ani lint produkce.
