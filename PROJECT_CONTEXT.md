# Kontext projektu – maturitní práce

## Nezávislé podklady R5 a konečné balení

- Autor nyní požaduje pouze práci R5 nezávislou na R4, bez zásahu do R4/worktree.
  Další instalačka až na konci po integraci a ověření společného kandidáta;
  starý plán automatického make po UI sérii je tím překonaný. Do oznámení
  uvolněné paměti žádné další buildy, hotové kontroly neopakovat.
- [Uživatelská příručka](docs/defense/o1-user-guide.md) pokrývá instalaci,
  vlastní klíč, souhlas, oprávnění, návrat a diagnostiku. [Úplný checklist](docs/defense/o1-mandatory-acceptance-checklist.md)
  pokrývá všech 26 povinných AC, ale nezavírá R4 ani nepřenáší historické důkazy
  na nový zdroj. Finální matice všech M/O1 požadavků a praktická přijetí zbývají.
  Offline ZIP z předchozího kroku tyto pozdější dokumenty neobsahuje.
- Kontrola tohoto dokumentačního celku: checklist přesně odpovídá 26 povinným
  AC v PRD (bez rozdílů/duplicit), 113 místních odkazů existuje, `git diff --check`
  prošel. Runtime, typy, lint ani závislosti se neměnily; jejich dřívější kontroly
  se neopakovaly a žádný nový aplikační výsledek se netvrdí.

## Příprava UI návratu a offline podklady — 30. prosince 2026

- `c486275` odstraňuje druhou inicializaci pomocného runtime při UI návratu a dělá pravdivou hlášku částečného výsledku. Red 2 místo 1 → green 3/3 + 2/2 (idempotence, ruční změna, zrušení před actions.begin); UI 17/17, dotčené typy/lint a hranice závislostí 455/1704 PASS. [Důkazy a předání](docs/evals/r5-ui-preparation-offline-kit-2026-12-30.md).
- Nový package blokovala paměť: OOM 1536 MB, explicitní heap limit 1024 MB a následně přerušená relace při sériovém pokusu 1536 MB. UI série ani make nezačaly. Autor uvolní paměť později; další buildy se do té doby nespouštějí. Poslední package/instalačka `333853ce…` tuto novou opravu neobsahují. Historická příčina 9/10 není určená.
- Nezávisle hotový a ověřený `output/Codryn-O1-offline-eNfmWR.zip`: 31 souborů + manifest, počáteční fixture/lockfile, sedm označených historických snímků, postup a NOT_RUN formuláře. Reprodukovatelný skriptem `scripts/prepare-o1-offline.mjs`. Žádný model, instalátor ani osobní data v ZIPu. R4/R5 nejsou přijaté; orientační odhad kolem 70 % není akceptační metrika.

## Cílené návraty 10/10 a nová distribuce — 30. prosince 2026

- [Nativní backendové návraty 10/10 PASS](docs/evals/r5-return-repeat-installer-2026-12-30.md), 45,62 s: explicitně připravené čtyři změny, skutečný Windows guard/SQLite audit, úplné bajty a Git index, žádný model/UI/testovací příkaz. Limit 10 s pokrývá samotný návrat, nikoli R3 přípravu/IPC. Není to nová celá fake série; historické 9/10 zůstává FAILED.
- Nový EXE/ZIP z `npm run make`, commit `d1a49e4`, produkt `333853ce…` s diagnostikou `c579afe`. EXE/ASAR v ZIPu a NUPKG souhlasí 4/4; Setup `e4066512…`, ZIP `def40b43…`. Instalační EXE nebyl spuštěn. Ostatní hotové kontroly a package se neopakovaly.
- R4/R5 nejsou přijaté. Nová distribuce již obsahuje diagnostiku, ale neprokazuje odstranění historického selhání celého UI toku. Bez placených požadavků a zásahu do R4 nebo uživatelských souborů.

## Úspornější sestavení a cílený návrat — 30. prosince 2026

- [Package a desktop 1/1 PASS](docs/evals/r5-low-memory-return-2026-12-30.md): zdroj `3322849` včetně diagnostiky `c579afe`, produkt `333853ce…`. Dočasně jedna hlášená CPU pro minifikátor, Node halda 1536 MB a dva libuv pracovníci umožnili dokončit běžný package; produkční konfigurace ani zdroje se neměnily. Limity platily jen při sestavení, ne v desktopovém testu.
- Jediný běžný fake průchod bez sondy ověřil obě kontroly a úplný návrat čtyř souborů včetně `PriceCard.tsx`, původních bajtů a Git indexu. Případ 90,094 s, identita před/po souhlasí. Historické 9/10 zůstává FAILED a jeho příčina není potvrzená; žádná nová série ani make.
- Hotové statické kontroly se neopakovaly, placené požadavky ani zásah do R4 neproběhly. Aktuální package již diagnostiku obsahuje, stará instalačka nikoli. R4/R5 nejsou přijaté.

## Diagnostika návratu — 30. prosince 2026, `c579afe`

- [Opravy a ověření](docs/evals/r5-revert-diagnostics-2026-12-30.md): bezpečný kód odmítnutí se nově ukládá do SQLite auditu/události; GuardWorker dočítá stdout po `exit` a nepřepisuje konkrétní odpověď obecnou chybou. Obě chyby mají platný red/green test. Finální regrese 3/3, protokol 2/2, SQLite 3/3 a skutečný Windows guard 2/2; dotčené typy/lint a hranice závislostí prošly. Neznámý text se neloguje, ochrany ani limity se nemění.
- Nový package se nedokončil: první pokus narazil na OutOfMemory hostitelského PowerShellu, jediný opakovaný build přes cmd na V8 out-of-memory / exit 134. Desktopový případ nezačal. Další buildy se nespouštěly, cizí procesy se neukončovaly. Package `f00015fb…` ani stará instalačka novou opravu neobsahují.
- Historické 9/10 zůstává FAILED a jeho přesná příčina není prokázaná. Další krok je po vyřešení paměťové překážky jediný diagnostický package a cílený návrat s novým auditem; nikoli celá série. R4/R5 nejsou přijaté. Placené požadavky ani zásah do R4 neproběhly.

## Aktuální fake série selhala 9/10 — 30. prosince 2026

- [Jedna běžná série na `f00015fb…`](docs/evals/r5-current-ten-failed-2026-12-30.md): **9 passed / 1 failed / 0 skipped**, bez sondy, ručního resetu a náhradních pokusů. Devět úplných návratů; desátý skončil skutečným konfliktem po třech ze čtyř návratů, blokované `src/PriceCard.tsx`. Nejde pouze o načtení přehledu. DB i snímek jsou zachované; bajty a Git stav desátého případu se již neověřily.
- Audit posledního návratu uchovává jen `rejected`, nikoli konkrétní kód odmítnutí. Skutečná cizí změna ani příčina odmítnutí nejsou prokázané. Další krok je bezpečná diagnostika výsledku `PublishMutation` a řízené ověření posledního návratu, nikoli blind retry nebo větší timeout.
- Podmínka pro nový make nebyla splněná: **nová instalačka nevznikla**, starý EXE/ZIP zůstaly stejné a opravu `c9b92bf` neobsahují. Produkt se neměnil, hotové typy/lint/ostatní sady se neopakovaly, placené požadavky nevznikly. R4/R5 nejsou přijaté; R4 worktree a uživatelské soubory beze změny.

## Fronta workspace — cílená oprava 29. prosince 2026

- Nový aplikační balíček `f00015fb…` z `c9b92bf` prošel; jediný běžný fake průchod bez sondy **1/1**, případ 88,057 s, včetně obou kontrol a přesného návratu. Identita před/po souhlasí. Tento důkaz není nová série 10/10 ani přijetí historické chyby.
- `c9b92bf` sdílí pouze rozpracované Git kontroly stejného projektu a ruší jejich čekání po odchodu posledního odběratele. Zrušení se již nevydává za nedostupnou složku. Platný red 0/3 → green 3/3, související sada 19/19, celé typy, cílený lint a hranice závislostí 453/1679 prošly. [Měření, oprava a aktuální aplikační balíček](docs/evals/r5-project-inspection-2026-12-29.md).
- Jediná sonda starého produktu `35c79ed3…` zaznamenala 216 požadavků a čekání skenu 4,58 s za patchem a duplicitními kontrolami Gitu. Sama prošla 1/1; historický vizuální V1 tím není vysvětlený ani vyřešený. Limity se nezvyšují. Starší 10/10, HTTP 503, desktop 37 a snímky se nepřenášejí na novější produkt.
- Instalační EXE/ZIP z `9f0264d` zůstávají staré a `c9b92bf` neobsahují. Nový balíček a jeho jediný běžný fake průchod mají vlastní identity/výsledek v odkázaném reportu. Úplná regrese, nové 10/10 a celá desktopová brána se neopakovaly; R4/R5 nejsou přijaté. Žádné placené požadavky ani zásah do R4 worktree.

## Vizuální záloha obhajoby a otevřený timeout — 29. prosince 2026

- [Sedm skutečných snímků a oba pokusy](docs/evals/r5-visual-2026-12-29.md): V1 FAILED po prvním patchi na `R3_WORKSPACE_QUEUE_TIMEOUT` při přípravě modelového tahu; příčina čekání fronty není ověřená ani opravená. V2 PASS 1/1 včetně skutečných kontrol a přesného návratu. Úspěšné opakování neuzavírá nový stabilizační nález; dřívější 10/10 zůstává svým datovaným důkazem.
- Připravená lokální galerie 1280 × 720, [postup prezentace](docs/defense/o1-rehearsal-runbook.md), [dílčí index důkazů O1](docs/defense/o1-evidence-index.md) a [prompt pro oddělenou R4 session](docs/defense/r4-new-session-prompt.md). Snímky nenahrazují projektor, živé video ani zkoušku autora; dlouhý JSON testů se obtížně čte, diff má vlastní vodorovný posun.
- Produkt `35c79ed3…` a instalačka se nemění. Žádné nové placené požadavky ani opakování celé regrese. R4/R5 nejsou přijaté. Další runtime krok: cílená diagnostika vlastníka a uvolnění rezervace workspace, nikoli naslepo větší timeout nebo další celé série. Do R4 worktree tato práce nezasahuje.

## Přebalení a aktuální desktopové pokrytí — 29. prosince 2026

- Nový EXE/ZIP z `npm run make`, distribuční commit `9f0264d`, nyní obsahují produkt `35c79ed3…` včetně opravy `08c1a82`. Setup SHA-256 `b75a845a…`, ZIP `89f75666…`; EXE/ASAR v obou distribučních archivech odpovídají ověřené aplikaci (4/4). Instalační EXE se nespouštěl. [Identity a výsledky](docs/evals/r5-repack-desktop-2026-12-29.md).
- Desktopové pokrytí má **37 úspěšných případů v 11 souborech** z výslovně ověřených reportů stejného produktu, včetně převzatého R5 API/fake důkazu. Není to jeden nepřerušený zelený běh. Původní brána selhala na čtení zamčených Cookies za běhu; pokračování selhalo na skrytém panelu mapy. Opravy pouze testů mají nové 2/2 a 1/1, cílené typy/lint a zachované celé kontroly. R3 workflow nově prošlo Git 10/10 i non-Git 10/10. Úspěšné sady se neopakovaly, původní failed reporty zůstávají.
- Vznikl oddělený worktree `C:/Users/andre/.codex/worktrees/r4-final-security/Codryn`, větev `codex/r4-final-security`, základ `9f0264d`, lokální audit `ac91e5c`. Audit je pouze čtení; žádné nové runtime důkazy, instalace závislostí ani sloučení R4. [Předání další session](docs/defense/next-session-handoff.md).
- Úplná zdrojová regrese se neopakovala; starší 1063/0/4 je pro `28bf2d49…`. R4/R5 nejsou přijaté: bezpečnost A, živá série, čistý testovací účet a obhajobové důkazy zůstávají otevřené. Placené požadavky neproběhly.

## Simulace výpadku API a přechod na Demo — 29. prosince 2026

- Na hotovém produktu `35c79ed3…` prošla **1/1** řízená simulace HTTP 503 přes skutečný OpenAI adaptér a transport. Místní náhrada fetch zachytila jeden pokus a žádný nepředala síti; použil se pouze syntetický klíč. Po viditelném selhání bez zápisů test přes UI přepnul na Demo a stejný úkol ve stejném projektu/chatu dokončil včetně kontrol a přesného návratu. [Důkaz a hranice](docs/evals/r5-api-outage-2026-12-29.md).
- První test byl přerušen kvůli čekání na skrytou záložku; opravený V2 má vlastní PASS report. Cílené typy/lint a hranice závislostí prošly. Produkce se neměnila, build/full/fake 10/10 se neopakovaly, placené požadavky nevznikly. Jde o výslovné ruční přepnutí, nikoli automatický fallback nebo živý důkaz služby.
- R4/R5 zůstávají otevřené: bezpečnost A, celá desktopová brána, živá série, čistý testovací účet a obhajobové důkazy. Instalační EXE/ZIP stále neobsahují poslední runtime opravu; aktuální je ověřený aplikační package.

## Oprava sdíleného načítání a fake 10/10 — 29. prosince 2026

- `08c1a82` opravuje prokázaný přenos rušení prvního požadavku do dalších odběratelů celého `refresh`. Cílené testy **12/12**, skutečné návraty **3/3** (6 filtrováno), celé typy/lint/hranice závislostí a typy desktopového testu prošly. Produkční limity zůstávají stejné. Původní konkrétní R3_INTERNAL se sondou nezachytil, proto jej nelze kategoricky připsat tomuto mechanismu.
- Nový package `35c79ed3…` prošel běžnou fake sérií cenové kartičky **10/10**, bez skipů, sondy a náhradních pokusů. Každý běh ověřil skutečné kontroly, přehled, návrat, všechny původní bajty a Git index. Identita zůstala shodná. [Důkazy a omezení](docs/evals/r5-fake-ten-2026-12-29.md).
- Úplná regrese se podle zadání neopakovala; starší 1063/0/4 patří `28bf2d49…`. Instalační EXE/ZIP se nepřebalovaly a novou opravu zatím neobsahují. R4/R5 nejsou přijaté: bezpečnost A, celá desktopová brána, živý model/výpadek API, čistý testovací účet a obhajobové důkazy zůstávají otevřené. Placené požadavky neproběhly.

## Nový ověřený distribuční kandidát — 29. prosince 2026

- Nad společným produktem `28bf2d49…`, zdroj distribuce `59752aa`, prošly celé typy/lint/hranice vrstev, **úplná sériová regrese 1063/0/4** (1310,40 s), nová základní packaged sada **4/4** a `npm run make` s kontrolou shody. Setup SHA-256 `12f1a0ec…`, ZIP `9d2531c7…`. Instalační EXE nebyl spuštěn. [Výsledky, identity a omezení](docs/evals/r5-final-candidate-2026-12-29.md).
- Fake série na stejném produktu zůstává **failed: 1 passed / 1 failed / 8 NOT RUN**. Druhé načtení přehledu po potvrzeném návratu vrátilo `R3_INTERNAL`; DB potvrzuje dokončené návraty, nikoli bajtovou kontrolu druhého případu. Nový make má výslovný stav kandidáta se známou chybou. R4/R5 nejsou přijaté.
- Původní full 1062/1/4 zůstává failed. Přesunutí testu čtyř skutečných Webpack kompilátorů z 15s rychlé sady do existující 60s integrační sady má cílený 1/1 a novou úplnou regresi; produktový kód ani limity se nezměnily. Po souhlasu autora spuštěný npm audit nevrátil platný JSON; nové bezpečnostní počty chybějí. Placené modelové požadavky neproběhly.

## Diagnostika fake scénáře po finální regresi — 29. prosince 2026

- [Následné desktopové pokusy](docs/evals/r5-price-card-desktop-followup-2026-12-28.md) oddělují dvě chyby: návrat již potvrzených změn zastírala chyba dalšího čtení (`cc0e52e`), běžný fake průchod se zastavoval po timeoutu TS definice (V7, `b27471d`, bezpečná pevná hláška v DB). Instrumentovaný V6 prošel 1/1 včetně skutečných kontrol a návratu; běžný V7 selhal 1/1 před otázkou. Série 10/10 zůstává otevřená.
- Úzká oprava `4b15e5f` přidává při přesně rozpoznaném prázdném timeoutu jedno textové hledání a omezení přiznává v otázce. Nemění timeouty ani povinnost skutečných kontrol, čerstvého čtení před zápisem a návratu čtyř změn. Cílené testy přešly z 2 failed / 17 passed na 19/19 včetně skutečného hledání a obnovení poskytovatele po otázce; cílené typy/lint také prošly.
- Nový package `28bf2d49…` prošel. Běžná fake série **1 passed / 1 failed / 8 NOT RUN**: druhé načtení přehledu po potvrzeném návratu selhalo; DB potvrzuje obě dokončené úlohy a všechny záměry `applied`, původní bajty druhého případu už test nezkontroloval. Přesná příčina čtení zůstává otevřená. Nová úplná regrese **1062/1/4** (1349,84 s) selhala pouze na 15s timeoutu vytváření čtyř skutečných Webpack kompilátorů; celé typy/lint/hranice vrstev prošly. Připravuje se ověření správného zařazení tohoto testu do existující integrační sady, bez změny produktu. Nový make se nespustil.
- Poslední úplná regrese 1046/0/4 a instalačka patří staršímu `59b5678` / `0d20814d…`; novější produkční změny nepokrývají. R4/R5 nejsou přijaté. Žádné placené modelové požadavky.

## Finální regrese v3 a první pilot kartičky — 28. prosince 2026

- Nad `59b5678` / byte hashem `0d20814d…` prošla nová úplná sériová regrese **1046/0/4**, typy/lint/hranice vrstev a nový make EXE/ZIP. Identity odpovídají dřívějším desktop 3/3 a packaged 4/4; tyto sady se neopakovaly. Instalační EXE se nespouštělo. [Důkazy](docs/evals/r5-final-regression-installer-2026-12-28.md).
- První skutečný fake pilot cenové kartičky **selhal před otázkou**, krok 3, `R1_MODEL_ADAPTER_FAILED`, po dvou čteních a TS dotazu. Samostatná sonda konfigurace prokázala platnou definici s `limited/configured/dependency_unavailable` kvůli explicitním globálním typům, které guarded compiler nenačítá z node_modules. Měření je uložené; test sondy měl chybu úklidu, vlastní TEMP byl následně uklizen, kód archivován bez opakování. Připravuje se úzká oprava adaptéru; ta zneaktuální dosavadní produktové důkazy a musí mít nové ověření i distribuci.
- R4/R5 nejsou přijaté. Fake 10/10, živé demo, bezpečnost A, celá desktopová brána, čistý účet a obhajobové důkazy zůstávají otevřené. Žádné placené API požadavky.

## Desktop 3/3 po oddělení časových rozpočtů — 28. prosince 2026

- `e614638` odděluje frontu workspace (5 s) od čtení (5 s od rezervace); maximum společné operace před úklidem se mění z 5 na 10 s, vlastní limity volajících, IPC, příkazů a desktopu se nemění. 10/10 cílených testů prošlo. Nad byte hashem `0d20814d…` prošly typy/lint/hranice vrstev, nový package, packaged **4/4** a tři navazující Git desktopové případy **3/3** včetně návratu za 52,191 / 44,519 / 38,692 s. [Důkazy a omezení](docs/evals/r5-workspace-scan-budget-2026-12-28.md).
- Finální úplná sériová regrese **selhala 1044/2/4**: timeout `webpack-compiler-identity` a synchronizace nastavení ve `workspace`. Samostatné opakování 17/1 potvrdilo druhý problém. Následná oprava pouze testu čeká na načtení a skutečné uložení limitu; dva soubory prošly **18/18**, typy desktopu a lint také. Produkční zdroj se nemění; celá regrese se znovu neopakovala, failed zůstává failed. Starší 1044/0/4 níže patří zdroji před touto backendovou opravou.
- Nová instalačka nevznikla kvůli failed finální regresi. Starší EXE opravy neobsahuje. R4/R5 nejsou přijaté: bezpečnost A, celá desktopová brána, cenová kartička fake 10/10, živá série, čistý testovací účet a obhajobové důkazy zůstávají otevřené. PDF/ZIP beze změny; žádné nové placené API požadavky ani PR. Další krok je finální regrese po opravě testu, poté nový kandidát a skutečný průchod cenové kartičky.

## Úspěšná regrese a navazující timeout workspace — 28. prosince 2026

- UI oprava `f549a1a` slučuje 11 načítání diffu při 10 aktualizacích na jedno rozpracované a jedno nejnovější. 16/16 cílených testů prošlo. Nad byte hashem `33ffe301…` prošly celé typy/lint/hranice vrstev i **úplná sériová regrese 1044/0/4** bez chyb workerů. Nový package a základní packaged sada **4/4** prošly. [Důkazy a omezení](docs/evals/r5-diff-coalescing-2026-12-28.md).
- Desktop stále není zelený: **2/1**, 17 filtrováno. První dva návraty 57,919 s / 45,548 s; třetí vypršel před oprávněním, diagnosticky `TimeoutError` při přípravě modelového tahu. Zápis 4,574 s a chyba 0,493 s po něm odpovídají 5s limitu sdílené kontroly běžícímu už při čekání za zápisem. Přesný enqueue čas nebyl měřen; pokračuje řízený test oddělení fronty a čtení.
- Původní neúspěšné výsledky zůstávají. R4/R5 nejsou přijaté, instalačka nevznikla, placené modelové běhy neproběhly. Úspěšná zdrojová regrese sama neuzavírá desktop, bezpečnost A ani obhajobové brány.

## Diagnostika, záložní scénář a navazující kontrola — 28. prosince 2026

- Společná větev `codex/first-defense-finalization` nyní obsahuje bezpečnou diagnostiku interního selhání, opravu přenosu rušení mezi odběrateli sdíleného čtení a samostatné rozlišení pětisekundového timeoutu. Nový balíček pochází z `9d1c766`, produkční byte hash `1ca8b6b8…`. [Výsledky a omezení](docs/evals/r5-finalization-followup-2026-12-28.md).
- Celé typy, lint a hranice vrstev prošly (449/1659). Jedna úplná regrese **selhala 994/8/4**, navíc tři workery nenastartovaly. Čtyři chyby byly zastaralá očekávání migrace 18 z UI větve; opravily se pouze testy. Následná sériová sada prošla **98/0/1**, samostatný skutečný test šifrovaného úložiště **2/2**, dodatečné typy/lint také. Tyto výsledky nenahrazují failed full běh.
- Nový desktop nevyhodil zachycenou interní chybu a agent dokončil ověřenou změnu, ale první Git případ **selhal na 60s limitu při čekání na načtení diffu** (oprávnění 41,803 s, ověřeno 53,668 s). `change.revert` se vůbec nevyžádal. Další dva vybrané případy neběžely, 17 filtrováno. Původní občasná chyba není prokázaně odstraněná; další krok je měřit čekání na čerstvý diff, nikoli naslepo zvyšovat timeout.
- Cenová kartička má [samostatný offline lockfile](docs/evals/r5-price-card-standalone-2026-12-28.md) a [zapojený záložní model](docs/evals/r5-price-card-provider-2026-12-28.md), který pokračuje po otázce a vydává čtyři omezené patche. Emitované změny prošly typy/buildem a 10 testy v samostatné kopii. Skutečné nástroje/otázka/oprávnění/návrat v desktopu a fake série 10/10 zůstávají neověřené.
- R4/R5 nejsou přijaté. Bezpečnost A, úspěšná úplná regrese, hlavní živé/fake demo, čistý testovací účet a obhajobové důkazy zůstávají otevřené. Nová instalačka nevznikla; starší kandidát tyto opravy neobsahuje. Původní PDF/ZIP beze změny. Autor výslovně povolil push společné větve; PR ani nové placené modelové požadavky se neprovádějí.

## Společný kandidát a cílený desktop — 28. prosince 2026

- Ze společné větve codex/first-defense-finalization vznikl nový balíček s UI 96cc68e i R5 opravami; distribuční kandidát EXE/ZIP je svázaný s commitem 97412f2 a produkčním byte hashem 86af6b53.... Guard, ASAR/EXE a hashe artefaktů prošly; instalační EXE nebylo spuštěno. [Výsledek a provenance](docs/evals/first-defense-build-desktop-2026-12-28.md).
- Typy, lint a hranice vrstev prošly (446 modulů / 1636 vazeb). Nová packaged sada prošla 4/4 a desktop adverse 4/4, včetně pádů hosta a citlivých dat. Úzké testové opravy c50772d a 97412f2 řeší chybějící adresář v čerstvém workspace a navigaci nového UI; nemění produkt ani časové limity. Starší failed pokusy jsou zachované.
- Git série **selhala**: 2 případy passed, třetí timeout 60 s při čekání na oprávnění; další dva vybrané případy NOT RUN, 15 případů filtrováno. Read-only DB prokazuje dřívější R1_INTERNAL_ERROR po třetím nástroji ve stavu waiting_for_model. Příčina není zjištěná; nestačí zvýšit timeout nebo znovu pustit celé sady. [Snapshot a časování](docs/evals/first-defense-git-timeout-2026-12-28.json).
- Jde o kandidáta se známou regresí, nikoli přijetí R4/R5. Plná regrese, skutečné/fake R5 demo 10/10, bezpečnost varianty A, čistý testovací účet a obhajobové ověření zůstávají otevřené. Vlastní procesy 0, původní PDF/ZIP beze změny; žádné nové placené API požadavky ani push/PR. Další krok je cíleně zjistit původ R1_INTERNAL_ERROR třetího navazujícího Git běhu.

## Konsolidace před první obhajobou — 27. prosince 2026

- Autor zastavil další experiment s izolací a požádal o jedinou společnou finalizační linii. Základ je **codex/first-defense-finalization**, aktivní pracovní adresář je hlavní složka projektu. Obsahuje R5 be64b51 a celou dokumentační větev e25592f, tedy i UI 96cc68e a konzultaci ccc1e63. [Závazný zdroj a role starých větví](docs/first-defense-source.md).
- Nový token preflight nevytvořil kód ani nespustil nativní proces. R4/R5 zůstávají otevřené. Původní instalačka z bezpečnostní větve **neobsahuje nové UI**; její testy níže jsou historie této konkrétní identity. Společný strom prošel v integračním worktree před přepnutím cílenými 199/199 testy ve 44 souborech. Merge 9477116 je nyní v hlavní složce; npm ci a distribuční guard 8/8 prošly. Aktuální hlavní složka má byte hash 86af6b53... po Windows checkoutu; nový balíček ještě nevznikl a potřebuje vlastní důkaz. [Integrační výsledky a limity](docs/evals/first-defense-consolidation-2026-12-27.md).
- Konflikty zachovávají obě historie v tomto kontextu a kombinují R5 kontrolu živé DB/úplného profilu po zavření s novou UI záložkou Aktivita. Původní ostatní worktree, referenční PDF/ZIP ani chráněné příklady se nepřepisují.

## Navazující kritické závislosti a diagnostika R5 — 27. prosince 2026

- Kandidát Forge 8.1.2 s úzce omezenými přepisy node-gyp 13.2.0 a webpack-dev-server 6.4.1 má platný audit **0 critical / 10 high / 16 moderate**. Skutečné přeložení vlastního nativního modulu a načtení v Electronu prošlo. Nový aktuální balíček, distribuční EXE/ZIP a základní packaged sada 4/4 prošly; úplné aplikační regrese zůstávají otevřené. [Důkazy a neúspěšné pokusy](docs/evals/r5-critical-dependencies-2026-12-27.md).
- Oprava rušení inicializace utility runtime je v `a35163b` (8/8 cílených testů); předání explicitní izolace konfigurace Gitu do R0 je v `0d0b39c` (4/4). Globální kontroly v4 prošly: typy, lint, hranice vrstev 433/1590 a 84/84 cílených testů. Neprokazují odstranění původního 60s timeoutu ani úspěšnou úplnou regresi. [Inicializace](docs/evals/r5-init-cancellation-2026-12-27.md), [R0](docs/evals/r5-r0-git-environment-2026-12-27.md).
- Izolovaná HMR zkouška v1 selhala; prokázána kolize názvů renderer/preload kompilátorů přidělovaných Forge. Úzký sdílený plugin opravuje názvy i závislosti skupin. Skutečný v2 průchod prošel: IPC, zmrazený bridge, změna DOM bez navigace, obnova fixture, úklid stromu a uvolnění obou portů. Používá stejný produkční helper; následné globální typy, lint, hranice vrstev 435/1594 a nový test 1/1 prošly. Produkční CSP ani Node oprávnění se nemění. Neuzavírá známou blokaci HMR produkční CSP. [V2](docs/evals/r5-critical-dependencies-forge-hmr-2026-12-27-v2.json).
- R4/R5 nejsou přijaté. Varianta A zůstává závazná, izolace libovolného schváleného shellu není hotová. Autor odmítl reinstalaci OS; AC-O1-01 vyžaduje čistý testovací účet Windows 11. Připravené přemístěné spuštění s novými profily aplikace toto kritérium nenahrazuje; první skutečné R0/R3 spuštění mimo repozitář prošlo se shodou všech 242 souborů. Živé modelové požadavky ani push/PR nebyly spuštěné. [Příprava ověření](docs/evals/r5-relocated-app-2026-12-27.md).

- Cílená desktopová Git série na novém balíčku prošla **5/5**, dalších 15 případů přesně filtrováno. Zahrnuje historicky problémový pátý návrat, zachovává společnou historii a původní 60s limit. Neprokazuje příčinu historického selhání ani celou desktopovou bránu. [Nové časy a omezení](docs/evals/r5-git-first-five-2026-12-27.md).

## Navazující bezpečnostní ověření R5 — 26. prosince 2026

- Kompatibilní opravy závislostí jsou v `24f632a`; skutečný Electron je 43.10.1. Nejnovější typy, lint a hranice závislostí prošly (427 modulů / 1 568 vazeb). Platný audit má 68 položek: 2 critical, 44 high, 19 moderate, 3 low; critical tar a websocket-driver zůstávají otevřené. [Kontroly](docs/evals/r5-final-static-checks-2026-12-26.md), [audit](docs/evals/r5-compatible-tooling-updates-2026-12-20.md).
- Varianta A a plný PRD v1.1 platí. AppContainer diagnostika není produkční izolace; FR-VCS-20, vlastnictví náhradního indexu, okno výměny metadat a obnova agenta po pádu zůstávají otevřené. Oprava validační brány `38f85e5` ověřuje ukončení vlastního procesního stromu po timeoutu, nikoli bezpečnost libovolného shellu. [Rozsah a důkazy](docs/evals/r5-security-followup-2026-12-26.md).
- Nová úplná zdrojová regrese selhala **965 passed / 6 failed / 4 skipped**; cílené guarded 13/13 a Git 3/3 ji nenahrazují. Nový balíček a základní packaged sada 4/4 prošly, obě celé osmifázové R3 série selhaly. Staré 971/0/4 a desktop 36/36 patří historickému buildu. [Aktuální validace](docs/evals/r5-runtime-validation-2026-12-26.md).
- Desktop v1 selhal 3/1 na živém scanu; oprava `f88f7e3` prošla cíleně 1/0/3 filtrem a v nové celé sadě adverse 4/4. **Desktop v2 selhal a je neúplný**: tři dokončené soubory mají 10 úspěšných případů, workflow byl přerušen po Git timeoutu při návratu změny a šest R4 souborů neběželo. Příčina není prokázaná; další krok je měření částí návratu a ověření ukončení operací po timeoutu. [Výsledek a omezení](docs/evals/r5-runtime-desktop-v2-2026-12-26-summary.json).
- Autor schválil cenovou kartičku s 10% slevou a zaokrouhlením 105 → 95 Kč. Offline podklady `9fd9b5b` prošly 11/11 kontrolami; nejde o hotové živé/fake demo v Codrynu. R4/R5 nejsou přijaté: čisté Windows 11, 10/10, výpadek API, povinná evidence, projektor, video a generální zkouška zůstávají otevřené. Nové placené požadavky ani push/PR neproběhly. [Příprava a zbývající kroky](docs/r5-readiness.md).

## Navazující stabilizace R4 → R5 — 20. prosince 2026

- Cílené opravy `e2c08d3` zrychlují nezávislé čtecí Git sondy bez zvýšení produkčních limitů, odmítají neakční stage/unstage před vytvářením zápisových zdrojů a odlišují interní Windows událost `.git` od skutečné změny metadat. Pádové testovací hosty nově používají bundlování místo nefunkčního importu zdrojového koordinátoru. Cílené sady prošly; podrobnosti a hranice důkazů jsou v [navazujícím záznamu](docs/evals/r4-stabilization-followup-2026-12-20.md).
- První nová úplná regrese skončila 959 passed / 10 failed / 4 skipped, bez chybějících workerů. V3 byl přerušený bez závěrečného reportu. V4 skončil **969/2/4 za 3 606,80 s**; běh zasáhl moderní úsporný režim Windows 16:25–17:01, ale dřívější rename-stage timeout nemá potvrzenou příčinu. Samostatný sériový **v5 prošel 971/0/4 za 1 238,63 s**, s dočasným napájecím požadavkem a bez souběžných experimentů. Celý Git soubor prošel 47/47. Čtyři skipy jsou tři packaged přepínače a jeden symlink test závislý na Windows oprávnění. Žádný starší failed výsledek není přeznačený na úspěch; další důkazy aplikace se vážou na nový balíček.
- Autor zvolil **A — zachovat plnou záruku a ověřit izolaci**. [Rozhodnutí](docs/decisions/r5-shell-git-boundary-options.md) nemění PRD v1.1. Tři [experimentální AppContainer politiky](docs/evals/r5-appcontainer-protocol.md) nad vlastními dočasnými projekty celkově neuspěly. Některé negativní souborové kontroly, potomek a TypeScript prošly, ale kompatibilita nástrojů a celá bezpečnostní matice zůstávají otevřené. Produkční sandbox nebyl přidán; varianta B není schválená.
- Síťový audit npm nově doběhl: **76 zasažených položek, z toho 6 critical a 39 high**. [Třídění](docs/evals/r5-dependency-triage-2026-12-20.md) odlišuje produkční Zod, distribuovaný runtime Electron i vývojové nástroje. Lockfile se nezměnil a aktualizace zůstávají samostatnou povinností. Úspěch typecheck/lintu/hranice vrstev tento audit nenahrazuje.
- R4 ani R5 nejsou přijaté. Nově vznikl [podklad pro vysvětlení architektury](docs/defense/o1-architecture-notes.md), nikoli evidence generální zkoušky. Žádné placené modelové požadavky se nespustily.
- Nový vývojový balíček má produkční hash `6efa4de...108a9`, shodný s v5. Prošly packaged testy 4/4 a všech osm R3 packaged fází v jediném příkazu. Konečný **desktop v4 prošel 36/36 ve všech 10 souborech, bez skipů**, včetně R3 Git i non-Git 10/10. Brána (`419602c`) má 600 s na soubor / 25 min celkem, kontrolu úplnosti a stejného buildu; workflow sdílí původní 60s limit celého případu. Předchozí pokusy v1–v3 zůstávají failed a jsou vysvětlené v navazujícím záznamu. Produkce se po sestavení neměnila. Jde o vývojový důkaz, nikoli novou R5 demonstraci nebo přijetí.
- Nová lokální TypeScript evaluace prošla **19/20 při minimu 18**, na stejné produkční identitě. `refs-alias` vrací navíc `src/index.ts:1:23`; očekávání se nepřepsalo a rozdíl zůstává k posouzení. [Nový report](docs/evals/r4-ts-queries-stabilization-2026-12-20.json) není živý modelový důkaz.

## Bezpečnostní diagnostika R4 a příprava R5 — 20. prosince 2026

- Navázání z ověřeného mainu `611bc20` probíhá odděleně od UI větve. R4 ani R5 nejsou přijaté; sloučení R4 do mainu zůstává integrací rozpracovaného základu.
- Nová reprodukce úložiště klíčů prokázala pět timeoutů ACL ověření. Přímé čtení vlastníka a pravidel jako SID přes .NET odstranilo zbytečné načítání cmdletu a převody jmen; limit 5 s i odmítnutí nebezpečných oprávnění zůstávají. Diagnostické kategorie neobsahují výstupy procesů ani citlivá data. Skutečné cizí allow ACE odmítne zápis bez nahrazení uloženého klíče.
- Cílená sada Gitu prošla 27/27. TypeScript non-Git průchod prošel; Git průchod dvakrát selhal, izolovaně ve fázi `wait-permission-0`. Konkrétní původ vnitřního timeoutu není potvrzený. Tyto výsledky nenahrazují neúspěšnou úplnou regresi, desktopovou bránu ani otevřené Git bezpečnostní podmínky.
- Nový balíček prošel sestavením, pěti packaged fázemi klíče a cíleným desktopovým testem ukládání/restartu/nahrazení/odstranění (1 passed / 1 skipped filtrem). Celá packaged invokace selhala v Git workflow na `permission_answer` s timeoutem; non-Git a cancel se v ní neprovedly. Přesná identita a omezení jsou v diagnostickém záznamu. Typy, lint a hranice závislostí prošly; síťový audit npm nemá platný výsledek kvůli `ECONNRESET`.
- Výsledky, neúspěšné pokusy a hranice důkazů jsou v [diagnostickém záznamu](docs/evals/r4-security-diagnostics-2026-12-20.md). [Příprava R5](docs/r5-readiness.md) odděluje dosavadní technické fixture od nutného shodného živého/fake dema, čisté instalace, videa a generální zkoušky. Nové placené požadavky nebyly autorizované ani spuštěné.
## Hlavní UI a lokální koncepty — 16. prosince 2026

- Autor po hloubkovém UI review výslovně zvolil ukládání rozepsaných konceptů lokálně přes backend až do odeslání nebo výslovného smazání. Koncept je po chatu, zahrnuje text, reference, postup a metadata nejistého odeslání; obsah referencovaných souborů se do konceptu nekopíruje.
- Migrace 18 a úzké validované IPC zachovávají backend jako zdroj pravdy a renderer bez Node API. Verze chrání novější koncept před opožděným přepsáním či smazáním. Při náhlém výpadku není garantována editace, která ještě nedorazila do backendu.
- Reakce na review, aktuální lokální commity, automatické kontroly i skutečné vizuální pokrytí a jeho omezení jsou v [záznamu úprav UI](docs/design/reviews/2026-12-16-ui-review-followup.md). Výchozí skóre 24/40 nebylo po opravách znovu měřeno; nejde o přijetí celého R4.
- Navazující sjednocení odsazení a prosincové stavy agenta používají backendový souhrn posledního či aktivního běhu i v seznamu chatů; dokončení se nevydává za ověření výsledku. Zjištění, vizuální průchod a omezení jsou v [review odsazení a stavů agenta](docs/design/reviews/2026-12-16-spacing-agent-states.md).

## Integrační review R4 — 12. prosince 2026

- Autor výslovně schválil začlenění rozpracovaného R4 do `main` jako použitelného vývojového základu, pokud krátké review neodhalí zásadní překážku. Nejde o přijetí R4, splnění celé O1 ani povolení přeskočit bezpečnostní dokončovací brány.
- Po aktualizaci vzdálených referencí má `main` (`281b6b7`) stále tři lokální commity nad `origin/main` (`6136601`). `codex/r4-user-driven-design` (`faf2579`) je předkem `codex/r4-git-crash-recovery` (`c32cd2a`, dalších 38 commitů); novější větev obsahuje také celý lokální `main`. Integrační větev `codex/r4-integration-review` vychází z `c32cd2a`, bez přepisování historie a bez vynechání těchto změn.
- Povinná následná práce a podmínky dokončení jsou v [roadmapě](docs/product/ROADMAP.md#r4-integration-followup), [předání Gitu](docs/r4-git-handoff.md) a [akceptaci R4](docs/r4-acceptance.md). Úplná neúspěšná regrese 879/25 a neúspěšná desktopová brána nejsou nahrazené cílenými úspěchy. Starší balíčky nedokládají aktuální zdrojový stav.

## Opakovaná živá evidence R4 — 22. listopadu 2026

- Samostatná následná diagnostika v2 s capem 0,10 USD / 24 požadavků prošla 1/1; v3 zůstává 5/6 a její neúspěch se nenahrazuje. Devět požadavků má známý horní odhad 0,003024 USD a rezervaci 0,04767325 USD. Včetně všech minulých rezervací činí konzervativní součet 0,544470375 USD z 0,60 USD. Pokus větší cap nevyužil a neprokazuje jeho příčinný účinek. Důkaz je oddělený v `docs/evals/r4-storage-v2-supplemental-summary-2026-11-22.json`.
- Předem zmrazená série v3 na `80d4e92` dosáhla 5/6: ukládání s otázkou 1/2, oprava po neúspěšném testu 2/2, navazující chat po ruční změně zdroje 2/2. První ukládací slot zastavila konzervativní rozpočtová rezervace před testy. Všech šest pokusů je zachováno bez náhrad; 43 API požadavků má známou spotřebu, 36/36 návrhů bylo platných a obsloužených backendem.
- Ověření oficiální ceny cache writes vedlo před sérií k sazbě 0,125 USD za milion všech vstupních tokenů pro horní odhady a rezervace. Historický konzervativní základ je po opravě 0,27022725 USD; nové známé horní odhady činí 0,01430175 USD a nové rezervace 0,226569875 USD. I se všemi rezervacemi jde o 0,496797125 USD z autorizovaných 0,60 USD. Nejde o fakturu.
- Host offline po cenové opravě 3/3, cílené testy 38 passed / 1 skipped, typy/lint/závislosti prošly. Úplná sada po dřívější opravě jednoho testu znovu neběžela. Šest syntetických pokusů neprokazuje obecnou spolehlivost ani celé R4, osobní přijetí či nový GUI průchod. Důkazy, otisky i omezení jsou v `docs/r4-eval-report.md` a `docs/evals/r4-live-reliability-v3-summary-2026-11-22.json`; `FR-LLM-12` a `AC-O1-25` zůstávají otevřené.

## Směr R4 — 10. listopadu 2026

- Autor zvolil plánování R4 přes běžný uživatelský úkol: vlastní prompt v malém TypeScript/React projektu se skutečným modelem a postupné doplnění kontextu, strukturálních nástrojů, relevantního ověření a lokálního Gitu.
- Autor výslovně chce, aby další prompt v témže chatu navazoval na předchozí obsah už v R4. `FR-CHAT-06` z PRD v1.1 má nejzazší etapu ŠF; jde o dřívější dodání, nikoli změnu jeho požadovaného chování. Historie musí být omezená, dohledatelná a nesmí vydávat staré soubory nebo výstupy nástrojů za aktuální stav projektu.
- Návrh je v `docs/superpowers/specs/2026-11-10-r4-user-driven-alpha-design.md`. R3 je sloučené do `main`, ale jeho osobní přijetí a vypsané důkazní mezery zůstávají otevřené; plán R4 je nesmí automaticky označit za splněné.

## Doplnění R3 — 8. listopadu 2026

- Autor dočasně odložil osobní průchod. Checklist zůstává nezaškrtnutý. Další fáze a plánování dodatečných funkcí mají navázat po sloučení PR.
- Vizuální doplněk přidal 42 snímků sedmi stavů na B5. Oprava panelu změn ukončuje indikaci načítání po chybě a vysvětluje prázdnou sadu. Oba opravené stavy mají 12 snímků na novém balíčku. Prošly typy, lint, hranice závislostí a 7 cílených testů panelu.
- V novém balíčku byl před dokončením příkazu vidět stdout i stderr. Tab a Enter zastavily původní strom procesů, stav potvrdil backend i kontrola identit procesů. Text skutečného modelu se objevil 4,691 s před koncovou událostí poskytovatele. Jeden požadavek měl odhad nákladu 0,0004403 USD. Přechodné „Zastavování…“ nebylo při průchodu vykreslené.
- Evidence je v `docs/superpowers/plans/2026-11-08-r3-e3-visual-followup.md` a `docs/superpowers/plans/2026-11-08-r3-e3-stream-followup.md`. Důkazy dřívějších bran zůstávají vázané na svůj balíček.

## Aktuální stav R3 — 1. listopadu 2026

- R2 je sloučené v `main`; R3 je rozpracované na `feat/r3-electron-workspace`, implementační checkpoint `ed9092c` z 11. října. R3 už obsahuje produkční služby, desktopovou integraci a React pracovní plochu; nejde pouze o plán.
- Autor schválil lesní zelenou, panely a zaoblení v obou motivech; viz `docs/design/r3/baseline.md`. Toto rozhodnutí neznamená finální design ani přijetí celé aplikace.
- První bod pokračování byl 29. října ověřen beze změny produkčního kódu či testů: typecheck, lint a check:deps prošly (297 modulů / 895 vazeb), úplná testovací sada 601 passed / 3 skipped. První cílený hostní běh měl timeout Git varianty R3; izolované opakování i následná úplná sada bez souběžných kontrol prošly. Příčina timeoutu není potvrzena.
- Bod 2 je opravený a ověřený: chybný start používá stejnou IPC validaci jako běžný provoz, test/smoke profily odmítají junction/symlink aliasy a chyba sestavení běhu má trvalý bezpečný důvod včetně rozlišení zastavení. Úplná sada po změnách prošla 612 passed / 3 skipped; typecheck, lint a check:deps také (300 modulů / 911 vazeb). Samostatný code review neměl důležitý nález.
- Bod 3 implementoval subagent s čistým kontextem: dostupné R0 diagnostiky, návrat z vytížených nastavení k běhu i po obnově rendereru, editovatelný retry s idempotentní obálkou a odolné stránkování aktivity. Nezávislé review našlo jednu ztrátu novějšího konceptu při opožděném potvrzení; regrese, oprava a omezené opakované review ji uzavřely. Závěrečná úplná sada 632 passed / 3 skipped, typecheck/lint/deps prošly (306 modulů / 928 vazeb).
- Vizuální QA přes Playwright MCP pokrylo 900×640, 1280×800 a 1440×900 v obou motivech, 14 screenshotů a nulové horizontální přetečení/konzolové chyby. Použity byly produkční komponenty se syntetickými IPC daty; nejde o nový Electron/packaged/live důkaz. Pro návrat po obnově přibyl úzký validovaný `run.active` vracející jen backendovou navigační identitu, bez scanu historie nebo souborů.
- Bod 4 implementovali dva subagenti s čistým kontextem a ověřilo nezávislé review: trvalý stream/redakce, HTML jako text, 147 skutečných aktivit, secret-store verze/fault/race včetně fsync a skutečný pád hlavního Electron procesu během příkazu i modelové odpovědi. Opravená je pravdivost zkrácení výstupu, práce s verzí klíče po selhání DB metadat a důvod automatických oprávnění. Příkazový strom po pádu zanikl za 97,339 ms; restart neopakoval model ani nástroje. Úplný scan po restartu/zavření zkontroloval 46 souborů v UTF-8/UTF-16LE bez nálezu či vynechání. První test omylem ukončil Windows launcher; oprava pozorovatele nevyžadovala změnu produkčního procesního workeru.
- Závěrečná běžná sada bodu 4 prošla 656 passed / 3 skipped, typecheck/lint/deps také (307 modulů / 939 vazeb). Čerstvý package a jeho zdrojový/ASAR/executable hash jsou ověřené. Cílený Electron důkaz tvoří tři úspěšné scénáře a úspěšné cílené opakování čtvrtého po odstranění nepovinného screenshot timeoutu; samostatně prošla obnova čekajícího schválení. Nejde o 4/4 v jediném příkazu. Tři mezery testového důkazu z review jsou opravené a uzavřené, bez otevřeného důležitého nálezu.
- Bod 5 je doložený agregátem skutečných fází: čerstvý finální package, všech 8 R3 packaged fází včetně cancellation, packaged R0/R2 a kompletní desktopová sada 30/30 v jediném příkazu (401,71 s), včetně 10 Git a 10 non-Git workflow nad zachovanými profily. Finální source hash je `82eebf763379e3d9d094e7f97359968dddc095d308f5c16e563319836238b388`, ASAR `630361f2b1bb19b6757094eb5f2dfde2a2c1b70af56700fcdf7e48c6dc445773`. Úplný scan packaged profilu po ukončení procesů prošel v UTF-8/UTF-16LE: 53 souborů, bez nálezu a bez vynechání. Ověřena je shoda všech 5 přibalených workerů se zdroji, font a licence.
- Bod 5 sjednotil starší secrets test a odkryl pořadí busy kontroly: druhý úkol nad aktivním projektem nyní vrací busy před demo preflightem; opakované shodné požadavky i mismatch zůstávají zachované včetně souběhu. Dvě bariérové regrese a omezené opakované review uzavřely souběžný nález. Běžná sada po opravě prošla 658 passed / 3 skipped, typecheck/lint/deps také (307 modulů / 942 vazeb), R1/R2 opakovatelnost 1/1 a 20/20. Tyto fáze předcházejí poslední změně pouze výplně syntetické cancellation fixture; finální packaged i desktop důkazy jsou po ní nové.
- Bod 6 doplnil README, architekturu, akceptační matici 108 M/O1 a 26 AC, prázdné schéma/šablony a nezaškrtnutý osobní checklist. Skutečné packaged vizuální QA B5 má 67 unikátních PNG, 19 klávesnicových záznamů a žádné horizontální přetečení či konzolové chyby. Nepokryté stavy a neúspěšný dodatečný command-stream pozorovatel jsou vypsané v `docs/superpowers/plans/2026-11-01-r3-e3-visual.md`; celou vizuální E3 kontrolu tím neuzavíráme.
- Čerstvý živý GUI protokol poslední série dosáhl 4/5; dvě předchozí celé série 0/5 kvůli chybám testovacího ovladače jsou zachované. Čtvrtý návrat poslední série nebyl ovladačem vůbec vyžádán, nešlo o prokázané selhání produkčního revertu. Všechny usage jsou známé: souhrn všech 70 HTTP požadavků má odhad 0,0102730 USD a konzervativní rezervu 0,203958501 USD z autorem povolených 0,25 USD. Klíč z místní `.env` není v publikované evidenci; scan zavřených profilů pokryl 1007 souborů bez nálezu. Driver vynucoval vlastní časovou/finanční bránu a nahrazoval native dialogy, nejde o dodanou finanční funkci GUI. Viz `docs/evals/r3-desktop-2026-11-01.md` a validované JSON protokoly. Živý stream před dokončením zůstal nezměřený; tento početní výsledek AC-O1-04 nenahrazuje celé E3 ani osobní přijetí.
- Důkazy a omezení bodů 1–5 jsou v dosavadních datovaných reportech; souhrn bodu 6 je v `docs/superpowers/plans/2026-11-01-r3-step6-handoff.md` a `docs/r3-acceptance.md`. Seznam zbývající práce zůstává v `docs/superpowers/plans/2026-10-11-r3-progress.md`. V bodu 6 zbývá osobní průchod a uzavření vypsaných vizuálních/streamových mezer; bod 7 zatím nelze označit za splněný.
- Dva jednotlivé příkazy `verify:r3` v bodu 5 skutečně selhaly a jejich reporty zůstávají failed; úspěšný agregát po úzkých opravách není vydáván za jeden zelený příkaz celé brány. R3 ani celý O1 nejsou přijaté. Ověřovací profil zůstává referenční; obecnější TypeScript práce patří do R4.
- Starší záznamy níže zachycují stav v době svého vzniku. Tvrzení o neprovedeném plánu nebo neschváleném vzhledu již nepopisují aktuální implementační checkpoint.

## Schválený funkční směr R3 – 11. října 2026 (historický plánovací záznam)

- R2 je sloučené v `main`; pro návrh a implementaci R3 vznikla větev `feat/r3-electron-workspace` z `de470b6`.
- Autor schválil reálný GPT-6 Luna i oddělený demonstrační režim, základní správu projektových chatů, jeden aktivní běh nad projektem a obnovu rendereru bez opakování akcí. Po pádu celé aplikace se nepřehrávají automaticky nástroje ani konverzace.
- API klíč se má už v R3 trvale bezpečně ukládat. Součástí je test připojení, nahrazení a odstranění; opakované zadávání po každém spuštění autor odmítl. FR-LLM-06/07 se dodají dříve než jejich nejzazší etapa ŠF, bez ukládání tajemství do běžné SQLite nebo cloudu.
- Vizuální směr: Instrument Sans, velké zaoblení inspirované Shopem, vyvážená hustota, aktivita v chatu a detaily změn/ověření vedle. Lucide se nepoužije. Porovnat světlou/tmavou variantu s limetkovým a lesním zeleným akcentem; konkrétní obrazovky a odstíny ještě nejsou schválené.
- Návrh je v `docs/superpowers/specs/2026-10-11-r3-electron-workspace-design.md`; po jeho porovnání s PRD autor zadal podrobný implementační plán. Ten je v `docs/superpowers/plans/2026-10-11-r3-implementation.md` a pěti navazujících dílech (18 úkolů). Plán zatím není provedený. Electron safeStorage / Windows DPAPI je navržená technická cesta, nikoli už ověřená implementace. Globální terminál a přehled využití jsou navazující požadavky.
- Porovnání návrhu s PRD v1.1 a roadmapou doplnilo průběžný výstup agentních příkazů, atomické/idempotentní založení zprávy a běhu, automatická rozhodnutí oprávnění, oddělení výchozích uživatelských změn a tabulku návaznosti požadavků. Referenční ověřovací profil R3 není splněním obecného TypeScript ověřování O1; to naváže v R4. Kontrola dokumentu není autorské schválení ani důkaz implementace.

## Aktualizace po schválení PRD v1.1 a GPT-6 Luna gate – 5. října 2026

- Aktuální produktovou autoritou je `PRD_v1.1.md`; `PRD_v1.0.md` zůstává neměnným historickým snapshotem. Navazující registr je `REGISTR_ROZHODNUTI_v1.1.md`.
- Lokální R2 průřez je implementovaný přes W1–W5, D1–D3, P1–P5 a M1–M5. Bezpečné dokončení závisí na uloženém verification recordu a aktuálním workspace fingerprintu; text modelu ani samotný patch nemohou vytvořit úspěšný výsledek.
- Hostní `npm.cmd run verify:r2` prošel po rozlišení skutečných HTTP odpovědí od číselných kódů provideru: typecheck, lint, dependency check (217 modulů / 599 závislostí), Vitest 531 passed / 3 skipped, eval výběr 7/7, live-report testy 6/6, R1 repeatability 1/1, R2 repeatability 20/20, package a packaged R0/R2 smoke.
- OpenAI Responses `gpt-6-luna` live acceptance z 5. října 2026 skončil 4/5 a splnil minimum AC-O1-04. Usage je známé u všech pěti pokusů; report počítá náklad `$0.0051795` podle zadaného ceníku a rezervoval `$0.0701687` z limitu `$1`. Jde o odhad, nikoli ověření fakturace.
- Čtyři pokusy uspěly v Git i non-Git režimu; pátý `test-failure` scénář měl záměrně vloženou souběžnou změnu a bezpečný návrat ji odmítl přepsat (`result_verified_conflicted`), takže se podle gate správně nezapočítal jako úspěch. Audit opravil jeho `failureOwner` z `model` na `harness`; výsledek 4/5 se nemění. Sanitizovaný report je dohledatelný v `docs/evals/r2-live-openai-gpt6-2026-10-05.json`, SHA-256 `12294263CB45569B463E64D525B73699E4B3BA49194DB56D37131B15E573EDB7`.
- První pokus ve výchozím sandboxu nepřistoupil k API, protože síťové spojení bylo odmítnuto (`EACCES`); až síťově povolený běh výše je platný live acceptance. Krátký Responses požadavek s limitem výstupu 4096 před ním vrátil HTTP 200.
- Autor zvolil GPT-6 Luna přímo; head-to-head s Gemini se neprovádí a tvrzení o vzájemném vítězství se nedělá. Gemini `gemini-3.6-flash` zůstává pouze historickým během 2/5 se třemi `rate_limit`, nikoli blokátorem autorské volby. Rozhodnutí a změna rozsahu jsou v PRD v1.1, registru v1.1 a ADR 0007.
- `docs/r2-author-checklist.md` nyní v pracovním stromě ukazuje 12/12 zaškrtnutých položek. Sedm zaškrtnutí se liší od HEAD a jejich autorství nelze z diffu ověřit; před PR autor potvrdí, že jde o jeho attestaci, nebo checklist opraví. Agent checklist nezaškrtává za autora. Před odesíláním soukromého projektového obsahu nadále platí upozornění a potvrzení podle FR-LLM-09/13.
- PR nebylo otevřeno ani upraveno; jeho kontrola a případné sloučení zůstávají samostatným dalším krokem autora.

> Tento soubor je živá pracovní paměť pro budoucí práci v tomto repozitáři.
> Před návrhem, implementací nebo změnou architektury jej vždy přečti a po
> významném rozhodnutí ho aktualizuj. Nezaměňuj zde označené nápady za hotová
> rozhodnutí.

## Schválený směr R2 – 5. září 2026

- Autor schválil R2 po částech: bezpečný zápis; diff a návrat; schvalování a ověření; obnova a celý scénář.
- Výběr poskytovatele a první skutečný modelový adaptér se přesouvají z R4 do R2. Fake adapter zůstává základem automatických testů; R2 má také samostatnou živou dokončovací bránu.
- V době schválení šlo o změnu pořadí implementace uvnitř O1 bez změny etapy nebo akceptačních kritérií; PRD v1.0 se tehdy nepřepisoval a OD-04 se mělo uzavřít provider evalu. Tento postup nahradila schválená revize PRD v1.1 a DR-27 z 5. října 2026.
- Návrh v `docs/superpowers/specs/2026-09-05-r2-change-lifecycle-design.md` autor schválil pro implementační plán. Schválení návrhu není důkazem implementace; Windows zápis, procesy a konkrétní poskytovatel stále vyžadují předepsané experimenty a měření.
- R4 naváže rozšířenými scénáři a regresí již připojeného adaptéru. Historické zmínky o prvním připojení v R4/F3 čti podle tohoto rozhodnutí a ADR 0004.
- Implementační plán je v `docs/superpowers/plans/2026-09-05-r2-implementation.md` a čtyřech navazujících dílech. Obsahuje 18 úkolů; lokální implementační kroky jsou provedené a ověřené podle acceptance dokumentu. Windows packaged důkaz a provider eval jsou stále samostatné podmínky, nikoli automaticky splněné tvrzením o existenci runneru.
- Tento záznam zachycuje tehdejší plán; provider volbu později uzavřel DR-27 a PRD v1.1 na základě autorova výběru GPT-6 Luna a přijatého acceptance gate.

## Historický kontext při vydání PRD v1.0 – 14. srpna 2026

- Při vydání v1.0 byla produktovou autoritou `PRD_v1.0.md`; dne 5. října 2026 ji nahradila schválená revize `PRD_v1.1.md`. Starší PRD jsou neměnné historické snapshoty.
- Registr rozhodnutí k v1.0 zůstává historický; aktuální rozhodnutí doplňuje `REGISTR_ROZHODNUTI_v1.1.md`. Řízení rozsahu je v `docs/product/ETAPIZACE_v1.0.md` a pořadí implementačních přírůstků bez kalendářních dat v `docs/product/ROADMAP.md`.
- PRD v1.0 byl schválený implementačně připravený produktový kontrakt, nikoli tvrzení, že je celý produkt hotový. Významná změna rozsahu, priority, etapy, bezpečnosti, dat nebo akceptačního kritéria vyžaduje novou verzi PRD.
- První funkční průřez nadále vzniká bez produktového UI přes interní headless/CLI driver nad stejnými aplikačními službami, které později používá Electron. Současně vzniká pouze minimální Electron spike pro včasné ověření balení, úzkého IPC, SQLite a procesního runneru.
- Povinný O1 Git rozsah je lokální; `fetch`, `pull` a `push` jsou volitelný rozsah S/O1 a nejpozději M/ŠF. Vzdálené Git operace používají nainstalovaný Git CLI a systémovou autentizaci; Codryn hesla, tokeny ani privátní klíče nečte ani neukládá.
- Bezpečnostní jádro Workspace Intelligence v O1 tvoří `workspaceRevision`, ochrana zápisů očekávaným hashem/revizí, invalidace zastaralých ověřovacích záznamů, serializace podle zdroje a audit původu změny. Koordinace více relací a skuteční subagenti jsou volitelný rozsah.
- `.codrynignore` je M/O1 hranice automatického procházení projektu, hledání, indexování a sestavování kontextu. E0 epizodická paměť je volitelný experiment a produktová epizodická paměť vyžaduje samostatné rozhodnutí.

## Aktualizace po implementaci R1 – 24. srpna 2026

- R1 je interní deterministický read-only harness proof: tenký `apps/cli` vstup používá `RunAgentLoop` v `backend/core`; pouze composition root skládá SQLite, bounded filesystem a scripted fake adapter z `backend/infrastructure`.
- Migrace 2 zavádí obecný kořen `sessions` se subtype projekcemi diagnostiky a agentního běhu a zachovává R0 relace i eventy. Read-only nástroje jsou pouze `file.read@1` a `text.search@1`, obě omezené kořenem projektu, realpath a citlivými cestami.
- Následná migrace 3 zachovává audit rozhodnutí o oprávnění v projekci `tool_calls`; při práci s cestami se kontroluje také kanonický cíl po realpath, aby junction alias neobešel kořen ani citlivé cesty.
- Vestavěný scénář `read-search-summary` používá deterministicý provider double pro opakovatelnou auditní stopu. Kompletní interní brána je `npm run verify:r1`; zahrnuje i balení a packaged R0 smoke.
- R1 neprokazuje ověřenou změnu kódu ani celé AC-O1-02/03. R2 vlastní řízený zápis, shell, diff, safe return, skutečného providera a následné ověření; produktové UI zůstává pro R3.
- Pokud se starší text níže nebo starší dokumenty rozcházejí s aktuálním PRD v1.1, platí v1.1.

## Aktualizace po schválení návrhu R0 – 17. srpna 2026

- Návrhová specifikace prvního implementačního kroku je schválená v `docs/superpowers/specs/2026-08-17-r0-technicke-zaklady-design.md`; detailní implementační plán na ni může přímo navázat.
- R0 použije npm workspaces. Srozumitelné kořenové hranice jsou `apps/desktop`, `backend/core`, `backend/infrastructure`, `shared` a `tests/support`; všechny interní workspace zůstanou privátní.
- Electron spike použije Electron Forge se stabilní Webpack + TypeScript cestou. R0 renderer je pouze statická diagnostická stránka bez Reactu; produktové UI zůstává pro R3.
- SQLite adapter použije vestavěné `node:sqlite` za vlastním backendovým rozhraním. R0 povinně ověří WAL, migraci, znovuotevření i obsahovou zálohu v Node testu a zabaleném Electron buildu.
- Viditelný výsledek R0 je pravdivá diagnostika databáze, procesního runneru a lokálního Git fixture se stavy `pass`, `fail` a `skipped`. Stejnou backendovou službu volá test, IPC i interní packaged smoke režim.
- Procesní spike R0 ověří ukončení podporovaného stromu přes explicitní Windows mechanismus, ale nebude jej vydávat za bezpečnostní sandbox. Povinná O1 volba Windows Job Object nebo ověřeného ekvivalentu zůstává před obecným shell toolem samostatnou branou.

## Historická aktualizace po revizi PRD v0.3 – 12. srpna 2026

- Aktuální produktovou autoritou je `PRD_v0.3.md`; `docs/product/PRD_v0.2.md` a `docs/product/PRD_v0.1.md` jsou historické snapshoty.
- Důvody uzavřených rozhodnutí jsou v `docs/product/REGISTR_ROZHODNUTI_v0.3.md` a interní rámec je v `docs/product/ETAPIZACE_v0.3.md`.
- Pořadí skutečné implementace bez kalendářních dat určuje `docs/product/ROADMAP.md`. Roadmap nenahrazuje produktový rozsah PRD ani řízení rizika v etapizaci.
- První funkční vertikální průřez agentního jádra vznikne přes interní headless/CLI driver bez produktového UI. CLI není samostatný produkt ani druhé trvale udržované uživatelské rozhraní; používá stejné aplikační služby jako pozdější Electron renderer.
- Současně s headless průřezem vznikne pouze minimální Electron spike pro včasné ověření Windows balení, úzkého IPC, SQLite a procesního runneru. Minimální produktové UI se připojí až ke stabilnímu jádru.
- PRD v0.3 je technicky konkrétní na úrovni odpovědností komponent, stavových automatů, invariantů, datových toků, chyb a testů. Přesné TypeScript interface, SQL migrace, adresářová struktura a volba každé knihovny patří do navazujících implementačních specifikací.
- Běžné UX detaily se doplňují systematicky přes oblastní baseline checklisty. Detail lze přidat bez nové revize PRD jen tehdy, pokud nemění etapu, bezpečnost, data, externí účinek nebo význam akceptačního kritéria.
- O1 zahrnuje `@` reference na soubory a složky projektu. Obecné textové/obrazové přílohy, drag-and-drop a vložení obrázku ze schránky jsou povinné nejpozději pro ŠF.
- O1 zahrnuje kompaktní Git workspace: stav, staged/unstaged změny, diff, historii, branch, commit, AI návrh commit message, fetch, pull a push. Operace jsou explicitní, používají čerstvý preflight, systémový Git credential mechanismus, resource-key serializaci a neprovádějí automatický force push.
- Historický záměr před PRD v1.1: nahradit pevnou volbu Gemini `gemini-2.5-flash` provider evalem mezi GPT-5.6 Luna a Gemini. Tento plán byl 5. října 2026 nahrazen DR-27 a přímou autorskou volbou OpenAI `gpt-6-luna`.
- Workspace Intelligence, koordinace relací a přímé zápisy subagentů jsou zapracovány do O1 v0.3. Awareness nenahrazuje expected-hash/revision kontrolu každého zápisu.
- `docs/product/NAVRH_EPIZODICKE_PAMETI_KONTEXTU_v0.1.md` zůstává kandidátní architekturou. Schválen je pouze offline experiment E0; produktová implementace, FTS5, reranking ani embeddings nejsou automaticky součástí O1.
- Neveřejný nebo uniklý proprietární codebase se nepoužívá jako implementační podklad. Technická rešerše čerpá z veřejných dokumentací a repozitářů s ověřenou licencí a u převzatých praktik eviduje původ a vlastní odůvodnění.
- Pokud se starší text níže nebo dřívější podklady rozcházejí s v0.3 dokumenty, platí v0.3.

## Historická aktualizace po revizi PRD v0.2 – 11. srpna 2026

- Aktuálním pracovním názvem produktu je **Codryn**; Codey je předchozí pracovní název.
- Aktuální produktovou autoritou je `docs/product/PRD_v0.2.md`.
- Důvody uzavřených rozhodnutí jsou v `docs/product/REGISTR_ROZHODNUTI_v0.2.md`.
- Interní časový a scope rámec je v `docs/product/ETAPIZACE_v0.2.md`; nejde o školní měsíční seznam úkolů.
- Schválený kandidát koordinace souběžných relací je popsán v `docs/product/NAVRH_WORKSPACE_AWARENESS_v0.1.md` a musí být zapracován do kandidáta PRD v1.0.
- Subagenti smějí už v O1 přímo zapisovat do společného workspace; platí pro ně stejná hashová ochrana, provenance a koordinace stavových operací jako pro samostatné relace.
- Koordinační `taskSummary` vzniká v O1 automaticky z aktuálního zadání a plánu agenta a uživatel jej může upravit nebo vypnout; lehký sumarizační model je pozdější rozšíření pro dlouhé relace.
- `recently_writing` trvá pět minut od posledního zápisu; potom relace s nevrácenými změnami přechází do `idle_with_changes`, jinak přestává být aktivní pro koordinaci.
- Koordinátor serializuje podle konkrétního zdroje stavové Git operace, změny balíčků/lockfilu a databázové migrace. Dev servery nezamyká; jejich runtime konflikty řeší běžný procesní výsledek.
- Pokud se starší text níže nebo dřívější podklady rozcházejí s těmito třemi dokumenty, platí v0.2.
- `docs/product/PRD_v0.1.md` zůstává zachované jako historický snapshot.

## Školní kontext

- Jde o ročníkový/maturitní projekt autora ve 4. ročníku střední školy se
  zaměřením na informační technologie.
- V září bude vybrán vedoucí práce. Pro něj bude potřeba dodat stručný popis
  projektu a měsíční plán s několika obecnými úkoly, který ponechá volnost při
  skutečném vývoji.
- Každý měsíc probíhá konzultace; v pololetí a před koncem školního roku jsou
  obhajoby. Druhá obhajoba se započítává do výsledné známky.
- Při první obhajobě musí existovat alespoň malá, stabilní a projektorem dobře
  předveditelná ukázka programu.
- Vývoj začíná už v srpnu, aby vznikl velký náskok. Git větve mohou později
  sloužit k věrohodnému rozdělení hotové práce do etap podle školního plánu.

## Hodnocení projektu (100 bodů)

| Kritérium | Maximum |
| --- | ---: |
| Dokumentace | 25 bodů |
| Posouzení průběhu vedoucím | 20 bodů |
| Prezentace a komunikace | 15 bodů |
| Naplnění cíle práce | 10 bodů |
| Technická kvalita, složitost a použité technologie | 10 bodů |
| Kreativita a originalita | 5 bodů |
| Design a uživatelské rozhraní | 5 bodů |
| Funkčnost a spolehlivost | 5 bodů |
| Inovace a řešení problémů | 5 bodů |
| **Celkem** | **100 bodů** |

Nejvíce bodů je mimo samotnou implementaci (dokumentace, průběh, komunikace),
proto musí PRD a následný plán obsahovat nejen funkce, ale i měřitelné milníky,
ukázky pro obhajobu, způsob testování a materiály pro prezentaci.

## Vize produktu

Vzniká desktopový nástroj pro *vibe coding*: AI asistent pracující nad lokálním
projektem podobně jako Claude Code nebo Google Antigravity. Cílem není pouhý
chatový obal nad API, ale lepší **harness** (řídicí a exekuční infrastruktura),
který vede model k účelnému používání nástrojů, ověřování výsledků a bezpečné
práci s kódem.

Pracovní technologický směr je TypeScript/Node.js a React; jako desktopový obal
zatím převažuje Electron (Tauri je alternativou k pozdějšímu ověření). Aplikace
má uživateli umožnit vlastní API klíč a případně i lokální model, takže vrstva
pro LLM nesmí být pevně svázaná s jediným poskytovatelem.

## Modelová vrstva a testovací poskytovatelé

Aplikace je *bring your own key*: uživatel si volí model a poskytovatele.
Harness však potřebuje jednotné interní rozhraní a pro každý API formát vlastní
adapter, protože se poskytovatelé liší v tool callech, streamování, kontextu a
dalších schopnostech.

- **První reálný adapter pro R2/O1:** OpenAI Responses s `gpt-6-luna`,
  vybraný autorem a přijatý po live acceptance 4/5 podle AC-O1-04. Přímé
  srovnání s Gemini nebylo provedeno ani se pro tuto volbu nevyžaduje; výsledek
  proto není tvrzením o vzájemném vítězství. Aktuální rozhodnutí je v PRD v1.1,
  registru v1.1 a ADR 0007.
- **Druhý ověřovací adapter:** používá odlišný API formát nebo srovnatelný
  OpenAI-kompatibilní endpoint a prochází stejnou kontraktní sadou. Konkrétní
  model se může změnit podle dostupnosti bez změny hranic harnessu.
- **Bezplatné režimy:** před odesláním projektového obsahu musí Codryn upozornit
  na aktuální podmínky poskytovatele, zejména pokud může obsah využívat ke
  zlepšování produktů. Pro automatické testy se soukromý kód nepoužívá.
- Levnější model, například Gemini Flash-Lite, může později sloužit pro malé
  pomocné úlohy (sumarizace nebo klasifikace rizika), nikoli jako nezbytná
  závislost základní agentní smyčky.
- Vývoj harnessu má ve většině automatických testů používat falešného,
  deterministického poskytovatele vracejícího předem připravené odpovědi a tool
  cally. Skutečné API se používá jen pro omezené integrační testy a demo, aby
  náklady zůstaly pod kontrolou.

## Rozsah programovacích ekosystémů

Základní práce se soubory, chatem, historií změn a uživatelsky schváleným
terminálem má fungovat nad libovolnou lokální složkou. Prvotřídní, automaticky
rozpoznaná podpora školního MVP se však soustředí na TypeScript/Node.js a
webové projekty v Reactu a Next.js. Tento profil může znát jejich konfiguraci,
typovou kontrolu, testy a nástroje pro strukturální analýzu; další jazyky a
frameworky budou později přidávané jako samostatné capability profily.

## Multimodální zadání a kreslená poznámka

Kreslení je podpůrný způsob zadání, nikoli samostatný generátor aplikací.
Uživatel popíše záměr textem a doplní jej jednoduchou skicou, když je potřeba
vysvětlit rozložení stránky, umístění prvku nebo přibližnou podobu komponenty
(např. tlačítka). Agent dostane obě části jako jeden požadavek a má je použít
pro návrh či úpravu UI. Funkce má pomoci s komunikací záměru, nikoli slibovat
pixelově přesný převod kresby do hotového designu.

Plátno musí umožnit vložit uživatelův obrázek jako podklad a kreslit nad ním.
Stejně tak se uživatel může rozhodnout reagovat kresbou na obrázek vložený do
chatu agentem — například na vygenerovaný návrh nebo screenshot z Playwrightu.
Do dalšího požadavku se předává původní obrázek, kreslená anotace i navazující
text, aby agent rozuměl, k čemu se značky vztahují.

Ve fázi první obhajoby postačí ručně nahrané obrázky a kreslené anotace.
Automatické spuštění webového projektu, pořízení screenshotu a jeho využití
agentem přes Playwright patří do rozšířeného rozsahu pro druhou obhajobu.

## Cílový uživatel a pozice produktu

Primárním uživatelem je zkušený vývojář pracující nad vlastním lokálním
projektem. Rozumí zdrojovému kódu, Gitu, terminálu a důsledkům změn; nechce
zjednodušený „vygeneruj mi aplikaci“ nástroj pro laiky, ale schopné, průhledné
a ovladatelné pracovní prostředí. Produkt má agentovi rozšiřovat možnosti,
nikoliv skrývat technické detaily za neprůhledné automatizace. Zároveň má mít
vysokou míru autonomie: zkušený uživatel nemá být nucen běžně psát rutinní kód
ručně, ale musí rozumět a mít kontrolu nad tím, co agent dělá.

## Platforma a distribuce

Školní verze se oficiálně navrhuje, balí a testuje pro Windows 11. Electron je
proto pracovní volba desktopového obalu, zejména kvůli TypeScriptu/Node.js a
integraci s lokálními soubory a procesy. Další desktopové systémy mohou být
později podporované, ale nejsou součástí kritérií MVP ani obhajoby.

## Desktop quality baseline

Školní verze má poskytovat očekávaný základ profesionální Windows aplikace:
trvalá uživatelská nastavení, přemapovatelné klávesové zkratky, světlé/tmavé
barevné schéma, čitelný kontrast, plnohodnotnou klávesovou navigaci, viditelný
focus, omezení rušivých animací a zřetelně srozumitelné chybové i stavové
hlášky. Součástí je spolehlivé ukládání lokálních dat, obnova po pádu a jasně
zobrazený stav agentní relace. Detailní vizuální styl a nadstandardní UI prvky
budou samostatně navrženy pro druhou obhajobu.

## Účet, cloud a synchronizace

Produkt má běžný uživatelský účet a cloudovou vrstvu. Hlavní důvod je
přenositelnost chatů mezi zařízeními; synchronizovat se mohou také uživatelská
nastavení a projektová metadata. API klíče poskytovatelů modelů se však nesmí
bez výslovného návrhu zabezpečení automaticky ukládat do cloudové historie;
výchozí bezpečný směr je jejich lokální úložiště operačního systému.

Přihlášení a účet jsou závaznou součástí školní verze. Synchronizace chatů a
nastavení je prioritní rozšíření, které může zvýšit hodnocení, ale nesmí
ohrozit samostatně funkční lokální agentní jádro ani spolehlivost obhajoby;
pokud by se ukázala jako neúměrně riziková, může být dodána v omezeném rozsahu
nebo dokončena po škole.

**Supabase** je pracovní volba pro autentizaci (včetně OAuth), perzistenci a
pozdější synchronizaci. Relační model se hodí pro uživatele, projekty, chaty,
zprávy a oprávnění; Firebase zůstává jen záložní alternativou, pokud krátké
technické ověření odhalí problém s Electronem nebo potřebným rozsahem. Žádná
cloudová infrastruktura se neprovisionuje, dokud k tomu uživatel nedá souhlas.

Pro cloudově povolený projekt s Git remotem může později existovat explicitní
**handoff snapshot** pro přesun rozpracované práce mezi zařízeními. Obsahuje
identitu chatu, remote, výchozí commit, testovací stav a patch celého
pracovního stromu — tedy jak změny agenta, tak ruční necommitnuté změny
uživatele. Na cílovém zařízení se patch aplikuje jen po ověření kompatibilního
klonu a se zobrazením diffu; při špinavém stromu nebo konfliktu se nesmí nic
automaticky přepsat. Handoff je vědomá akce uživatele, nikoli tichá
synchronizace zdrojového kódu. Před vytvořením se zobrazí rozsah, standardně
se vynechají ignorované a citlivé soubory (např. `.env`) a uživatel může výběr
upravit. Funkce nepatří do první obhajoby.

## První spuštění a projekty

- Při prvním spuštění po instalaci má aplikace nabídnout onboarding pro
  základní nastavení pracovního prostředí.
- Součástí onboardingu je výběr výchozí pracovní plochy. Uživatel si může
  vybrat **Stavitel (B)** s trvale dostupným spodním panelem pro diff, terminál
  a náhled; **Přizpůsobitelný základ (C)** s projektem vlevo, chatem uprostřed,
  inspektorem práce agenta vpravo a spodním pracovním panelem; nebo **Prázdné
  plátno**, na kterém si pokročilý uživatel rozmístí panely zcela sám.
- Všechny režimy jsou pouze výchozí stav: panely lze přesouvat, skrývat,
  připínat a ukládat do vlastních profilů. Výchozí rozložení musí jít vždy
  jedním kliknutím obnovit. Prázdné plátno neznamená chybějící funkce — musí
  nabídnout jasný způsob, jak přidat Chat, Soubory, Aktivitu agenta, Diff,
  Terminál, Náhled nebo Canvas zpět. Zachová minimální globální horní lištu
  s výběrem projektu, přidáním panelu a obnovením rozložení.
- Po onboardingu uživatel pracuje s projekty uloženými v lokálních složkách:
  může existující složku otevřít nebo založit nový projekt.
- Projektová karta/záznam má mít vlastní zobrazované jméno a uživatelské
  označení, alespoň ikonu a barvu. Tyto údaje mají být metadata aplikace, aby
  nezasahovaly do zdrojového kódu ani struktury cizího repozitáře.
- Po běžném spuštění se výchozí domovská pracovní plocha zobrazí jako přehled
  projektových dlaždic. Zároveň obsahuje spodní vstup pro samostatný chat mimo
  konkrétní projekt. Po odeslání zprávy se dlaždice skryjí a plocha se přepne
  do soustředěné konverzace; tato relace není automaticky svázána se soubory
  žádného projektu. Nepřiřazený chat může po splnění pravidel oprávnění používat
  webové vyhledávání, ale bez otevřeného projektu nemá přístup k lokálním
  souborům ani je nemění.
- Uživatel může prostřednictvím uloženého rozložení upravit, co se při startu
  zobrazuje, ale nesmí si snadno odstranit základní navigaci: návrat na domov,
  výběr projektu a obnovení výchozího rozložení musí být vždy dostupné.
- Organizace práce bude **chat-first**: každý projekt obsahuje seznam
  samostatných chatů a každý chat sleduje konkrétní úkol od zadání přes průběh
  nástrojů a změny až po výsledek. V první verzi se nemá vymýšlet vlastní
  komplikovaný systém tasků nad rámec známého modelu coding agentů.

## Oprávnění a míra autonomie agenta

Aplikace nabídne dva pracovní režimy:

1. **Řízený režim:** agent se před citlivější akcí ptá na schválení. Výchozí
   příklady jsou práce mimo kořen otevřeného projektu, webové vyhledávání a
   spouštění bash/příkazů v terminálu. Uživatel si může v nastavení pro příkazy
   vytvořit pravidla pro automatické schválení i automatické zamítnutí.
2. **Auto režim:** klasifikátor rizika vyhodnotí každou akci a požádá uživatele
   jen tehdy, když ji nezvládne vyhodnotit jako bezpečnou. Pevná uživatelská
   pravidla zamítnutí a bezpečnostní hranice mají přednost před klasifikátorem.

Každé automatické i ručně potvrzené rozhodnutí musí být viditelné v průběhu
práce a zapsané do historie s důvodem, aby uživatel mohl chování agenta
kontrolovat. Konkrétní technické řešení klasifikátoru (pravidla, lokální model
nebo kombinace) bude rozhodnuto až podle proveditelnosti a rozsahu MVP.

## Životní cyklus změn kódu

Úpravy souborů uvnitř otevřeného projektu nemají v běžné práci vyžadovat
potvrzení každého jednotlivého zápisu. Po splnění pravidel oprávnění může agent
změny průběžně provádět; aplikace je ukazuje v historii a v diffu. Uživatel má
v každém okamžiku snadno dostupné vrácení změny a po dokončení úkolu dostane
souhrnný diff ke kontrole či konečnému schválení. Návrh musí chránit uživatele
před nevratnou ztrátou práce i při delší agentní relaci.

Git nesmí být podmínkou plnohodnotné agentní práce. Při otevření složky má
aplikace zjistit, zda jde o Git repozitář, a uživateli zřetelně přizpůsobit
postup: v repozitáři může agent pracovat s branchemi, diffy a commity podle
pravidel projektu; mimo Git nabídne ekvivalentní vlastní snapshoty a obnovu
změn. Rozdíl nesmí zhoršit základní schopnost agenta změny provést, ověřit a
vrátit.

## Hlavní hodnoty a funkční pilíře

1. **Vynucené ověřování práce agenta.** Agent nemá změnu jen oznámit; musí
   transparentně ukázat provedené kroky a výsledek kontrol (typy, testy,
   případně později vizuální test Playwrightem). Chyby se vracejí do další
   iterace místo tichého „hotovo“.
2. **Chytrý kontext projektu.** „LLM Wiki“ / repo mapa uchovává stručná
   shrnutí, vazby a pravidla projektu, aby se do modelu neposílal celý
   repozitář. Konkrétní podobu a metodu výběru kontextu je nutné ještě navrhnout
   a vyhodnotit.
3. **Strukturální porozumění TypeScriptu.** Model nečte AST přímo. Vyžádá si
   nástroj, backend přes TypeScript Compiler API nebo `ts-morph` najde symbol,
   reference či typy a modelu vrátí malé strukturované výsledky. Později lze
   ověřit i napojení na LSP/TypeScript language server.
4. **Rozšiřitelnost přes skills a MCP.** Vestavěné pracovní postupy (např.
   brainstorming, plánování, Playwright) a připojitelné MCP servery/skilly.
   Marketplace nebo instalace z GitHub URL je aspirace, nikoli požadavek MVP;
   před automatickou instalací musí být vyřešena bezpečnost a důvěra zdroje.
5. **Silné a srozumitelné GUI.** Přehledné odlišené komponenty, viditelné
   upozornění na akci, diff před zápisem, integrovaný terminál a zrychlené
   spuštění projektu. Inspirací je IKEA efekt: uživatel si může uspořádat
   pracovní plochu nebo zvolit přednastavení. Do budoucna patří i kreslený
   vstup.

## Architektonický jazyk

- **UI / renderer:** chat, průběh práce, diff a schvalování změn, terminál,
  uspořádání pracovních panelů.
- **Orchestrátor:** vlastní stav relace, sestaví kontext, komunikuje s vybraným
  LLM, nabídne schémata nástrojů, řídí smyčku model → nástroj → výsledek a
  zapisuje události. Backend je zdroj pravdy; UI se k němu pouze připojuje.
- **Nástroj:** samostatně popsaná schopnost se vstupním schématem a konkrétní
  implementací (např. čtení souboru, hledání symbolu, spuštění testu). MCP je
  standard pro připojení externích nástrojů; lokální nástroje nemusí být hned
  samostatné MCP servery.
- **Harness:** bezpečné provozní prostředí pro spouštění nástrojů. Validuje
  vstupy, vynucuje oprávnění a timeouty, izoluje procesy, zachycuje stdout,
  stderr a exit code a vrací strukturovaný výsledek orchestrátoru. Harness není
  totéž co registry ani definice nástrojů.
- **Perzistence:** lokální historie a event log pro obnovu stavu po odpojení;
  později může nést stručnou pracovní paměť a LLM Wiki.

## Doporučené pořadí realizace

Nejdřív dodělat malou, spolehlivou a obhajitelnou svislou cestu místo stavby
všech „wow“ funkcí naráz:

1. Electron + React + TypeScript: výběr lokálního projektu, základní chat a
   průběhový panel.
2. Jeden LLM adapter a několik lokálních nástrojů: bezpečné čtení souboru,
   cílená úprava s diffem a explicitní schválení uživatelem.
3. Tool runner s event logem, timeoutem a zobrazeným výsledkem příkazu/testu.
4. Ověřovací smyčka nad TypeScriptem a testy; teprve poté AST/LSP dotazy přes
   `ts-morph`.
5. Repo mapa/LLM Wiki a promyšlená obnova kontextu.
6. Volitelné rozšíření: Playwright vision check, sandbox v Dockeru, více
   providerů/model routing a bezpečně navržený MCP/skills marketplace.

Toto pořadí je návrh pro snížení rizika, ne neměnný školní harmonogram.

## Import a přenositelnost nastavení

Import z jiných coding agentů není součástí školního MVP; je to kandidát pro
pozdější fázi nebo pokračování projektu po škole. Prioritu má ověřovací
prototyp importu MCP konfigurace, protože MCP je přenositelný protokol.
Například Codex Desktop, CLI a IDE rozšíření podle oficiální dokumentace
sdílejí konfiguraci MCP serverů uloženou v `config.toml`, případně v projektu.

Importér nesmí slepě spouštět nebo přebírat cizí konfiguraci. Musí ji načíst,
normalizovat do vlastního formátu, zobrazit uživateli příkazy, URL, proměnné a
oprávnění a vyžádat potvrzení. Import skillů, pluginů a klávesových zkratek z
Codexu, Claude Code či Google Antigravity bude případně řešen samostatnými
adaptéry podle jejich skutečně dostupných formátů; univerzální konverze se
neslibuje bez provedeného technického průzkumu.

## První verze marketplace

Pro první obhajobu má marketplace podobu lokálního, kurátorovaného katalogu
vestavěných skillů a pluginů plus ručního importu uživatelem vybraného souboru
nebo složky s manifestem. Před instalací se zobrazí název, verze, schopnosti a
požadovaná oprávnění. Online publikování, GitHub/URL instalace, aktualizace a
hodnocení zdrojů patří do pozdější fáze, protože vyžadují samostatné řešení
bezpečnosti a důvěryhodnosti.

## Směr demonstrace a obhajoby

- **První obhajoba:** hlavní důkaz hodnoty má být živě pozorovatelná agentní
  smyčka: uživatel zadá malý, konkrétní úkol nad lokálním projektem (např. hra
  šibenice), agent cíleně pracuje s nástroji, ukáže změny a ověří výsledek.
  Ambiciózní „wow“ varianta je nechat agenta za běhu upravit samotnou
  předváděnou aplikaci a nechat změnu projevit přes hot reload.
- Živá ukázka musí mít předem připravený kontrolovaný projekt, limity kroku a
  spolehlivou záložní ukázku stejné funkce pro případ výpadku API, sítě nebo
  nečekaného selhání modelu. Záloha není náhradou implementace, ale součástí
  profesionální prezentace.
- **Druhá obhajoba:** kromě funkčnosti má přesvědčit propracované, originální
  a dobře použitelné UI. Inovativní vstup, například kreslení/skica jako
  podklad pro zadání agenta, je silný kandidát na odlišující rozšíření.

První obhajoba má pokrývat alespoň přibližně 65 % plánované funkčnosti
harnessu, ideálně více: naprostou většinu potřebných tool callů a použitelný
základ pro skilly i pluginy. Procento se nebude posuzovat podle počtu
komponent, ale podle toho, zda agent zvládne celý reálný cyklus analýza →
změna → ověření → prezentace diffu/výsledku → bezpečné vrácení. Mezi první a
druhou obhajobou se těžiště vývoje přesune na výraznější UI a doplňující
funkce.

## Důležitá bezpečnostní a výzkumná pravidla

- Nikdy neukládat API klíče do repozitáře ani do běžného logu událostí.
- Příkazy od agenta nespouštět bez kontroly oprávnění, omezeného pracovního
  adresáře a timeoutu. Automatická instalace cizího MCP/skill repozitáře je
  bezpečnostně citlivá funkce.
- Když je potřeba aktuální cena modelu, limit API, specifikace MCP nebo
  vlastnost cizího nástroje, ověř ji z aktuální primární dokumentace. Starší
  podklady v tomto repozitáři mohou obsahovat neověřené nebo zastaralé údaje.
- Pro obhajobu preferovat demonstraci vlastního problému, vlastního návrhu,
  měřitelných výsledků a konkrétních trade-offů před marketingovými tvrzeními
  nebo neověřenými informacemi o konkurenci.

## Existující podklady

- `Idea Paper Converted.txt` – původní stručný seznam funkcí a rozhodování
  Electron vs. Tauri.
- `docs/product/Vylepšení AI kódovacího nástroje.md` – předchozí brainstorming, vysvětlení
  AST, návrh rozdělení UI/orchestrátoru/harnessu/nástrojů a ukázková mapa.
- `docs/product/Analýza alternativních kódovacích nástrojů.md` – rešerše Aideru,
  OpenHands, Continue a MCP; slouží jako inspirace, nikoli jako bezvýhradně
  ověřený zdroj aktuálních technických či cenových údajů.

## Otevřená rozhodnutí

- Název produktu, přesná definice cílového uživatele a věta, která projekt
  prodá komisi.
- Co bude minimum pro první obhajobu a jak se bude objektivně demonstrovat
  přínos oproti běžnému chatu s LLM.
- Electron vs. Tauri; konkrétní databáze, LLM provider a licence.
- Hranice mezi lokálními nástroji, MCP klientem a případným marketplace.
- Jaké akce lze automatizovat a které musí vždy výslovně schválit uživatel.
