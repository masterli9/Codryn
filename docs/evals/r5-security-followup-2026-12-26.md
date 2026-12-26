# R5 — navazující bezpečnostní ověření, 26. prosince 2026

Stav ověřený 26. prosince 2026; datum podkládá hodinový nástroj (UTC).
Názvy návazných reportů `2026-12-20` zachovávají označení série; nevydávají
aktuální pokračování za měření 20. prosince. Historické výsledky, JSON ani
jejich vlastní časové údaje se nepřepisují. R4 ani R5 nejsou přijaté.

## Kompatibilní opravy a rozsah důkazů

Commity `24f632a` (závislosti a kontroly) a `384572c` (diagnostika a 11 reportů)
a `4f9378f` (otisk workeru a skutečná Win32 sonda) jsou body návaznosti
této větve, nikoli nové přijetí produktu. Změny závislostí
pokrývají sedm verzí ve čtyřech manifestech a lockfile: Zod 4.6.7,
Electron 43.10.1, Vite 7.3.8, cross-spawn 7.1.1 a 6.0.8,
proxy-addr 2.0.8, shell-quote 1.11.0. Bez vynucených tranzitivních verzí
(overrides) nebo nové hlavní verze Forge. Skutečný Electron EXE hlásí 43.10.1.

[Konečné kontroly a předchozí chyby](r5-compatible-tooling-updates-2026-12-20.md)
odlišují první nesouhlasící instalaci a předběžných 72/72 od konečného
shodného stromu. Nad ním prošly typy, lint a hranice závislostí (427 modulů /
1 568 vazeb), cílené testy v2 72/72. První audit skončil timeoutem a není
platným výsledkem. [Platný audit v2](r5-compatible-tooling-audit-2026-12-20-v2.json)
má **68 položek: 2 critical / 44 high / 19 moderate / 3 low**; critical jsou
tar a websocket-driver. Vite, cross-spawn, proxy-addr, shell-quote, Zod ani
Electron už v reportu nejsou. Historických 76 položek a pozdějších 72 po
runtime opravách jsou samostatné snapshoty databáze; rozdíly nejsou počtem
odstraněných unikátních CVE. Zbývající nálezy zůstávají otevřené.

## Izolace shellu a Git

[Mikrokompatibilita v1 i v2](r5-appcontainer-compatibility-2026-12-20.md)
má vždy **6 passed / 5 failed** z 11 případů. Pipe varianta uvázla před
návratem spawn a ukončil ji 45s Job (skupina procesů spravovaná Windows).
Standardní test runner měl 8s timeout/SIGTERM bez vstupního markeru; none
prošla a zůstává pouze diagnostikou. Git čtení skončilo explicitní chybou
oprávnění, proto ani odmítnutá větev nedokládá použitelnou bezpečnostní
hranici. ACL výsledek s neznámou chybou je neprůkazný. V2 obsahuje ověřené
otisky workeru i driveru. Všech 11 Jobů skončilo, profily a vlastní fixture
byly odstraněné; sledovaný obsah Gitu a outside zůstal shodný. Kontrola
obsahu nepotvrzuje shodu ACL, vlastníka nebo fyzické identity souborů.

[Nativní sonda rour v2](r5-appcontainer-named-pipe-2026-12-20.md) rozlišila
přímé Win32 volání: host přijal obě jména, AppContainer odmítl libuv jméno
s ERROR_ACCESS_DENIED (5), zatímco LOCAL varianta uspěla. Token odpovídal,
úspěšné handly byly uzavřené; Job skončil a vlastní profil/fixture byly
odstraněné, sledovaný Git/outside obsah nezměněný. První omezený pokus
nevydal report kvůli EPERM a zůstává neprůkazný; skutečný výsledek je samostatné
v2. Toto podporuje nízkoúrovňový mechanismus opakování access-denied v
`uv__pipe_server` Node 24.19.0 pro konkrétní syntetický token a politiku.
Varianty se liší LOCAL i prefixem; nejde o obecný důkaz příčiny všech IPC
selhání, opravu produkčního Node ani splnění bezpečnostní matice.

## Nové úplné ověření — zdrojová sada FAILED, aplikace PENDING

Úplná zdrojová regrese v1 dne 26. prosince **selhala: 965 passed / 6 failed /
4 skipped z 975 testů za 2 031,58 s**. Ze 150 souborů je 145 passed,
2 failed a 3 skipped. Běh řádně skončil vlastním `R3_GATE_EXIT_1`, nikoli
vnějším 45minutovým timeoutem. Omezení dostupnosti původního validátoru
neznamená přerušenou zdrojovou sadu. Následná omezená kontrola procesů
nenalezla procesy této pracovní kopie; nejde o globální inventuru počítače.

Podklady jsou `.r3-artifacts/r5-runtime-source-2026-12-26-v1.json` a jeho log;
[přenosný souhrn](r5-runtime-source-v1-2026-12-26-summary.json) zachovává nový
neúspěch odděleně od historických výsledků. Selhaly guarded ready/publish/close
s 1 500ms limitem včetně startupu, Git status a unstage rename na 30s Vitest
limitu (úklid navíc EBUSY), a stage/commit na 45s request/timing AbortSignal;
commit trval 46 053 ms, celý případ přibližně 163 s. Samotné časové údaje
neprokazují příčinu. Vliv závislostí, napájecího režimu S0 nebo výkonu hosta
není vyloučený. [Cílená sériová diagnostika](r5-native-regression-diagnosis-2026-12-26.md)
prošla: guarded 13/13 za 16,96 s včetně všech tří timeout a tří
abort/terminate kontrol; přesně tři dříve neúspěšné Git případy 3/3 za
111,21 s (44 přeskočeno filtrem, nikoli nová kompletní Git sada 47/47).
Status trval 7,734 s, stage případ 78,705 s s commitem 20,510 s a rename
19,525 s. Produkce, limity ani očekávání se neměnily; oba procesy skončily
a omezená kontrola vlastních procesů vrátila nulu. Tyto úspěchy neúspěšný
full v1 nenahrazují a příčinu variability neprokazují.

Statická kontrola odhalila samostatnou mezeru úklidu: `afterEach` odstraňuje
kořeny fixture bez registru pro přerušení a vyčkání běžících operací;
30s Vitest deadline může předběhnout 45s fixture AbortSignal. EBUSY samo
neurčuje, který otevřený handle úklid blokoval. Cílené zlepšení tohoto úklidu
zůstává otevřené; nová úplná regrese se zatím neplánuje.

Nové sestavení nativních modulů, identita nového balíčku, packaged a desktopová
brána jsou stále **PENDING**. Historická identita `6efa4de...108a9`, regrese
971/0/4, packaged 4/4, osm R3 fází a desktop 36/36 nový lockfile a runtime
nedokládají. Přesné nové výsledky a identita se doplní až z nového validačního
záznamu.

## Nadále otevřené brány

Varianta A zachovává plný [PRD v1.1](../../PRD_v1.1.md); varianta B není
schválená a produkční sandbox nevznikl. FR-VCS-20, vlastnictví náhradního
indexu, okno výměny metadat mezi kontrolou a použitím (TOCTOU), bezpečný konec
procesů a obnova registrace agenta po pádu zůstávají otevřené podle
[Git předání](../r4-git-handoff.md) a [akceptace R4](../r4-acceptance.md).

[Příprava R5](../r5-readiness.md) stále vyžaduje shodné skutečné/fake demo na
malém TypeScript/React projektu, čisté Windows 11, povinné požadavky a jejich
evidenci, projektor, záložní video a osobní generální zkoušku autora.
Historické technické fixture tyto kroky nenahrazují. Nové placené modelové
požadavky, push ani PR neproběhly; roadmapa a akceptace se tímto nemění.
