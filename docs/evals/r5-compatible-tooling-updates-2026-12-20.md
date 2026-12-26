# R5: cílené kompatibilní opravy nástrojů — 20. prosince 2026

Datové vymezení: dokument a názvy reportů zachovávají označení navázané série `2026-12-20`. Aktuální navazující ověření stavu probíhá **26. prosince 2026** (datum ověřené hodinovým nástrojem); označení série ani datum v nadpisu nejsou tvrzením, že dnešní pokračování proběhlo 20. prosince. Historické JSON a jejich časové údaje se nepřepisují. [Souhrn pokračování](r5-security-followup-2026-12-26.md).


Samostatný celek odstraňuje čtyři critical položky původního auditu, bez aktualizace Forge a bez overrides (vynucení jiné tranzitivní verze). Produkční kód ani testovací limity se nemění. Dříve připravené Zod 4.6.7 a Electron 43.10.1 jsou zachované.

| Balíček | Původní verze | Instalovaný cíl | Kompatibilita rodiče |
| --- | --- | --- | --- |
| Vite | 7.3.6 | 7.3.8 | Přímá přesná vývojová závislost |
| cross-spawn | 7.0.6 | 7.1.1 | Existující rozsahy ^7 |
| cross-spawn pod execa 1 | 6.0.6 | 6.0.8 | Existující rozsah ^6 |
| proxy-addr | 2.0.7 | 2.0.8 | Express ~2.0.7 |
| shell-quote | 1.10.0 | 1.11.0 | launch-editor ^1.8.4 |

Aktuální primární advisories byly ověřené přes web: [Vite](https://github.com/advisories/GHSA-p4f5-76q4-ffq7), [cross-spawn](https://github.com/advisories/GHSA-w3gc-668g-rf8f), [proxy-addr](https://github.com/advisories/GHSA-jqcg-44mw-7w3h), [shell-quote](https://github.com/advisories/GHSA-pqg4-j6r4-53mv). Uvádějí uvedené opravené verze. Vite advisory váže útok na výslovné zpřístupnění vývojového serveru do sítě; zde se nález neopírá o tvrzení nedosažitelnosti a opravuje se přímo. To není nový důkaz bezpečnosti distribuované aplikace.

Příprava proběhla pomocí cíleného npm update --package-lock-only --ignore-scripts --no-audit. Registry nabídla novější minor/patch verze cross-spawn a shell-quote; před instalací byly zúžené na schválené cíle podle přesných registry metadat včetně integrity. Poté skutečné npm install --no-audit --no-fund prošlo na Node 24.19.0 / npm 11.17.0. Neproběhlo hromadné npm audit fix ani přidání přímých tranzitivních závislostí. Npm upozornilo na dosud neschválené install scripts electron-winstaller/esbuild; automatické schválení nebylo provedeno.

Kontroly a jejich aktuální stav jsou v nových JSON reportech tohoto celku; plná regrese, sestavení nativních modulů, nový balíček a desktopová brána jsou samostatná navazující validace. Starší evidence se nepřepisuje. Tar a websocket-driver zůstávají otevřené, stejně jako ostatní nepokryté nálezy. Tento dílčí update neznamená přijetí R4/R5.

## Instalační nesrovnalost a zachování prvního pokusu

První instalace skončila exit 0, ale přímé čtení package.json ve skutečném node_modules odhalilo staré Vite 7.3.6 a proxy-addr 2.0.7. Tento stav zachovává `r5-compatible-tooling-installed-2026-12-20-v1.json`. Kontroly `checks-v1` a cílená sada `targeted-v1` (72/72) jsou pouze předběžné nad tímto nesouhlasícím stromem, nikoli konečné potvrzení opravy. Nebyl nalezen selhaný test; stderr „R0 smoke startup failed.“ je očekávaný výstup testu chyby startu.

Obnova odstranila pouze generovaný lokální `node_modules/.package-lock.json`; následné npm install změnilo dvě zbývající balíčkové instalace. `installed-v2` potvrzuje shodu všech sedmi skutečných verzí s lockfile i skutečný Electron EXE: process.versions.electron 43.10.1 (vestavěný Node 24.24.0, ABI modules 148). Globální npm cache se nemazala. Konečné kontroly mají nové v2 reporty; první pokusy zůstávají zachované.

Konečný typecheck nad shodným actual stromem prošel. Následující lint v2 selhal na nově přidaném diagnostickém souboru jiného souběžného úkolu `scripts/spikes/r5-appcontainer-named-pipe-diagnostic.mjs:84:146` (`no-unsafe-finally`). Výsledek je zachovaný v checks-v2; soubor opravuje jeho vlastník, žádné pravidlo lintu ani rozsah kontroly se neoslabují.

## Konečný výsledek

- Typecheck v2 prošel ve všech workspaces; check:deps po něm prošel (427 modulů / 1 568 vazeb).
- Cílené testy v2 prošly 72/72: všechny shared kontrakty, tool-registry a r3-startup. Limity ani očekávání testů se neměnily.
- Globální lint v3 prošel po opravě cizí diagnostiky jejím vlastníkem. Předchozí failed lint zůstává zachovaný.
- První nový audit dosáhl celkového 60s timeoutu bez JSON výstupu (`audit-v1` je prázdný a není platným reportem; chyba ETIMEDOUT je ve `final-checks-v1`). Jediné opakování se stejnými limity 60 s celkem, fetch 10 s a retries 0 doběhlo; nástroj vrátil exit 1 kvůli skutečným nálezům. Opakování bylo přímé, bez power wrapperu.
- Platný fresh `audit-v2` hlásí 68 položek: 2 critical, 44 high, 19 moderate a 3 low. Vite, cross-spawn, proxy-addr, shell-quote, Zod ani Electron v něm již nejsou. Dvě zbývající critical položky jsou tar a websocket-driver. Změny počtů mimo opravený scope mohou odrážet aktuální databázi advisories; ostatní nálezy nejsou tímto celkem prominuté.

Diff root package.json je 1+/1−. Package-lock.json je vůči HEAD 28+/24− včetně dříve připravených runtime oprav; navíc oproti jejich výchozímu 8+/8− lock diffu jde o 20+/16−. Mění se pouze sedm schválených balíčkových verzí (dvě varianty cross-spawn se počítají zvlášť) a odpovídající root/workspace metadata; proxy-addr 2.0.8 má navíc registry funding metadata. Žádná další balíčková verze se nezměnila.

Vlastní npm/check/test/audit procesy jsou ukončené. Plnou regresi, nativní rebuild, package ani desktopové testy tento celek nespouštěl; navazuje samostatný validátor. Nic nebylo stageováno ani commitováno.
