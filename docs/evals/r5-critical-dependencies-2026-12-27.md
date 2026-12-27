# R5: odstranění kritických závislostí — 27. prosince 2026

**Aktuální stav: ověřený strom má 0 critical / 10 high / 16 moderate.** Nový package, distribuční EXE/ZIP, základní packaged testy 4/4 a relokované R0/R3 spuštění prošly. Izolovaná HMR v2 se stejným produkčním helperem prošla po opravě kolize názvů. Úplná zdrojová a desktopová regrese, běžné Codryn DEV HMR blokované CSP a bezpečnostní izolace zůstávají otevřené. Starší neúspěchy níže jsou zachované.

Výchozí stav je `556ca22` na `codex/r5-security-diagnostics`. Čerstvý audit před změnou (`r5-critical-dependencies-audit-2026-12-27-before.json`) doběhl s exit 1 kvůli nálezům: **68 položek, 2 critical / 44 high / 19 moderate / 3 low**. Počty označují zasažené balíčkové položky, nikoli unikátní CVE. Historické důkazy se nepřepisují.

## Ověřená cesta a podstatná překážka

Dnešní registry metadata potvrzují všech pět přímých Forge balíčků 8.1.2. Přesná migrace a první `npm install --package-lock-only --ignore-scripts --no-audit --no-fund --fetch-timeout=10000 --fetch-retries=0` prošly na Node 24.19.0. Samotné doporučení auditu aktualizovat Forge ale **není opravou obou critical nálezů**:

- Forge shared-types 8.1.2 → rebuild 4.2.1 → node-gyp 12.4.0 → tar 7.5.24. node-gyp stále vyžaduje `tar ^7.5.4`.
- Forge plugin-webpack 8.1.2 → webpack-dev-server 5.2.7 → sockjs 0.3.24 → websocket-driver 0.7.5. SockJS stále vyžaduje `websocket-driver ^0.7.4`.

V tomto bodě přípravy ještě skutečná instalace tohoto mezistavu neproběhla. Registry a instalační report jsou samostatné JSON soubory s dnešním datem. Nevyžádaný posun shell-quote 1.11.0 → 1.12.0 při novém řešení stromu byl vrácen podle přesných metadata a integrity registry.

Primární zdroje ověřené dnes: [Forge 8.1.2](https://github.com/electron/forge/releases/tag/v8.1.2), [Forge 8 migrace](https://github.com/electron/forge/releases/tag/v8.0.1), [kritický tar](https://github.com/advisories/GHSA-23hp-3jrh-7fpw), [tar oprava 8.0.2](https://github.com/advisories/GHSA-7c32-79xj-j3jp), [kritický websocket-driver](https://github.com/advisories/GHSA-v36f-rjg3-3v46), [další driver oprava 0.8.3](https://github.com/advisories/GHSA-mxfr-rg9v-vp3c).

## Posouzení úzké navazující migrace

Aktuální node-gyp 13.2.0 již vyžaduje tar ^8.0.2; jeho [changelog](https://github.com/nodejs/node-gyp/releases/tag/v13.2.0) opravu výslovně uvádí. Aktuální webpack-dev-server 6.4.1 už SockJS nemá. [Migrace WDS 6](https://github.com/webpack/webpack-dev-server/releases/tag/v6.0.0) ale mění Express 5 a middleware 8 a odstraňuje některá API. Nové Node engines obou balíčků splňuje projektový host 24.19.0.

Dvě přesná vynucení pouze pod konkrétními rodiči by šla mimo deklarované major rozsahy rodičů, proto je nelze vydávat za ověřenou kompatibilní opravu. Vyžadují skutečné instalační, nativní, balíčkovací i vývojové ověření. Před jejich zavedením byl tento nález a konkrétní návrh předán koordinátorovi. Neproběhlo `npm audit fix --force`, hromadné overrides, změna produkční bezpečnostní hranice, placené API, instalace aplikace do uživatelského profilu ani změna globálního nastavení Windows.

Výše uvedený mezistav před rodičovskými overrides ještě critical neuzavíral. Package, make a nový runtime důkaz v tomto bodě neběžely. Po změně lockfile staré balíčkové otisky nejsou důkazem nového stromu. R4/R5 zůstávají nepřijaté.

## Instalovaný kandidát a čerstvý audit

Koordinátor po posouzení schválil k ověření přesně dvě parent-scoped overrides (vynucení pouze pod konkrétním rodičem): `@electron/rebuild@4.2.1 → node-gyp 13.2.0` a `@electron-forge/plugin-webpack@8.1.2 → webpack-dev-server 6.4.1`. Jde stále o vlastní nepodporované rozšíření major rozsahů rodičů, **nikoli automaticky přijatou kompatibilitu**. Vyžaduje níže uvedené skutečné brány.

První actual `npm install` (`install-v1`) měl exit 0, ale npm ponechal staré rodiče; následné `npm ls` je správně označilo jako `invalid`. Zachovaný report nevydává tento pokus za opravu. Cílené `npm update node-gyp webpack-dev-server --package-lock-only --ignore-scripts --no-audit --no-fund --fetch-timeout=10000 --fetch-retries=0` opravilo řešení lockfile (`lock-v2`, exit 0). Byl odstraněn pouze generovaný lokální `node_modules/.package-lock.json`; `install-v2` poté skutečně doinstaloval správný strom (exit 0). Globální cache se nemazala a žádné instalační skripty nebyly nově hromadně schválené. Npm stále upozorňuje na nepokryté electron-winstaller/esbuild install scripts; upozornění nebylo potlačeno.

Úplný fyzický snapshot `installed-v3` potvrzuje **662 instalovaných balíčků shodných s lockfile, 50 neinstalovaných optional položek a 0 nesouladů**. Předchozí raw `installed-v2` jen mechanicky porovnal také chybějící optional balíčky jiných platforem; `v3` tyto případy výslovně odlišuje, nikoli doplňuje do Windows instalace. `npm ls node-gyp webpack-dev-server tar --json` má exit 0. Forge 8.1.2, rebuild 4.2.1, node-gyp 13.2.0, tar 8.2.2 a WDS 6.4.1 jsou přítomné fyzicky; SockJS a websocket-driver nejsou ani v lockfile, ani v node_modules. Zachované runtime/tooling piny Electron 43.10.1, Zod 4.6.7, Vite 7.3.8, cross-spawn 7.1.1, proxy-addr 2.0.8 a shell-quote 1.11.0 souhlasí. Stará větev cross-spawn 6 odpadla s původním Forge stromem.

Platný nový `audit-after-v1` s limity 90 s celkem, fetch 10 s a retries 0 doběhl s exit 1 kvůli zbývajícím nálezům: **26 položek, 0 critical / 10 high / 16 moderate / 0 low**. To znamená odstranění obou critical položek z aktuálního auditu, nikoli prominutí zbývajících nálezů ani důkaz bezpečnosti obecného shellu.

Minimální Forge 8 výstupní kontrakt mění pouze `apps/desktop/package.json` (`main: .webpack/main/index.cjs`) a webpack entry `index` s `filename: index.cjs`. Výchozí `[name].js` u dvou workerů zůstává; jejich produkční cesty a unpack pravidlo se nemění. Forge automaticky generuje preload.cjs a příslušnou konstantu. V existujících verifikačních skriptech nebyl nalezen natvrdo předepsaný hlavní index.js/preload.js, který by bylo nutné přepisovat.

Povinné další brány před přijetím kandidáta: typy, lint, hranice závislostí, cílené testy, nucená skutečná kompilace vlastního triviálního native fixture přes rebuild 4.2.1/node-gyp 13.2.0, jeho načtení v Electronu 43.10.1, nový package a make a skutečný vývojový start s WDS 6. Package bez native addonů tuto kompilaci neprokazuje. Statické kontroly čekají na koordinovaný konec souběžné editace inicializačního signálu; sestavení a native fáze na společné freeze a povolení koordinátora.

## Sériové kontroly kandidáta v1

Po koordinovaném zmrazení proběhly přes dočasný awake wrapper na hostním Node 24.19.0 skutečné kontroly, každá s celkovým limitem 120 s. Otisk produkčního stavu před i po je `60674a0ca2be69a28548ef9c9ff151f47d0aabc825287833da63f32a06459d71`.

- Typecheck **selhal**: `backend/infrastructure/test/r2-initialization-cancellation.test.ts:92:27`, TS2353 — testovací mock přidává `open`, které není součástí `WorkspaceStore`. Výsledek patří novému souběžnému inicializačnímu fixu; nic nebylo potlačeno.
- Globální lint prošel.
- Hranice závislostí prošly: 429 modulů / 1 583 vazeb.
- Cílená sada prošla **80/80 ve 17 souborech, bez skipů**, včetně všech shared kontraktů, registru nástrojů, desktop startupu a osmi aktuálních případů inicializačního zrušení. Stderr „R0 smoke startup failed.“ je očekávaný výstup testu chyby startu.

`checks-v1` proto má `passed: false`; úspěšné testy nepřeznačují typovou chybu. Všechny vlastní procesy skončily a awake stav se obnovil i po nenulovém výsledku. Vlastník init testu dostal konkrétní chybu k opravě. Native, DEV, package ani make dosud neběžely a čekají na navazující koordinované povolení.

Navazující `checks-v2`: po odstranění jediného přebytečného pole mocku prošel globální typecheck (31,28 s). Globální lint však selhal na novém ověřovacím helperu jiného vlastníka `scripts/verify-r5-relocated-app.mjs:115/119/120/134` (`performance` / `no-undef`). SourceHash zůstal shodný. Výsledek v2 zůstává failed a konkrétní helper byl předán vlastníkovi k minimální opravě; pravidla lintu se nemění. Cílené init unit v3 vlastníka prošly 8/8 po opravě mocku. Žádné původní selhání se nepřeznačuje.

## Navazující globální lint a skutečný native důkaz

Po minimální opravě importu `performance` v diagnostickém helperu prošel globální lint v3 (9,016 s). Typy z v2, hranice závislostí a cílené testy z v1 zůstávají samostatnými platnými kontrolami; žádná původní selhání se nepřeznačují. Produkční sourceHash před i po zůstává `60674a0ca2be69a28548ef9c9ff151f47d0aabc825287833da63f32a06459d71`.

Skutečný native v1 prošel přes `@electron/rebuild 4.2.1` a jeho fyzický `node-gyp 13.2.0`: force, buildFromSource, useCache false, jobs 1. Předem neexistující vlastní N-API modul `proof.c` vytvořil novou `proof.node` (95 232 B, SHA-256 `504924614f7e5bc76366cb66a7edb23590ea40fa048c51cfc18ed7aa874ea8ef`). Instalovaný Electron 43.10.1 ji načetl s exit 0 a vrátil answer 42 (jeho Node 24.24.0, ABI 148). Skutečné MSBuild/CL/link záznamy potvrzují MSVC v142 14.29.30133 a Windows SDK 10.0.19041.0. Úspěšný stdout překladače rebuild interně nepropouští; doprovodný compiler JSON proto uchovává hashované skutečné projektové a tlog výstupy. Nevznikla nová globální instalace nástrojů. Raw logy zůstávají ignorované; sdílené reporty redigují osobní absolutní cesty.

## DEV v1 — neúspěšná diagnostická fixture, další fáze zastaveny

Skutečný Forge 8.1.2 a WDS 6.4.1 sestavily main, preload a renderer. Diagnostika omezila pouze in-memory `devServer.host` na 127.0.0.1; skutečný listener byl ověřen na 127.0.0.1:3000. Electron skončil na `R3_TEST_PROFILE_INVALID`: helper vytvořil vlastní profil v kořenovém `.r3-artifacts`, ale vývojová aplikace běží s cwd `apps/desktop`, a její guard proto očekává profil pod `apps/desktop/.r3-artifacts`. Jde o chybu umístění diagnostické fixture. Runtime HTTP/WS/IPC a automatické obnovení rendereru nebyly prokázány.

Renderer nebyl během tohoto pokusu vůbec editován; sourceHash zůstal shodný. Vlastní launcher a Electron byly výslovně ukončeny, následná procesní inventura i absence listeneru potvrdily cleanup. Dodatečný cleanup uvnitř helperu správně zaznamenal code 128, protože proces již neexistoval. `dev-v1` zůstává failed. Package a make nebyly spuštěny; čekají na navazující postup koordinátora. R4/R5 nejsou přijaté.

## DEV v2 — runtime průchod prošel, automatická aktualizace blokována CSP

Koordinátor schválil pouze opravu umístění vlastní fixture. Profil v2 vznikl pod kanonickým `apps/desktop/.r3-artifacts`; produkční guard se nezměnil. Stejné limity 180 s pro start, 90 s pro marker a 420 s pro celou bránu zůstaly zachované.

Skutečný start prošel HTTP 200, WebSocket upgrade 101 a IPC požadavkem `settings.get` přes preload (ok, syntetický profil bez klíče). Renderer neobsahoval Node `require` ani `process`; bridge byl zmrazený. Dočasná změna `index.ts` se přeložila za 62 ms, ale její marker se v otevřeném rendereru neprojevil. **DEV v2 selhal `DEV_HMR_MARKER_TIMEOUT`.** Konzole zaznamenala blokování `ws://127.0.0.1:3000/ws` politikami CSP: fallback `default-src 'self' 'unsafe-inline' data:` a samostatné `connect-src 'none'`. CSP je bezpečnostní politika povolených zdrojů a připojení. Žádná výjimka ani oslabení politiky nebyly provedeny; očekávání se nezměnila.

Původní bajty rendereru byly obnoveny pouze po shodě hashe dočasně změněného souboru; původní SHA-256 je `b8268923da3d7c154d749ae73e075e9c1585c8d4260aa68f949450f2234596c3`. Vlastní procesní strom skončil s taskkill exit 0. Profil byl po ukončení přesně omezeným canonical-path úklidem archivován do kořenového ignorovaného `.r3-artifacts` a odstraněn pouze z vlastního podadresáře. Procesní inventura neobsahuje žádný vlastní Node/Electron build; WDS 3000 ani CDP 55141 nemají listener. SourceHash po obnově i úklidu znovu přesně odpovídá `60674a0ca2be69a28548ef9c9ff151f47d0aabc825287833da63f32a06459d71`.

Kandidát proto stále nemá přijatou DEV kompatibilitu. Package a make neběžely a jsou pozastavené; koordinátor mezitím plánuje před jediným novým balíčkem úzké samostatné doplnění hermetického prostředí R0 Git sondy. Native a statické důkazy výše zůstávají vázané na svůj přesný původní sourceHash.

## Kontroly v4 po úzké opravě prostředí R0

Nový zmrazený produkční sourceHash je `9b0aec7908cc5e3b229f3a0fdc0c1982d48334471c4cc6ba0be54369078cbdce`. Sériová globální kontrola typů prošla (32,506 s), lint prošel (6,748 s), hranice závislostí prošly (433 modulů / 1 590 vazeb; 7,779 s). Cílená sada rozšířená o regresi prostředí R0 prošla **84/84 v 18 souborech**, bez skipů (12,179 s). SourceHash před i po zůstal shodný. `checks-v4` je passed; původní neúspěchy se nepřeznačují. Tyto kontroly nejsou úplná zdrojová či desktopová regrese.

Samostatná mini Forge fixture je připravená v kořenových ignorovaných artefaktech pro přímé ověření stejného instalovaného Forge 8 webpack pluginu a WDS 6, včetně main/renderer/preload kompilace. Její vlastní přísná CSP smí povolit pouze konkrétní loopback origin. Produkční CSP Codrynu ani jeho zdrojový kód se kvůli této fixture nemění. Skutečné spuštění čeká na koordinátorem požadované review; žádný výsledek izolované fixture sám o sobě neopraví známý Codryn DEV v2 CSP neúspěch.

## Izolovaná Forge HMR fixture v1 — neúspěšná MultiCompiler runtime brána

Po nezávislém review konkrétních cleanup a důkazních kontrol koordinátor povolil první izolovaný běh stejného fyzického Forge 8.1.2 webpack pluginu, WDS 6.4.1 a webpack 5.109.2. Vlastní mini projekt zůstal celý v kořenovém ignorovaném `.r3-artifacts`; nebyla instalována žádná další závislost. Vlastní main má sandbox, contextIsolation a zakázaný nodeIntegration; preload vystavuje pouze zmrazený ping bridge. Vlastní CSP povoluje script/connect jen konkrétnímu `http://127.0.0.1:37183` a WebSocketu téhož portu; source-map nevyžaduje eval. Produkční CSP Codrynu se nezměnila.

Main, renderer i preload skutečně prošly kompilací, HTTP odpověděl 200 a WebSocket upgrade 101. **Fixture v1 přesto selhala na 15s readiness kontrole počátečního DOM obsahu a preload bridge.** Žádný HMR edit se proto neprovedl. Konzole zaznamenala opakované 404; raw server log je konkrétně váže na dvě střídající se adresy `/main_window.798ba021594f9c91478e.hot-update.json` a `/main_window.0112c43aa1ee57e641c7.hot-update.json`, s opakovaným připojováním/odpojováním dvou klientů. To ukazuje na dosud nevyřešenou kompatibilitu společného MultiCompiler/HMR runtime pro renderer a preload; samotné přesné příčinné vysvětlení vyžaduje další posouzení. HTML správně odkazuje na `/main_window/index.js` a všechny tři počáteční soubory existují na disku. Nejde proto o prokázanou obyčejnou chybu cesty počátečního assetu.

V1 report zůstává failed. Cleanup vykonal taskkill vlastního stromu s exit 0 a skutečné výhradní opětovné obsazení obou přesných loopback portů 37183/37184 prošlo; vlastní procesní inventura je prázdná. SourceHash před i po zůstává `9b0aec7908cc5e3b229f3a0fdc0c1982d48334471c4cc6ba0be54369078cbdce`. Raw report/log i fixture zdroje a jejich hashe jsou zachované. Bez změny očekávání či produkční politiky byly package/make zastaveny a koordinátor dostal konkrétní nové selhání. Kandidát se zatím nepřijímá jako kompatibilní oprava.

## Ověřený kandidát po opravě názvů kompilátorů

Forge přiděloval rendereru a preloadu stejné jméno group_0; klienti WDS 6 pak přijímali hash druhého výstupu. Sdílený CodrynWebpackCompilerIdentityPlugin nastavuje stabilní různá jména a překládá závislosti skupin na skutečná jména. Test používá skutečný Webpack MultiCompiler se čtyřmi kompilátory a dopřednou závislostí; kontroluje i validateDependencies. Produkční CSP, sandbox a Node oprávnění se nemění.

- [Izolovaná HMR v2](r5-critical-dependencies-forge-hmr-2026-12-27-v2.json): PASS, HTTP 200 / WS 101, zmrazený IPC bridge, renderer bez require/process, skutečný edit DOM bez navigace a se stejným nonce, všechny tři výstupy neprázdné. Fixture obnovena, vlastní procesní strom ukončen, oba porty znovu výhradně obsazeny. Použit stejný helper jako v produkční konfiguraci. Toto není důkaz změny produkční CSP ani normálního Codryn DEV HMR.
- [Kontroly v5](r5-critical-dependencies-checks-2026-12-27-v5.json): globální typy, lint a hranice závislostí prošly; [nový cílený test](r5-critical-dependencies-targeted-2026-12-27-v5.json) 1/1 bez skipů. Neopakovaly se úplné dlouhé sady. Předchozích 84/84 v4 patří stavu před touto samostatnou změnou webpack konfigurace.
- [Package](r5-critical-dependencies-package-2026-12-27-v1.json): PASS, 160,632 s. [Make](r5-critical-dependencies-make-2026-12-27-v1.json): PASS, 176,141 s, použil --from-package bez opakovaného balení. Vznikl nový Setup.exe, nupkg, RELEASES a ZIP. Instalátor nebyl spuštěn.
- [Základní packaged sada](r5-critical-dependencies-smoke-2026-12-27-v1.json): PASS, [4/4 bez skipů](r5-critical-dependencies-smoke-tests-2026-12-27-v1.json), z toho tři skutečné runtime případy a jeden validátor zpráv. Zahrnuje R0, R2 a skutečný TypeScript worker.
- [Relokované spuštění](r5-relocated-app-2026-12-27-run-v1.json): PASS; 242 souborů, shoda úplných manifestů před/po, R0 15 530 ms a R3 non-Git 13 560 ms v původních limitech. Očištěné prostředí a čerstvé profily ve stávajícím účtu; nejde o čistý účet/OS, spuštění instalátoru ani R5 cenovou kartičku.

Všechny poslední build/runtime fáze ověřují zdrojový hash 12ce2a59ef21062a9d20c57f402f70c828802dfa756646348a6ecd8c97b7044d, EXE ec88ec4e9bf5633b729d9120145684dccaece7198a960a98cf6f5d87fc0c77e3 a ASAR 63b91112d7cc8a63bd55d9e9442925415b73721244cad4a9fddd51e7096ba8d3. Native důkaz výše byl proveden dříve nad totožným stromem závislostí; není dodatečně přeznačen na nový zdrojový hash.

Zbývajících 10 high / 16 moderate, neúspěšná úplná regrese a všechny bezpečnostní povinnosti varianty A zůstávají otevřené. Žádné placené modelové požadavky ani push/PR neproběhly.
