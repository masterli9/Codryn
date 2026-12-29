# Aktuální distribuční kandidát — 29. prosince 2026

Ze společné větve `codex/first-defense-finalization`, commit `59752aa`,
vznikl nový instalační EXE a ZIP. Obsahují společné UI i poslední runtime
a fake opravy. Produktový SHA-256 je
`28bf2d493e374430b515535138a24b500e4c868dd45615854b642e74b6ae2e86`.
[Strojový záznam](r5-final-candidate-2026-12-29.json).

- Celé typy, lint a hranice závislostí prošly. Úplná sériová regrese
  **1063 passed / 0 failed / 4 skipped**, 159 souborů passed / 3 skipped,
  1310,40 s. Skipy: tři výslovně zapínané packaged kontroly a souborový
  symlink závislý na oprávnění Windows. Zdroj zůstal shodný.
- Základní kontrola skutečného balíčku nově prošla **4/4** bez skipů
  (R0, R2, R4 TypeScript a validace R3 reportů). Není to celá desktopová brána.
- `npm run make` prošel včetně kontroly společného původu a shody EXE/ASAR
  před i po distribuci. Znovu použil shodný produktový balíček `4b15e5f`;
  následný `59752aa` měnil pouze zařazení testu a dokumentaci. Nový setup
  má 155282944 B a SHA-256
  `12f1a0ec2afbb596994d7b62a26013dc91365969782ab3e82cef4f858da2186f`.
  ZIP má 160264451 B a SHA-256
  `9d2531c706bea215179c86547e59f845fc02aa9e6bdaa9f14a71bfef1961b8ff`.
  Instalační EXE nebyl spuštěn. Vedle distribuce je
  `VERIFICATION-STATUS.md` se známou chybou; kandidát není přijetí R4/R5.
- Běžná fake série na stejném produktu **selhala: 1 passed / 1 failed /
  8 NOT RUN**. První průchod 103,954 s ověřil i původní bajty a Git index.
  Druhý případ po úspěšných kontrolách a potvrzeném návratu selhal při
  načtení přehledu. DB potvrzuje obě dokončené úlohy, obě vrácené sady
  a všech 16 záměrů `applied`; bajty druhého návratu už test nezkontroloval.
  Přesná příčina čtení není zjištěná. Série po úspěšném full/make nebyla
  opakována: produktový hash je shodný a její neúspěch zůstává platný.
  [Jednotlivé pokusy a opravy](r5-price-card-desktop-followup-2026-12-28.md).
- Předchozí úplná regrese **1062/1/4** zůstává failed. Jediný problém byl
  15s timeout testu vytvářejícího čtyři skutečné Webpack kompilátory.
  `59752aa` ho přesunul do existující sériové integrační sady s 60s
  limitem; cílený test 1/1 i následná úplná regrese prošly. Produkční
  limity se nezměnily.
- Doplňkový `npm audit --json` automatická kontrola nejprve odmítla kvůli
  přenosu metadat závislostí do registru. Po výslovném souhlasu autora se
  spustil s 60s limitem, ale nevznikl platný JSON report. Nové bezpečnostní
  počty nelze tvrdit; předchozí audit zůstává historickým důkazem.
  Neproběhly placené modelové požadavky ani spuštění instalátoru.

Zbývá opravit a doložit načítání přehledu po návratu, dokončit fake 10/10,
celou aktuální desktopovou bránu a závislosti R4 včetně bezpečnosti varianty A.
Živý model a výpadek API, čistý testovací účet Windows 11, povinná matice
důkazů, osobní přijetí, video a generální zkouška zůstávají otevřené.
Reinstalace Windows se neprovádí. Další krok je měřit konkrétní čtecí chybu
bez opakování již hotové kompilace nebo změny bezpečnostního kontraktu.
