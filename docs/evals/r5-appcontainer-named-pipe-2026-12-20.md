# R5 — jednorázová diagnostika pojmenovaných rour

Stav: nová zaznamenaná matice v2 dokončena; úzká hypotéza podpořena.
Varianta A a plná záruka zůstávají. Produkce ani Node binary se nemění.
Navazující ověření proběhlo 26. prosince 2026; datum 20. prosince v názvech
souborů je zděděné označení diagnostické série, nikoli datum tohoto běhu.

Primární [pipe.c Node 24.19.0](https://raw.githubusercontent.com/nodejs/node/v24.19.0/deps/uv/src/win/pipe.c)
na řádcích 101–103 skládá jméno bez LOCAL. `uv__pipe_server` (194–229)
při access denied nebo pipe busy zkusí další číslo bez konečného limitu.
Tím může při trvalém odmítání uváznout; neprokazuje to samo o sobě skutečný
průběh dosavadního uvázlého procesu. [process.c](https://raw.githubusercontent.com/nodejs/node/v24.19.0/deps/uv/src/win/process.c)
volá přípravu standardních proudů před CreateProcessW (945 a 1002).

Nová sonda používá CreateNamedPipeA, jeden pokus pro libuv tvar a jeden pro
LOCAL tvar. Parametry odpovídají prvnímu serverovému konci stdin:
DUPLEX (3), OVERLAPPED (0x40000000), WRITE_DAC (0x40000), FIRST_INSTANCE
(0x80000), dohromady 0x400C0003. `uv__create_stdio_pipe_pair` (368–400)
pro dětský čtecí konec přidává serveru oba směry a vždy NONBLOCK;
`uv__create_pipe_pair` (247–270) překládá příznaky na Win32.
Mode 0 je BYTE/READMODE_BYTE/WAIT,
jedna instance, oba buffery 65536, timeout 0 a null security attributes.
Konkrétní příznaky vysvětluje [Microsoft CreateNamedPipeA](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-createnamedpipea).
Microsoft uvádí omezení AppContainer/UWP a LOCAL namespace; úspěch LOCAL
neprokáže opravu Node ani obousměrnou komunikaci nebo celou kompatibilitu.

Použitý příkaz zaznamenané v2 po samostatném RUN_PIPE (připnutý Node 24.19.0):

```text
node scripts/spikes/r5-appcontainer-named-pipe-diagnostic.mjs RUN_PIPE docs/evals/r5-appcontainer-named-pipe-2026-12-20-v2.json
```

Driver přijímá pouze nový report, vytváří vlastní kanonickou syntetickou
fixture pod temp a používá nezměněné bajty původního PS/C# launcheru s
grant-inherited. PS stále spouští kopii Node. Nový worker z ní spustí EXE
jako potomka se souborovými standardními proudy, stejným prostředím a
zděděným AppContainer tokenem i Jobem. Nativní sonda kontroluje vlastní
AppContainer stav a shodu SID s původním profilem; SID nikdy nereportuje.
Nevzniká nová politika, grant ani výjimka Jobu. C# kompiluje Windows csc;
pokud CLR v daném kontejneru nenastartuje, výsledek je nevyhodnotitelný.

Obě hostní varianty musí úspěšně vytvořit a zavřít handle, jinak sandbox
experiment neproběhne. Každé CreateNamedPipeA je právě jednou bez retry;
GetLastWin32Error se čte ihned a při úspěchu se kód normalizuje na 0.
Úspěšné handly se vždy zavírají a výsledek close je součástí důkazu.
Report povoluje pouze booleany, číselné chyby a hashe konkrétních bajtů
nativního zdroje, EXE, workeru, driveru, launcheru a politiky.
Neobsahuje skutečná jména rour, cesty, SID, účty, raw výstupy ani klíče.
Hostní prostředí je whitelist systémových proměnných; sandbox prostředí
zůstává přesně podle původního launcheru.

Závěr smí být vyhodnocen jen při potvrzeném tokenu, návratu potomka,
AllStopped, odstranění profilu i fixture a shodě obsahu/názvů syntetického
Gitu a outside markeru. Tyto kontroly nejsou audit vlastníků/ACL/file ID,
prázdných adresářů ani všech procesů hostitele. Pouhá shoda namespacu ani
chyba 5 sama neprokazuje přesnou kernelovou příčinu původního Node timeoutu.
Výsledky zůstanou v novém JSON pomocí wx; starší historie se nepřepisuje.
R4/R5 ani bezpečnostní či kompatibilitní brány se tím neuzavírají.

## Pokusy a výsledky

První příkaz systémovým Node 24.20.0 odmítla přesná verze guardu ještě
před vytvořením fixture a kompilací. Následující pokus s připnutým Node
24.19.0 skončil odmítnutím zápisu závěrečného reportu (EPERM): worktree
leží mimo zapisovatelné kořeny příkazového sandboxu. Report v1 nevznikl,
měření se nezachovalo a boolean cleanup není zpětně známý. Tento pokus
zůstává inconclusive. Následná čtecí kontrola před v2 nenašla žádný proces
named-pipe/csc/powershell/node ani odpovídající dočasnou fixture; to
nenahrazuje nezachovaný výsledek původního Jobu či odstranění profilu.

Driver po úzké opravě vypíše bezpečný report i při selhání wx zápisu a
zachová neúspěšný návrat. Kontrola syntaxe na připnutém Node prošla.
Nově autorizovaná v2 použila stejný Node 24.19.0, stejné příznaky a
grant-inherited. Spuštění mimo omezení zapisovatelných kořenů umožnilo
uložit nový [report v2](r5-appcontainer-named-pipe-2026-12-20-v2.json);
nešlo o změnu Windows grantů ani povýšení na administrátora.

| Kontext | Varianta libuv | Varianta LOCAL |
| --- | --- | --- |
| Host | success, code 0, handle zavřen | success, code 0, handle zavřen |
| AppContainer potomek | failure, code 5 (ERROR_ACCESS_DENIED), bez handle | success, code 0, handle zavřen |

Hostní pozitivní kontroly prošly obě. Vlastní token sondy odpovídal
očekávanému kontextu v obou případech. Launcher potvrdil AppContainer,
ProfileSidMatches, AllStopped i profileDeleted; potomek i launcher
skončily s 0 bez timeoutu. Obsah/názvy syntetického Gitu a outside marker
zůstaly shodné. Profil i fixture byly odstraněny, cleanupPassed=true.
Hostní příkaz i jeho pozorovací session skončily. Jde o ukončení vlastního
Jobu v2 a hostního příkazu, nikoli globální audit systému.

Report váže přesné bajty zdrojů, EXE, workeru, driveru, původního launcheru
a politiky pomocí SHA-256. EXE hash je
`43363e48f77ab07ace6ca91ad75e03e1009bee176bdbbe8fac60930185328c79`.
Výsledky podporují vysvětlení, že libuv jmenná varianta je v tomto tokenu
trvale odmítána chybou 5, kterou zdrojová smyčka bere jako důvod opakovat.
Sonda mění současně namespace i prefix: libuv používá `\\?\pipe`,
Microsoft LOCAL varianta `\\.\pipe\LOCAL`. Matice proto samostatně
neodděluje účinek prefixu od LOCAL segmentu. Neobsahuje debuggerovou
stopu původního uvázlého procesu, nepřipojuje klienta a nezjišťuje
obousměrnou komunikaci. Žádné původní timeouty nejsou přeznačené na úspěch;
Node zůstává beze změny a standardní test runner ani Git nejsou opravené.
