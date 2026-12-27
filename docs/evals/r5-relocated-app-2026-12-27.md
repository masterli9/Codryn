# R5: relokovaná aplikace — 27. prosince 2026

Stav: **PREPARED / RUNTIME PENDING**. Tento záznam neoznamuje úspěch aplikace.
Nový ověřovač `scripts/verify-r5-relocated-app.mjs` je připravený k nezávislému
review; příprava nespustila Electron, kopii balíčku, build, instalaci ani procesní
sondy. Runtime musí počkat na výslovný signál koordinátora `RUN_RELOCATED` po
ověření nového balíčku. Starý balíček po změně zdrojů/lockfile nelze použít.

Autor odmítl reinstalaci Windows 11 („k čemu čisté windows11, to určitě dělat
nebudu“). Tento protokol nevytváří účet Windows, VM ani instalaci a nemění
systémová nastavení. AC-O1-01 vyžaduje čistý podporovaný testovací účet;
US-01 obsahuje předpoklad čisté instalace Windows 11. Čerstvý aplikační profil
ve stávajícím účtu tato tvrzení nedokládá. Odmítnutí reinstalace samo nemění
povinné kritérium PRD; pravidla změn jsou v PRD v1.1 §0.2.2.

## Konkrétní ověření

Skript před kopírováním vyžaduje aktuální `verifyBuild()` ze
`scripts/r3-build-identity.mjs`. Zkopíruje úplnou složku skutečného Windows
balíčku do vlastního kanonického TEMP s prefixem `codryn-r5-relocated-`.
Odmítá symlink/junction v balíčku a vývojové předky (`.git`, `worktrees`,
`node_modules`); pracovní adresář aplikace je nový TEMP kořen.

Seznam všech souborů, velikostí a SHA-256 porovnává kopii s originálem před
spuštěním a obě složky znovu po něm. Explicitně vyžaduje EXE, ASAR, oba
JavaScript workery, nativní worker soubory PowerShell/C#, přibalený TypeScript,
procesní fixture, referenční projekt a licenci fontu. Celý manifest uchovává
ve vlastním TEMP. Nemění zdrojový guard ani produkční chování.

Dva po sobě jdoucí podporované headless režimy (bez grafického okna):

- R0: `--r0-smoke --r0-user-data-dir=<vlastní čerstvý profil>`, limit 60 s;
  ověřuje jedenáct existujících diagnostik a přítomnost SQLite/logu/zálohy.
- R3: `--r3-smoke --r3-phase=workflow-non-git
  --r3-user-data-dir=<jiný vlastní čerstvý profil>`, vnější limit 70 s,
  původní vnitřní limit 60 s zůstává. Skutečný backend otevře přibalený
  referenční projekt, provede deterministické demo, ověří je a vrátí změnu.
  Kontroluje výsledek, ASAR hash, platformu a kontrolu syntetického klíče.

R3 guard (`backend/infrastructure/src/filesystem/r3-profile-boundary.ts`)
vyžaduje existující kanonický profil pod `cwd/.r3-artifacts`; nový vlastní
TEMP kořen tuto podmínku splňuje bez rozšíření povolených cest.
`apps/desktop/src/main.ts` validuje smoke argumenty a nastaví `userData`
před `whenReady()` a vytvářením aplikačních služeb. R0 používá explicitní
absolutní cestu; launcher ji navíc omezuje na vlastní nově vytvořený profil.
R3 `workflow-non-git` používá režim `demo`, nikoli reálný model nebo HTTP.

Každá zděděná proměnná prostředí je odstraněna přes explicitní `undefined`
v konfiguraci `runGate`. Povolené jsou jen Windows runtime cesty,
explicitní adresář fyzického Node 24.19.0 a Git, vlastní USERPROFILE,
APPDATA, LOCALAPPDATA, TEMP/TMP a neinteraktivní Git nastavení. NODE_PATH,
NODE_OPTIONS, ELECTRON_RUN_AS_NODE, modelové klíče ani vývojářský PATH se
nepřebírají. Git globální/systémová konfigurace je vypnuta; systémové Windows
cesty a hostitelské nástroje jsou přiznané předpoklady. Jejich přenositelné značky fyzického původu, verze
a SHA-256 se zaznamenají. Verze Node je vynucená skutečným `process.version`.

Procesy spouští existující `runGate` s explicitním `cwd`, původními limity a
odděleným 5s limitem na potvrzení ukončení stromu po timeoutu. Dvě fáze mají
společný limit 140 s pro plánování spuštění. Kopírování/hashování do tohoto
runtime limitu nepatří. Při nepotvrzeném ukončení je výsledek INCONCLUSIVE;
TEMP se v žádném výsledku automaticky nemaže. Není žádné široké hledání nebo
ukončování ostatních procesů. Uchovávají se pouze vlastní syntetická data;
JSON nepřebírá stdout/stderr ani obsah skutečného profilu/klíče. `runGate`
ponechává dosavadní živý konzolový výstup aplikace.

## Příkaz po review a novém balíčku

Z autorizovaného worktree, přímo fyzickým Node (`$nodeExe` označuje ověřený Node 24.19.0 a `$reportFile` nový absolutní název reportu ve worktree):

```powershell
& $nodeExe scripts/verify-r5-relocated-app.mjs --run --git-executable $gitExe --report $reportFile
```

Git cesta se doplní až před autorizovaným během podle již známého hostitelského
nástroje. Příprava ji nyní nezjišťovala spuštěním sondy. Každý pokus musí mít
nový report; existující se nepřepisuje. Připravený `...-2026-12-27.json` je
pouze PENDING záznam, skutečný běh jej nesmí přepsat.

## Hranice důkazu

Úspěch by doložil spustitelnost relokovaného vývojového balíčku se skutečnou
SQLite a otevřením/vykonáním referenčního non-Git projektu za přiznaných
předpokladů Node/Git. Nedokládá instalátor, registr/uninstall, GUI/onboarding,
čistý účet/OS, časovanou generální zkoušku, projektor, živé API, 10/10 R5 ani
cenovou kartičku se samostatným lockfile. `cleanWindowsOsVerified`,
`cleanWindowsUserVerified` a `acO101Passed` zůstávají výslovně false i při
úspěchu obou diagnostik. Produktový kontrakt se nemění.

Přípravné ověření: `node --check` nového skriptu — viz předání koordinátorovi.
Typecheck/lint/dependency gate a runtime v tomto přípravném kroku neběžely;
produkční soubory se tímto úkolem nemění.

## Následné review: prostředí R0 a přenositelnost evidence

Runtime zůstává **PENDING**. Současný produkční R0 přeposílá pouze vybrané
proměnné a bez navazující opravy nepředává `GIT_CONFIG_NOSYSTEM` ani
`GIT_CONFIG_GLOBAL` do Git sondy. Výše popsané vypnutí systémové/globální
konfigurace je proto požadovaný stav launcheru, nikoli již prokázaná vlastnost
R0. Před spuštěním je povinná oddělená produkční oprava předávání těchto dvou
proměnných, její test a nový shodný balíček. Bez toho může působit hostitelský
Git hook nebo přesměrování URL; žádnou hostitelskou konfiguraci tento úkol nemění.

Nový verzovaný runtime souhrn ukládá cestu původu balíčku relativně k worktree,
značky `<provided-node-dir>`, `<provided-git-dir>`, `<windows>`, `<system32>` a
`<owned-probe>` místo osobních absolutních cest/PATH. Fyzickou kanoničnost
ověřuje při běhu, otisky souborů zůstávají zachované; verze Node pochází ze
spouštěče a Git z validované R0 evidence. Přesná umístění a úplné syntetické
smoke reporty mohou zůstat pouze v lokálním ignorovaném TEMP, nikoli ve
verzovaném souhrnu. Konzolový odkaz na lokální důkaz není součástí souhrnu.

## První skutečný běh nad novým balíčkem

[Run v1](r5-relocated-app-2026-12-27-run-v1.json) skončil s exit 0 a status passed. Původní přípravný JSON zůstává historicky pending. Nový balíček má zdrojový hash 12ce2a59ef21062a9d20c57f402f70c828802dfa756646348a6ecd8c97b7044d a ASAR 63b91112d7cc8a63bd55d9e9442925415b73721244cad4a9fddd51e7096ba8d3. Všech 242 souborů odpovídalo úplnému manifestu kopie i originálu před/po spuštění; závěrečná kontrola identity passed. R0 prošlo za 15 530 ms v limitu 60 s, R3 workflow-non-git za 13 560 ms při zachování vnitřních 60 s a vnějších 70 s. Oprava R0 předání konfigurace Gitu je v 0d0b39c; její dříve uvedená podmínka je tím splněna.

Důkazy a vlastní TEMP zůstávají zachované. Čistý Windows účet, OS, instalátor, GUI/onboarding a R5 price-card demo zůstávají tímto během neověřené; acO101Passed je false.
