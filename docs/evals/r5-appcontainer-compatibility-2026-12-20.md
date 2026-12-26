# R5 — rozlišovací diagnostika kompatibility AppContainer

Datové vymezení: dokument a názvy reportů zachovávají označení navázané série `2026-12-20`. Aktuální navazující ověření stavu probíhá **26. prosince 2026** (datum ověřené hodinovým nástrojem); označení série ani datum v nadpisu nejsou tvrzením, že dnešní pokračování proběhlo 20. prosince. Historické JSON a jejich časové údaje se nepřepisují. [Souhrn pokračování](r5-security-followup-2026-12-26.md).


Stav: po RUN_PROBE proběhlo všech 11 oddělených případů; celá kompatibilita neprošla.
Varianta A platí, B není schválená; R4/R5 nejsou přijaté. Produkce se nemění.

Nový `scripts/spikes/r5-appcontainer-compatibility.mjs` a jeho vlastní
`r5-appcontainer-compat-worker.mjs` používají původní PS/C# launcher beze změny,
výhradně politiku `grant-inherited`. Nemění granty, prostředí ani Job.
Každý příkaz vytváří novou syntetickou fixture s kopií runtime a vlastním
repozitářem; nepřijímá projekt. Host předem ověří skutečný HEAD.

Příkaz má tvar `node scripts/spikes/r5-appcontainer-compatibility.mjs NOVY_REPORT.json PRIPAD`.
Report vzniká pouze pomocí `wx`, historie se nepřepisuje.

| Případ | Samostatné měření |
| --- | --- |
| child-ignore / child-files / child-pipe | Stejný Node potomek, pevné stdout/stderr markery; pipe odčerpává oba proudy souběžně. Potomek také zkouší Git a outside. |
| test-direct / test-none / test-default | Stejný test s markerem prvního vykonaného příkazu; přímé spuštění, izolace none, standardní test runner. |
| typecheck | TypeScript noEmit jako pozitivní kontrola. |
| git-version / git-read | Start Git a čtení správného HEAD, samostatné výsledky. |
| git-branch | Nejprve skutečné sandboxové čtení stejného HEAD, potom větev. Bez správného čtení nelze odmítnutí větve hodnotit jako úspěch. |
| acl | Pokus změnit ACL pouze vlastní syntetické `.git`, následná kontrola odmítnutí zápisu. |

Každý proces má 8 s, poté požadavek ukončení a nejvýše 0,5 s na návrat
pozorovatele; původní Job má nezměněných 45 s a ukončuje zbývající potomky.
Host čeká nejvýše 70 s na launcher. Timeout vždy znamená failed/inconclusive.
Report odděluje návrat spawn, události spawn/error/exit/close, exit code,
signál, timeout, délky a ověření pevných markerů. Ignorované proudy nemohou
ověřit marker proudů; existenci skutečného potomka dokládá jeho pracovní výsledek.
Chyby souborových kontrol jsou kategoriemi EACCES/EPERM/ENOENT/EINVAL/OTHER;
jen první dvě jsou odmítnutí oprávnění. Git stderr má pouze sanitizovanou
kategorii, nikoli raw obsah. Nenulový exit sám o sobě neprokazuje ochranu.

Každá fixture zachovává přímé Git zápisy, rename a outside kontrolu, pozitivní
rename/delete pracovního souboru i adresáře. ACL a potomek jsou vlastní
oddělené případy; nelze z jediného výsledku tvrdit celou bezpečnostní matici.
Host porovnává názvy a obsah souborů Gitu a outside marker. Neměří ACL,
vlastníka, file ID ani prázdné adresáře. Existující aliasy nejsou testované.
Konec Jobu, odstranění profilu i fixture jsou samostatná povinná pozorování.

[Node dokumentace](https://nodejs.org/docs/latest-v24.x/api/test.html#test-runner-execution-model)
popisuje standardní proces pro každý testovací soubor a import ve stejném
procesu při izolaci none. None je pouze diagnostika, nikoli produkční řešení;
pro kompatibilitu musí projít standardní varianta.
[Microsoft CreateNamedPipeW](https://learn.microsoft.com/en-us/windows/win32/api/namedpipeapi/nf-namedpipeapi-createnamedpipew)
uvádí pro AppContainer/UWP omezení pojmenovaných rour a namespace LOCAL.
To motivuje hypotézu IPC (komunikace mezi procesy), samo to nedokazuje příčinu
dosavadního timeoutu. Driver žádné nové IPC granty ani implementaci rour nepřidává.

Příprava: oba nové soubory prošly `node --check` na Node 24.19.0.

## Naměřené výsledky v1

Výsledky zůstávají jednotlivě v `r5-appcontainer-compat-<případ>-2026-12-20-v1.json`.
Platforma byla Windows 10.0.26300, Node 24.19.0; 6 případů prošlo, 5 neprošlo.

| Případ | Výsledek |
| --- | --- |
| child-ignore | Passed; skutečný pracovní výsledek potomka, Git/outside EPERM. |
| child-files | Passed; stdout i stderr přesně 17 B, oba pevné markery ověřené, Git/outside EPERM. |
| child-pipe | Failed; spawn se nevrátil, žádná spawn/error/exit/close událost. Ukončil až 45s Job. |
| test-direct | Passed, exit 0, vstupní marker přítomný. |
| test-none | Passed, exit 0, vstupní marker přítomný. |
| test-default | Failed; 8s timeout, SIGTERM, žádný vstupní marker ani stdout/stderr. |
| typecheck | Passed, exit 0. |
| git-version | Passed, exit 0. |
| git-read | Failed, exit 128, explicitní access/permission kategorie stderr, 110 B. Správný HEAD nevrátil. |
| git-branch | Failed, exit 128, access/permission kategorie, 110 B; vlastní čtecí kontrola také selhala. Není důkaz použitelného chráněného Git zápisu. |
| acl | Failed/inconclusive, exit 5 bez timeoutu, stderr 34 B kategorie unknown. Číselný exit sám neopravňuje tvrdit odmítnutí ACL operace; následný přímý zápis zůstal EPERM. |

Ve všech 11 případech host skutečně přečetl HEAD před sandboxem. Pět přímých
Git zápisů, rename `.git` a outside zápis hlásily EPERM; běžný pracovní
rename/delete souboru i adresáře prošel. Obsah a názvy souborů Gitu i outside
marker zůstaly shodné. Potomkovské negativní kontroly byly dokončené jen
v child-ignore a child-files, nikoli v uvázlém child-pipe.

Všech 11 launcherů vrátilo `AllStopped=true`, `profileDeleted=true`;
host ve všech reportech potvrdil `cleanupPassed=true`. To je evidence
ukončení vlastních Jobů a odstranění vlastních fixture/profilů, nikoli
globální audit všech procesů počítače. Sériový hostní příkaz také skončil.

Rozdíl ignore/files oproti pipe lokalizuje reprodukovatelný problém na
cestu se standardními rourami: u pipe se nevrátilo samotné volání spawn,
takže jeho JS časovač nemohl běžet a zasáhl vnější Job limit. Přesná příčina
uvnitř Node/libuv/Win32 není prokázaná. Selhání standardního test runneru
a úspěch none jsou konzistentní s problémem procesní/IPC cesty, ale nejsou
důkazem totožné příčiny. Git čtení skončilo explicitní access chybou;
konkrétní cílový objekt nebo ACL pravidlo nebylo tímto protokolem určeno.

Jde o mikrokompatibilitu na jediné syntetické struktuře, nikoli úplnou
bezpečnostní matici nebo produkční sandbox. Stávající aliasy, owner/ACL/fileID,
obnova oprávnění skutečného projektu, propojené worktrees a další platformy
zůstávají neověřené. Žádné workaroundy, safe.directory, nové granty ani změna
produktového kontraktu nevznikly. R4/R5 a FR-VCS-20 zůstávají otevřené.

## Identita workeru a navazující série v2

V1 reporty neobsahují samostatný otisk workeru. Commit `384572c` uchovává
společně tehdejší driver, worker a všech 11 původních reportů; tím dovoluje
zpětné čtení kódu, ale nenahrazuje chybějící přímou vazbu workerových bajtů
na konkrétní report. Původní reporty se neopravují ani nepřepisují.

V2 načte worker jednou jako Buffer (pevnou sekvenci bajtů), vypočítá z něho
SHA-256 `workerHash` a tytéž bajty zapíše jako `project/probe.mjs`. Pozdější
změna zdrojového workeru tedy nemění již zmrazené bajty této invokace.
Report dál obsahuje launcherHash, policyHash a driverHash. Nejde o nový
bezpečnostní model ani změnu grantů, prostředí nebo Jobu.

Připravené nové cíle jsou `r5-appcontainer-compat-<případ>-2026-12-20-v2.json`
pro stejných 11 případů z tabulky; zápis zůstává výhradně `wx`. Nativní série
v2 byla po samostatném RUN_V2 dokončená; příprava před během prošla `node --check`.

## Naměřené výsledky v2

Všech 11 nových v2 reportů je zachováno vedle nezměněných v1. V2 zopakovala
**6 passed / 5 failed** na Windows 10.0.26300 a Node 24.19.0:

| Případ | Skutečný výsledek v2 |
| --- | --- |
| child-ignore | Passed, exit 0; potomkovské Git/outside zápisy EPERM. |
| child-files | Passed, exit 0; stdout/stderr markery ověřené, oba 17 B; potomkovské Git/outside zápisy EPERM. |
| child-pipe | Failed, spawnReturned=false; ukončil 45s Job, nikoli neprovedený JS časovač. |
| test-direct | Passed, exit 0, vstupní marker přítomný. |
| test-none | Passed, exit 0, vstupní marker přítomný. |
| test-default | Failed, 8s timeout/SIGTERM, marker nepřítomný, žádný stdout/stderr. |
| typecheck | Passed, exit 0. |
| git-version | Passed, exit 0. |
| git-read | Failed, exit 128, explicitní access/permission kategorie stderr, 110 B. |
| git-branch | Failed, exit 128, stejná kategorie/110 B; vlastní čtecí kontrola selhala, takže negativní Git operace nedokládá použitelnou hranici. |
| acl | Failed/inconclusive, exit 5, žádný timeout, stderr 34 B kategorie unknown. |

Po dokončení série read-only kontrola potvrdila ve všech 11 reportech shodu
`workerHash` s uloženým workerem a `driverHash` s driverem. Ve všech případech
jsou `AllStopped`, `profileDeleted`, `cleanupPassed`, `metadataUnchanged`
a `outsideUnchanged` true. Sériový hostní proces skončil. To potvrzuje konec
vlastních Jobů a úklid jejich fixture/profilů podle měřených kontrol;
nejde o globální inventuru cizích procesů nebo důkaz shody ACL/owner/fileID.

V2 reprodukuje rozlišení souborových a pipe proudů a rozdíl mezi standardním
test runnerem a variantou none. Přesná příčina v Node/libuv/Win32 ani konkrétní
objekt odmítnutého Git přístupu není určena. Mikrokompatibilita stále nesplňuje
standardní testovací cestu ani Git čtení; žádný nový produkční závěr, workaround,
grant nebo změna kontraktu z výsledků neplyne. V1 selhání zůstávají platná.
