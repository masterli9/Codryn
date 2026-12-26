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

[Nejnovější samostatný statický běh](r5-final-static-checks-2026-12-26.md)
prošel: typecheck 40,023 s, lint 6,927 s a check:deps 13,075 s,
427 modulů / 1 568 vazeb. Jde o výsledek nad tehdejším HEAD a uvedenými
pracovními změnami, nikoli novou úplnou regresi nebo desktopovou bránu.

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

## Nové úplné ověření — zdrojová sada a celá R3 brána FAILED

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

[Nová aplikační validace](r5-runtime-validation-2026-12-26.md) a její
[přenosný souhrn](r5-runtime-app-v1-2026-12-26-summary.json) nyní dokládají
úspěšný nový package a `verifyBuild()` za **192,384 s**. Nová identita:

- Zdrojový hash: `ebd3f483f9ff9dee5c8a68891e296233b7400db820676367dacfe18bdbffb42d`.
- ASAR: `609cb7face4ee36c6c2e5454a7b225a1501a25a614db72bf2a34cc560fb52196`.
- EXE: `904cba03c94c7e107aee3d2ef11c3a1cf5f74cc37484c1cafb0c088a695591d0`.

Základní packaged sada **prošla 4/4 bez skipů za 34,38 s** (vnější fáze
36,186 s); jeden případ ověřuje report, proto nejde o čtyři samostatné
důkazy skutečného runtime. Celá osmifázová R3 packaged kontrola **selhala
za 134,716 s**: fáze cancel skončila na `permission_wait` s TimeoutError
po 20,566 s a kategorií `R3_SMOKE_INTERNAL`. Sedm předchozích reportů má
passed i noPlaintext true; závěrečný report celé R3 série nevznikl.
Tyto reporty přímo dokládají **Electron 43.10.1 / Node 24.24.0, win32**
na stejném novém ASAR. Nejde o úspěch všech osmi fází.

Desktop v této invokaci neběžel, protože orchestrátor po neúspěchu R3
skončil. Procesy této validace skončily a omezená kontrola vlastních procesů
vrátila nulu; následné ověření potvrdilo nezměněné tři hashe. [Samostatná diagnostika cancel](r5-packaged-cancel-diagnosis-2026-12-26.md)
prošla za **15,710 s** se stejnými původními limity 25 s uvnitř / 30 s
vně. Vlastní procesy skončily, omezená CIM kontrola vrátila nulu a oba
fixture PID zanikly; opožděný marker nevznikl a build se nezměnil.
Původní stopa má job-created → started 9,643 s oproti 4,16 s v novém pokusu;
po `context_selected` přišlo zrušení ještě před `context.assembled`,
`model.requested` a schvalováním. Konkrétní pomalá operace není prokázaná.
Tento jednotlivý úspěch původní neúspěšnou osmifázovou sérii nenahrazuje.
[Nové celé opakování v2](r5-runtime-app-v2-2026-12-26-summary.json) také
**selhalo za 125,617 s**: uvnitř `R3_GATE_TIMEOUT` na 30s limitu cancel,
vnější `R3_GATE_EXIT_1`. Sedm předchozích fází prošlo; závěrečný report ani
r3-failure artefakt po ukončení nevznikly. Desktop v této druhé invokaci opět neběžel.
V1 ani cílený úspěšný pokus se tím nepřepisují; další celá série není nyní
plánovaná a limity se nezvyšují.

[Diagnostika tří pokusů](r5-packaged-cancel-diagnosis-2026-12-26.md) a
[nový souhrn stopy v2](r5-packaged-cancel-2026-12-26-v2-summary.json) oddělují
kumulativní čas kroku od konkrétní operace: wait 16,264 s, answer 821 ms,
cancel 757 ms; fronta 12,357 s. Ve v2 existují události context/model/approval,
decided a tool-started, ale žádný výstup a žádný fixture PID marker.
Explicitní `host.stop` není doložený: označení fáze cancel neprokazuje, že
produkt přijal stop. Job-stopping vzniká také při závěrečném shutdown.
Oba přesně určené databázové PID (63292 a 46300) už nebyly podle CIM živé,
profilově odpovídajících procesů bylo nula; nejde o obecný důkaz nepřítomnosti
osiřelých procesů.

Samostatná prokázaná mezera validačního spouštěče je opravená v `38f85e5`.
Po timeoutu už `runGate` neodmítne výsledek předčasně: pro
`R3_GATE_TIMEOUT` vyžaduje současně exit vlastního dítěte a úspěšný close
`taskkill`. Pevné čekání na ukončení má 5 s a nepřidává čas na práci;
chybějící potvrzení vrací `R3_GATE_TERMINATION_UNCONFIRMED`, ze kterého
nelze odvodit bezpečný úklid pracovní složky. [Důkaz opravy](r5-gate-timeout-cleanup-2026-12-26.md)
obsahuje 13/13 jednotkových testů a nativní sondu vlastního rodiče a potomka:
oba PID byly po timeoutu mrtvé a opožděný marker nevznikl. To neprokazuje
formální izolaci libovolných nepřátelských potomků ani úspěch R3 série.

Vnitřních sdílených 25 s běží už před startem hosta; dalších až 10 s
shutdown se nemusí vejít do vnějších 30 s. To může přerušit vznik failure
artefaktu, není však potvrzenou příčinou výkonové variability ani důkazem
vady produktového stop. Pracovní limity se nezvýšily.

Historická identita `6efa4de...108a9`, regrese 971/0/4, osm R3 fází a desktop
36/36 zůstávají historické a nový runtime nedokládají. Nová zdrojová regrese
965/6/4 i nová celá R3 packaged brána zůstávají neúspěšné.

## Nezávislá desktopová kontrola a úplný scan profilu

[Nový desktop v1](r5-runtime-desktop-v1-2026-12-26-summary.json) skutečně
běžel 26. prosince nezávisle na neúspěšných R3 sériích. Celá brána selhala
v prvním souboru `r3-adverse`: **3 passed / 1 failed**, ostatních devět
souborů se nespustilo. Zdrojová a ASAR/EXE identita se nezměnily. Jde o
neúspěšnou novou bránu, nikoli chybějící pokus nebo úspěch 36/36.

Selhal úplný scan ještě živého profilu na `EBUSY Network/Cookies`.
Následný scan stejného již zavřeného profilu prošel ve všech 52 souborech,
v UTF-8 i UTF-16LE, bez vynechání zamčených souborů. Selhání čtení za běhu
neprokazuje uložení tajemství. [Aplikační záznam](r5-runtime-validation-2026-12-26.md)
obsahuje podrobnosti a hranice této kontroly.

[Úprava pořadí scanu](r5-desktop-persistence-scan-2026-12-26.md) prošla
cíleným skutečným GUI případem: **1 passed / 0 failed / 3 skipped filtrem**,
20,668 s test / 26,31 s Vitest / 30,219 s obal. Ostatní tři případy souboru
neběžely. Živé kontroly DB/WAL v obou kódováních, IPC, preload, UI, zkrácení
výstupu i restartu zůstávají. Nezměněný úplný scan všech souborů po zavření
prošel před restartem (52) i po restartu (54), bez nálezu syntetického klíče
nebo vynechání. Oba přesné vlastní PID byly mrtvé; identita buildu, testu
a spouštěče zůstala shodná. Cílené typy včetně desktopového souboru a lint
prošly; dřívější globální statické kontroly mají vlastní původní rozsah.

Za běhu se nyní nekontroluje celý profil Chromium: přechodný obsah ostatních
souborů, který do zavření zmizí, tento důkaz nepokrývá. Nejde o uzavření
celé E3 bezpečnostní evidence. Cílený úspěch nenahrazuje desktop v1,
neúspěšnou zdrojovou regresi ani obě celé R3 série.

[Nová nezávislá desktopová brána v2](r5-runtime-desktop-v2-2026-12-26-summary.json)
**selhala a je neúplná**: 690,503 s, 22:09:06–22:20:36 UTC. Dokončené
soubory adverse 4/4, lifecycle 4/4 a secrets 2/2 mají dohromady deset
potvrzených úspěšných případů. Workflow byl přerušen bez konečného Vitest
JSON; všech šest R4 souborů se nespustilo. Očekávaných 10 souborů a 36
případů tedy není dokončeno. Šest úspěšných a dva neúspěšné audity pouze
v logu workflow se nepřičítají k potvrzeným konečným počtům.

První známé selhání je Git případ 5 ve fázi `return`: 60 459 ms při
původním limitu případu 60 000 ms. Následující Git případ 6 selhal při
`submit` za 60 137 ms; případná návaznost na předchozí timeout není
prokázaná. Aktuálním selháním v2 není Cookies; celý adverse soubor již
prošel. Příčina časové variability zůstává neprokázaná a limity se nezvyšují.

Po zjištění selhání byl ukončen přesně identifikovaný vlastní Vitest strom;
kanonický spouštěč i orchestrátor skončily exit 1. Následná CIM kontrola
potvrdila zánik všech 24 databázových PID pracovníků a příkazů (12 řádků
`stopped=1`) i ostatních přesně známých PID; kontrola procesů odpovídajících
pracovní kopii/profilům vrátila nulu. Nejde o obecnou záruku pro libovolné
procesy. Zdrojová, ASAR/EXE, testová i spouštěcí identita před/po zůstala
shodná. Původní neúspěšné výsledky zůstávají zachované.

Další úzký diagnostický krok má rozdělit čas návratu změny na konkrétní
operace a ověřit přerušení i vyčkání běžících operací po timeoutu před
zahájením dalšího případu. Jde o otevřenou práci, nikoli potvrzenou opravu
výkonu nebo ukončení Git operací. Další opakování runtime ani úplné
zdrojové sady v této dokončovací jednotce neprobíhá.

## Nadále otevřené brány

Varianta A zachovává plný [PRD v1.1](../../PRD_v1.1.md); varianta B není
schválená a produkční sandbox nevznikl. FR-VCS-20, vlastnictví náhradního
indexu, okno výměny metadat mezi kontrolou a použitím (TOCTOU), bezpečný konec
procesů a obnova registrace agenta po pádu zůstávají otevřené podle
[Git předání](../r4-git-handoff.md) a [akceptace R4](../r4-acceptance.md).

[Příprava R5](../r5-readiness.md) stále vyžaduje shodné skutečné/fake demo na
malém TypeScript/React projektu, čisté Windows 11, povinné požadavky a jejich
evidenci, projektor, záložní video a osobní generální zkoušku autora.
Autor výslovně zvolil příběh cenové kartičky s 10% slevou podle
[návrhu demonstrační smlouvy](../defense/o1-demo-contract-draft.md).
Schválení zahrnuje matematické zaokrouhlení na celé Kč včetně 105 → 95.
Offline příprava `9fd9b5b` je dokončená a [finální ověření](r5-demo-preparation-2026-12-26.md)
prošlo **11/11 kontrolami**: počáteční i referenční typy/testy/build,
přesně čtyři referenční změny, externí kontroly včetně vykreslení Reactu
a klikání, obnova počátečních otisků se zachováním ruční poznámky a úklid.
Dva neúspěšné preflight pokusy jsou zachované odděleně. Použity byly
instalované závislosti worktree; samostatný fixture lockfile a čisté
Windows npm ci jsou PENDING. Nejde o skutečný živý/fake end-to-end průchod
nástroji Codrynu, 10/10 ani simulaci výpadku API a nevzniká tím souhlas
s placenými požadavky nebo přijetí důkazů. Historické technické fixture tyto kroky
nenahrazují. Nové placené modelové
požadavky, push ani PR neproběhly; roadmapa a akceptace se tímto nemění.
