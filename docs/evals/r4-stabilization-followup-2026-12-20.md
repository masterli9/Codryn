# R4 → R5 — navazující diagnostika 20. prosince 2026

**Dílčí stabilizace, R4 ani R5 nejsou přijaté.** Navazuje na commity
`046bae3` a `9669894` na větvi `codex/r5-security-diagnostics`, výchozí main
`611bc20`. Souběžná UI větev se nepoužila. Prostředí zůstává Windows
`10.0.26300`, Node 24.19.0, npm 11.17.0 a Git 2.55.0.windows.5.
Žádné nové modelové požadavky ani náklady nevznikly.
Opravy popsané níže jsou v commitu `e2c08d3`.
Ověřovací spouštěč, testovací prostředí a sdílený workflow deadline jsou
v `419602c`; bezpečné protokoly izolace a auditu v `9547642`.

## Potvrzené příčiny a provedené opravy

1. **TypeScript průchod s Gitem.** Původní šestisekundový refresh vyčerpal
   přibližně 2,7 s čekáním na rezervaci workspace a 3,3 s sekvenčními Git
   sondami. Nezávislé čtecí sondy indexu, HEAD, větve a bezpečnosti filtrů
   nyní běží souběžně; před návratem chyby se vždy dokončí všechny procesy.
   Před/po kontrola všech identit zůstává. Nový test opakovaně mění externí
   index mezi čteními statusu: snapshot se odmítne a externí obsah zůstane.
   Cílená sada Git identity a obou TS průchodů prošla **6/6 za 95,80 s**.
   Produkční limity se nezměnily.
2. **Zakázaný stage/unstage.** Neakční strana přejmenování se dříve odmítala
   až po přípravě nativních zámků a pomocného indexu. Nová časná kontrola
   odmítne takový požadavek před vznikem zápisových zdrojů; kontrola pod
   ochranou indexu zůstává také. Regresní test nejprve selhal na vynucené
   chybě `WindowsGitLocks.prepare`, po opravě prokázal, že se tato metoda
   vůbec nevolá a index se nemění. Pět navazujících případů prošlo
   **5 passed / 42 skipped filtrem za 34,10 s**.
3. **Pozorování workspace.** Windows při zápisu interního WAL souboru hlásil
   kromě jeho názvu i `change .git`. Tato atributová událost zneplatnila
   jinak shodný stav. Ignoruje se pouze změna téže fyzické běžné složky;
   `.git` pointer, náhrada složky, přejmenování i soubory Gitu dále
   zneplatňují stav. Asynchronní klasifikace má omezenou frontu a čas,
   nejistota vrací neúplné pozorování. Sada prošla **10/10**; zahrnuje i
   původní A→B→A změnu, HEAD a nové testy pointeru a náhrady adresáře.
4. **Spouštění pádových sond.** Samostatný Node se strip-types neuměl vyřešit
   import `windows-fixed-volume-probe.js` ze zdrojového koordinátoru `.ts`.
   Host skončil dřív, než vznikl worker. Testy nyní bundlují vlastní host
   stejně jako packaging, ale používají aktuální nativní zdrojové soubory.
   Celá cílená dvojice souborů prošla **15/15 za 37,09 s**. Dva případy
   skutečně ukončují worker před/po záznamu; názvy už netvrdí pád hosta.
   Tyto výsledky nenahrazují chybějící pádovou matici produkční aplikace.
5. **Rozsah limitu složeného Git testu.** Jeden 45sekundový signál dříve
   pokrýval devět samostatných uživatelských operací; v úplné regresi se
   vyčerpal během třetího stage. Každá operace má nyní samostatný stejný
   45sekundový limit a celý složený test pevný strop 210 s. Izolovaně prošel
   **1 passed / 46 skipped filtrem za 78,41 s**; stage 15,93 s, unstage
   14,98 s, další stage 15,87 s, commit 19,05 s. Jde o opravu rozsahu
   testovacího rozpočtu, nikoli zrychlení produkčních zápisů či změnu jejich
   limitů. Výstup uchovává doby všech devíti kroků.

## Úplná zdrojová regrese a navazující kontroly

První nová úplná regrese (`r4-source-regression-2026-12-20-v2.json`)
**selhala: 959 passed / 10 failed / 4 skipped, 1 523,37 s**.
[Přenositelné shrnutí](r4-source-regression-v2-2026-12-20-summary.json) váže
výsledek na otisk úplného lokálního reportu. Všech 150
souborů bylo spuštěno, žádný worker nechyběl. Šest selhání bylo v Git
workflow (včetně kontaminace následných testů neobnoveným mockem po timeoutu),
tři v nativních sondách a jedno v pozorování workspace. Oba TypeScript
průchody v této invokaci prošly, stejně jako úložiště klíčů a Electron sonda.
Tento výsledek se nepřepisuje cílenými úspěchy.

Příkaz úplné regrese po všech uvedených opravách ukládá nový report `v3`:

```powershell
node node_modules/vitest/vitest.mjs run --maxWorkers=1 --no-file-parallelism --reporter=default --reporter=json --outputFile=.r3-artifacts/r4-source-regression-2026-12-20-v3.json
```

Běh v3 přerušilo prostředí bez závěrečného reportu; proces před v4 již
neběžel. V4 používá nový report i samostatný log. Během v4 Windows vstoupil
do moderního úsporného režimu v 16:25:00 a opustil jej v 17:01:15 místního
času; [přesné události 506/507](r4-power-events-2026-12-20.json) byly přečteny
ze systémového logu. Git soubor skončil 45/47: test evidence nového indexu
trval 2 151,375 s a selhal, stejně jako dřívější 30sekundový rename-stage.
U dřívějšího timeoutu není příčina potvrzená; uspání je jeho automatickým
vysvětlením neprohlašujeme. Celý v4 skončil **969 passed / 2 failed /
4 skipped, 3 606,80 s**, 146 souborů prošlo, jeden selhal a tři byly
přeskočené. [Shrnutí a otisk úplného reportu](r4-source-regression-v4-2026-12-20-summary.json)
zůstávají failed. V této úplné invokaci prošly také všechny opravené
nativní sondy (14 + 1), observer (10), Git identity (4) a oba TS průchody.

Pro opakování vznikl vývojový wrapper `scripts/with-system-awake.ps1`:
po dobu podřízeného příkazu žádá `ES_CONTINUOUS | ES_SYSTEM_REQUIRED`,
v `finally` vrací předchozí požadavek a zachovává neúspěšný exit příkazu.
Krátký Node příkaz s kódem 0 i 7 byl skutečně ověřený. Nemění trvalý plán
napájení, nevyžaduje rozsvícenou obrazovku ani away mode a nebrání ručnímu
uspání uživatelem. [Windows API](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-setthreadexecutionstate).

Samostatný běh v5 používá tento wrapper, stejné sériové testy a nový report
i log. Nekonají se s ním souběžné experimenty. Produkční kód ani limity se
nezměnily; testovací Git příkazy v `project-git-state.test.ts` výslovně
používají očištěné fixture prostředí a omezený timeout.

Ve v5 se objevila událost 506 v 17:16:18, ale celý Git soubor následně
prošel **47/47 za 577,365 s**, včetně obou selhání v4. Systémové API při
diagnostice potvrdilo síťové napájení (`ACLineStatus = 1`). Samotná 506
označuje vstup do moderního standby při vypnutí obrazovky; není důkazem,
že se desktopové procesy skutečně pozastavily. Na síti může aktivní power
request blokovat následnou nízkoenergetickou fázi, na baterii má tato
ochrana nejvýše pět minut. [Popis fází Windows](https://learn.microsoft.com/en-us/windows-hardware/design/device-experiences/prepare-software-for-modern-standby).
Wrapper proto není příslib, že zabrání každé 506 ani ručnímu uspání.
Výsledek se posuzuje podle skutečného dokončení testů, ne jen podle logu
napájení. Příčina dřívějšího rename-stage timeoutu tím není potvrzená.

V5 celkově **prošel: 971 passed / 0 failed / 4 skipped, 1 238,63 s**,
147 souborů prošlo a tři byly přeskočené. [Přenositelné shrnutí](r4-source-regression-v5-2026-12-20-summary.json)
váže výsledek na SHA-256 úplného reportu, produkčních zdrojů, poslední
testovací úpravy a ověřovacího wrapperu. Není to přeznačení předchozích
neúspěchů ani nový důkaz jejich všech příčin.

Přeskočené případy: R0 packaged, R2 packaged, R4 TypeScript packaged
(samostatné přepínače běhu) a jeden skutečný souborový symlink test
podmíněný dostupným oprávněním Windows. První tři mají navázat na nový
balíček; chybějící symlink oprávnění se nemění a zůstává omezením důkazu.
Zdrojová regrese nenahrazuje desktop, čistou instalaci ani bezpečnostní
brány nepřímého shellu. Identita balíčku a výsledky aplikace následují
samostatně.
Testy s procesy běží postupně nad vlastními dočasnými fixture mimo omezený
sandbox. Žádné dřívější packaged/desktop výsledky nejsou důkazem těchto
nových produkčních zdrojů.

Kontrola typů prošla. Po opravě lintových chyb nového experimentálního
driveru prošel také lint a hranice závislostí (**427 modulů / 1 568 vazeb**).
Bezpečnostní audit npm se nově připojil a **selhal se 76 položkami včetně
6 critical a 39 high**. [Třídění a nezměněný lockfile](r5-dependency-triage-2026-12-20.md)
jsou oddělené od úspěchu statických kontrol. Aktualizace závislostí dosud
neproběhla; samotný `check:deps` kontroluje hranice vrstev, nikoli zranitelnosti.

## Nový balíček po úspěšné zdrojové regresi

Po posledním testovacím zpřesnění znovu prošly `npm run typecheck`,
`npm run lint` a `npm run check:deps` (427 modulů / 1 568 vazeb).
Poté `npm run package` sestavil Windows x64 balíček a `verifyBuild()`
potvrdilo jeho aktuální identitu. Staré `.r3-artifacts/build.json` bylo
před sestavením archivované zvlášť, starší výsledky se nezaměňují.

| Vstup / výstup | SHA-256 |
| --- | --- |
| Produkční zdroje, shodné se shrnutím v5 | `6efa4deeece900b49ef57e3726c040499ba6d4e60036260966e4089f0f4108a9` |
| app.asar | `8ee9ff32bdfbed523574664193a3da9a07df8714ad762f44d4b1c211c90b500f` |
| Codryn.exe | `5a2b003c7c38257646488ba726a4d0a2f21851cc18cae2e6a408e7734af5d3f7` |

Jde o vývojový balíček se stejnými závislostmi včetně dosud neopraveného
auditu, nikoli release candidate R5 nebo důkaz čisté instalace.
App ověření má samostatný nový log a report
`.r3-artifacts/r4-current-app-verification-2026-12-20.*`; před každou fází
znovu kontroluje shodu buildu. Výsledky se doplňují podle skutečného konce
jednotlivých kontrol.

- `tests/packaged` se zapnutými příslušnými přepínači prošly **4/4 za
  26,384 s**: skutečné R0/R2 Electron smoke, R4 TypeScript worker a validace
  neúplných/neplatných R3 reportů. Tři packaged skipy ze zdrojové sady tím
  mají nové samostatné ověření; původní zdrojový report se nemění.
- `scripts/verify-packaged-r3.mjs` prošel **všemi osmi fázemi v jediném
  příkazu za 73,060 s**: store, reopen, replace, remove, removed,
  workflow-git, workflow-non-git a cancel. Všechny reporty mají shodný build
  a `noPlaintextPassed`; návrat klíče po restartu, obě workflow a konec
  příkazového stromu potvrzuje stávající validátor. [Veřejné shrnutí](r4-packaged-r3-2026-12-20-summary.json)
  zachovává otisk úplného lokálního reportu. Profil je
  `.r3-artifacts/packaged-DXpuJb/`.

Desktop je samostatná další fáze; jeho výsledek se nepřebírá z těchto smoke
testů. Ověření nadále nepředstavuje obecnou pádovou matici Gitu ani hlavní
živý/fake R5 scénář.

## Desktop: společný limit a úplnost ověřovacího plánu

První nová invokace celé `tests/desktop` skončila po **600,056 s** na vnějším
`R3_GATE_TIMEOUT`, bez závěrečného Vitest JSON. Pět dokončených souborů
prošlo (12 testů); u probíhajícího R3 workflow vznikaly úspěšné průběžné
artefakty, nikoli závěrečný report celého souboru. [Původní agregát](r4-current-app-verification-v1-2026-12-20.json)
zůstává **failed**, přestože jeho dvě packaged fáze prošly. Nedokončené
desktopové případy se nepočítají jako úspěšné.

Stávající R3 spouštěč zahrnoval i šest R4 souborů do jediného původního
600sekundového rozpočtu. První oprava `scripts/verify-r3-desktop.mjs`
rozdělila R3 a R4 do dvou navazujících 600s fází. Původní limity
jednotlivých scénářů, dvacet opakování workflow ani jejich aserce se nemění.
Jde o změnu rozsahu ověřovacího rozpočtu, nikoli zvýšení produkčního limitu.

Plán automaticky načte všechny aktuální desktopové testy; neznámou skupinu,
duplicitu, nepodporovanou cestu nebo chybějící R3/R4 odmítne. Pro každý
výstup vyžaduje přesnou shodu skutečně spuštěných souborů s plánem, žádný
failed ani skipped test a nezměněný build před i po fázi. Při chybě další
fáze nezačne. Vzniká nový oddělený adresář `desktop-gate-*` s oběma reporty
a agregátem. Čtyři testy nového plánovače nejprve selhaly pro variantu
s jedinou fází; po rozdělení a doplnění kontrol prošly 4/4. Skutečný
původní běh navíc prokazatelně selhal na 600 s. Zacílený lint a kontrola
syntaxe prošly.

Nová skutečná brána používá stejnou již ověřenou produkční binárku; měnily
se pouze externí ověřovací skripty. Není vydávaná za jednu úspěšnou původní
Vitest invokaci. Výsledek obou nových fází se doplní až po dokončení.

První skutečný běh nového plánovače (`desktop-gate-EQ0xgG`) skončil v R3
**20 passed / 10 failed / 0 skipped**; R4 se podle fail-closed pravidla
nespustilo. [Agregát zůstává failed](r4-desktop-v2-2026-12-20-summary.json).
Nejde tedy jen o původní společný limit. První Git případ neviděl tlačítko
oprávnění do 25 s a devět dalších pokusů narazilo na dosud čekající první
běh; v Git profilu vznikl jediný job, nikoli deset nových běhů.

[Časová osa pouze stavů a časů ze syntetické DB](r4-desktop-permission-timeline-2026-12-20.json)
potvrzuje založení jobu v 16:59:32.198Z, start v 16:59:39.008Z a požadavek
na oprávnění v 16:59:59.475Z, tedy **27,277 s od založení**. Čtení i patch
uspěly. Backend nezůstal zaseknutý na modelu; čekající příkaz zrušilo až
zavření testovací aplikace. To nevypovídá o latenci živého poskytovatele.

`r3-workflow.test.ts` nyní rozděluje stávající **60sekundový** limit celého
případu na společný nejvýše **45sekundový UI rozpočet** a kontrolu baseline.
Původní oddělené čekání 25 + 25 + 15 s se navíc do 60 s ani nevešlo.
Produkční limity, skutečné schválení, kontrola dat i všech dvacet opakování
zůstaly. Po první chybě se zbytek daného režimu přeskočí, aby nevytvářel
devět falešných následných selhání; jakýkoli skip však brání úspěchu celé
desktopové brány. Není vložen žádný automatický reset ani obcházení oprávnění.

Nově se ukládají jen bezpečné časy jednotlivých UI milníků. Izolovaný
první Git případ prošel **1 passed / 19 skipped filtrem, 52,75 s**:
oprávnění viditelné ve 20,883 s, ověřeno ve 27,467 s, vráceno ve 37,632 s,
celý případ 38,062 s. Tento jiný rychlejší pokus neprokazuje zrychlení
produkce ani nenahrazuje úplných 10/10. Znovu prošly typy, lint i hranice
závislostí. Úplná nová brána má samostatný log
`.r3-artifacts/r4-current-desktop-v3-2026-12-20.log`.

Tento 45s mezilimitem omezený pokus **neprošel**: R3 skončilo 20 passed /
1 failed / 9 skipped za 360,561 s, R4 se nespustilo. [Agregát v3](r4-desktop-v3-2026-12-20-summary.json)
se nepřepisuje. První Git případ viděl oprávnění ve 29,297 s a ověření
ve 35,397 s, ale vyčerpal 45 s při čekání na návrat. Screenshot ukazuje
probíhající „Vracení…“, bez chyby; read-only DB potvrzuje `change.revert`
jako succeeded v 17:15:20.755Z. Dodatečný 45s mezilimit byl chybná volba
ověřovacího rozpočtu, není to prokázaná chyba vracení dat.

Finální test proto odvozuje všechny čekací kroky z **jediného původního
60s limitu celého případu** (`workflowTimeoutMs`). Žádný nový čas nad 60 s
nepřidává; kontroly baseline i auditu zůstávají uvnitř tohoto limitu.
Předchozí pokus není vydávaný za úspěšný a rychlejší izolovaný průchod
neprokazuje, jak by dopadl tento pomalejší pokus.

Finální ověřovací plán zachovává všechny soubory obou etap, ale provádí je
**po jednotlivých souborech**, nejvýše 600 s na soubor a **25 minut celkem**.
Původní limity případů se nemění. Tím rozpočet celé rostoucí sady nezávisí
na tom, kolik opakování obsahuje konkrétní etapa. Každý soubor má vlastní
nový JSON; agregát kontroluje úplnost, nulové skipy a shodu buildu. Výsledek
tohoto konečného běhu je v novém logu
`.r3-artifacts/r4-current-desktop-v4-2026-12-20.log`.

**Konečný desktop v4 prošel 36/36, 0 failed / 0 skipped, všech 10/10
souborů.** [Úplný bezpečný agregát](r4-desktop-v4-2026-12-20-summary.json)
obsahuje skutečný manifest, hash spouštěče, otisky všech dílčích JSON
a stejnou identitu zdrojů/ASAR/executable. Součet invokací je 847,468 s,
pod pevným stropem 25 minut. R3 má 30 testů včetně Git 10/10 a non-Git
10/10; šest R4 souborů má šest dalších testů (historie, přepnutí větve,
staged návrh, otázky, reference, repo mapa). Kontroly typů, lint i hranice
závislostí před tímto během znovu prošly. Produkční kód se po sestavení
neměnil.

Jde o novou úplnou bránu složenou ze samostatných souborových invokací,
nikoli zpětně úspěšný desetiminutový celek nebo jediný Vitest příkaz.
Pokusy desktop v1–v3 zůstávají failed. R3 referenční opakovatelnost není
automaticky novým hlavním TypeScript/React scénářem R5.

## Čerstvá TypeScript evaluace

`scripts/eval-r4-typescript.mjs` s novou výstupní cestou prošel **19/20**, při
požadovaném minimu 18/20. [Report](r4-ts-queries-stabilization-2026-12-20.json)
má stejný produkční source hash `6efa4de...108a9`, verzi TypeScript 6.0.3,
dataset hash, worker hash a všech dvacet výsledků. Nepoužívá modelové API.
Neshoda `refs-alias` vrací navíc `src/index.ts:1:23`; očekávaná data se
kvůli zelenému výsledku neměnila. Samotné splnění minima není tvrzením
o správnosti všech aliasových referencí; rozdíl zůstává k posouzení.
Přímé porovnání s archivním `r4-ts-queries-report.json` potvrdilo shodný
dataset hash i celé očekávané/pozorované tělo této neshody. Jde o čerstvě
potvrzený známý rozdíl, nikoli nově předpokládanou regresi.

## Izolace shellu a příprava obhajoby

Autor výslovně zvolil [variantu A](../decisions/r5-shell-git-boundary-options.md).
PRD v1.1 ani plná záruka se nezužují. [První experiment](r5-appcontainer-protocol.md)
**neuspěl**: správný AppContainer token dokázal přepsat Git metadata i
přejmenovat `.git`. Existuje pozitivní kontrola běžného zápisu a negativní
vnějšího zápisu; nejde o pouhé selhání startu. Vše proběhlo jen ve vlastní
syntetické fixture, která byla uklizena. Produkční sandbox nebyl přidán.
Druhá politika s konkrétními granty přímou souborovou hranici na stejné
fixture udržela. Po oddělení spouštěcí sondy prošel skutečný Node potomek,
ACL nástroj a TypeScript; nový soubor však nešlo opakovaně přepsat a Node
test neprošel. Třetí politika umožnila přepis nového souboru, ale selhalo
pozitivní Git čtení a Node test skončil timeoutem. Všechny tři politiky
zůstávají celkově failed; obecná kompatibilita a produkční matice nejsou
doložené. Poslední report rozlišuje timeout od skutečného odmítnutí příkazu.

Nezávisle vznikl [podklad vysvětlení architektury pro obhajobu](../defense/o1-architecture-notes.md).
Není to evidence generální zkoušky ani potvrzení porozumění autora.

Nadále je otevřené vlastnictví náhradního indexu commitu, okno výměny
metadat, úplná obnova agentní registrace a konec procesů, vymahatelná
izolace libovolného schváleného shellu, další M/O1 kritéria, úplná produkční
pádová matice Gitu a osobní přijetí. Aktuální vyjmenované automatické
packaged/desktop kontroly prošly; po opravách bezpečnosti a závislostí se
musí ověřit nová identita znovu. R5 navíc potřebuje shodný živý a
fake scénář, opakovatelnost, čistý Windows 11, projektor, video a časovanou
zkoušku. Tyto podmínky tento záznam neuzavírá.
