# R5 — první třídění bezpečnostního auditu závislostí

**Otevřené nálezy, nejde o schválenou výjimku.** `npm audit
--fetch-timeout=10000 --fetch-retries=0 --json` nově doběhl s kódem 1:
**76 zasažených položek: 6 critical, 39 high, 28 moderate, 3 low**. To není
76 nezávislých zranitelností ani důkaz jejich dosažitelnosti v aplikaci.
Předchozí neúspěšný síťový audit zůstává historickým neplatným výsledkem.

[Strojové shrnutí](r5-dependency-audit-2026-12-20.json) váže výsledek na SHA-256
lockfile a úplného lokálního reportu. U každé položky zachovává instalovanou
verzi, umístění, npm klasifikaci, odkazy na advisories a návrh opravy.
Úplný report zůstává v `.r3-artifacts/r5-npm-audit-2026-12-20.json`.
Lockfile ani manifesty se při tomto třídění neměnily; `npm audit fix` neběžel.

Lokální `npm explain cross-spawn proxy-addr shell-quote tar websocket-driver
--json` dále potvrdil konkrétní bezprostřední rodiče (úplný lokální výstup
`.r3-artifacts/r5-npm-explain-critical-2026-12-20.json`):

- cross-spawn 7.0.6: ESLint 9.39.5, webpack-cli 6.0.1,
  @malept/cross-spawn-promise 2.0.0 a execa 5.1.1; druhá verze 6.0.6 pochází
  z execa 1.0.0;
- proxy-addr 2.0.7: Express 4.22.2;
- shell-quote 1.10.0: launch-editor 2.14.1;
- tar 6.2.1: cacache 16.1.3, @electron/node-gyp 10.2.0-electron.1
  a @electron/rebuild 3.7.2;
- websocket-driver 0.7.5: faye-websocket 0.11.4 a sockjs 0.3.24.

Tyto vazby určují místo pro kompatibilní aktualizaci; nejsou automatickou
výjimkou ze závažnosti ani důkazem dosažitelnosti vady v distribuovaném GUI.

## Priorita podle skutečného použití

| Oblast | Zjištění | Další ověření / oprava |
| --- | --- | --- |
| Zod 4.4.3 | Produkční závislost `shared`; high, nadměrná validovaná kolekce může vyčerpat paměť. | Aktualizace v současné hlavní řadě alespoň na opravenou verzi 4.6.6; npm navrhuje 4.6.7. Potom kontraktní testy hranic IPC/nástrojů a zdrojové kontroly. |
| Electron 43.4.0 | V npm je `dev`, ale jeho binárka tvoří runtime distribuované aplikace. Nelze ho vyřadit jako pouhý vývojový nástroj. | Audit hlásí více oprav v řadě 43, navrhuje 43.10.1. Nutné prověřit celý soubor advisories, přestavět nativní moduly a zopakovat packaged/desktop i bezpečné ukládání klíče. |
| Vite 7.3.6 | Přímý vývojový nástroj; critical pro síťově přístupný vývojový server. | Oprava v řadě 7 je 7.3.8 podle auditu. Posoudit skutečné bindování serveru, potom testy a vývojový start. Nález sám nedokládá vzdálenou cestu do zabalené aplikace. |
| cross-spawn 7.0.6 a 6.0.6, proxy-addr 2.0.7, shell-quote 1.10.0, tar 6.2.1, websocket-driver 0.7.5 | Zbývajících pět critical položek je v lockfile vedeno jako vývojové. Patří zejména nástrojům a jejich tranzitivním závislostem. | Pro každou větev dohledat rodiče pomocí `npm explain`; aktualizovat kompatibilní rodiče a znovu auditovat. Nevnucovat novou hlavní verzi tranzitivní knihovny bez ověření API. |
| Forge a ostatní nástroje | Část návrhů přechází do nové hlavní řady Forge 8; další high/moderate/low nejsou tímto tříděním prominuté. | Samostatný ověřený celek včetně výroby instalačního souboru; zelené testy staršího toolchainu nejsou důkaz kompatibility aktualizovaného. |

Primární popisy: [Zod](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5),
[jedna z oprav Electron sandboxu](https://github.com/advisories/GHSA-gr2m-v5gq-v685),
[Vite dev server](https://github.com/advisories/GHSA-p4f5-76q4-ffq7).
Desktop již odmítá nová okna přes `setWindowOpenHandler` a omezuje navigaci;
tyto kontroly nejsou náhradou aktualizace runtime ani důkazem nedosažitelnosti
všech hlášení.

Audit proběhl během zmrazené zdrojové regrese oprav R4. Hromadná změna
toolchainu se s ní nemíchá. Před označením R5 za připravené je nutné nálezy
opravit nebo ke každému konkrétně doložit nepoužitelnost a rozhodnutí;
žádné takové prominutí nyní nevzniklo. Nové bezpečnostní verze nejsou novým
produktovým pilířem, ale budou vyžadovat vlastní čerstvou identitu a kontroly.
