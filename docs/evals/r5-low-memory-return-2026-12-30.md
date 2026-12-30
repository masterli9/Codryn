# R5 — úspornější sestavení a jeden návrat PriceCard

30. prosince 2026. **Package PASS, cílený desktopový průchod 1/1 PASS.**
Společná větev, zdroj `3322849` včetně opravy diagnostiky `c579afe`.
Produktový hash `333853ce8e051d861c1fd89e70d82b5eea4745fd92235c906908a76aec187f9e`.

## Paměťový režim sestavení

Použil se běžný `npm run package` s dočasným nastavením jen jeho procesů:

- `NODE_OPTIONS=--max-old-space-size=1536 --require=<absolutní cesta k preloadu>`;
- `UV_THREADPOOL_SIZE=2`;
- následující CommonJS preload omezil počet pracovníků minifikátoru:

```js
const os = require('node:os');
const cpus = os.cpus;
os.availableParallelism = () => 1;
os.cpus = () => cpus.call(os).slice(0, 1);
```

Aktuální `minimizer-webpack-plugin` používá `os.availableParallelism()`.
S jedním hlášeným CPU nezakládá paralelní minifikační pracovníky. Optimalizace
kódu, zdroje, produkční konfigurace a závislosti se neměnily. Jde o limit
haldy jednotlivého Node procesu, nikoli naměřenou maximální spotřebu celé sestavy.
Sestavení se tentokrát dokončilo; starší OOM výsledky zůstávají neúspěšné.

Dočasné soubory: `.r3-artifacts/r5-build-one-cpu.cjs`,
`r5-low-memory.mjs`, `r5-low-memory.cmd`; výstup `r5-low-memory.log`.
Desktopový test měl obě sestavovací proměnné výslovně odstraněné.

## Jediné desktopové ověření

Běžný fake scénář cenové kartičky bez sondy, screenshotového režimu nebo
opakování. **1 passed / 0 failed / 0 skipped**, případ 90,094 s, celý testový
proces 133,92 s. Profil `r5-price-pilot-gyV3hG`.

Test skutečně ověřil dvě samostatná oprávnění, kontrolu typů a testy nad
stejnou revizí, čtyři změny, návrat přes Codryn a původní bajty všech souborů,
Git index, HEAD, status a uživatelskou poznámku. `PriceCard.tsx` se vrátil také.
Identita zdrojů, EXE a ASAR před/po případu souhlasí. [Strojové důkazy](r5-low-memory-return-2026-12-30.json).

Historické odmítnutí se při tomto jediném průchodu nereprodukovalo. Nová
diagnostika je v balíčku, ale původní příčina [FAILED 9/10](r5-current-ten-failed-2026-12-30.md)
zůstává neprokázaná. Jeden nový úspěch nenahrazuje sérii 10/10.

Typy, lint ani ostatní hotové kontroly se neopakovaly. Nový make, instalačka,
živé API ani placené modelové požadavky neproběhly. Starý instalátor `35c79ed3…`
novou diagnostiku neobsahuje. R4/R5 nejsou přijaté: bezpečnost R4, opakovatelnost
aktuálního kandidáta, živý scénář, čistý testovací účet a obhajobové zkoušky
zůstávají otevřené. R4 worktree a uživatelské soubory se neměnily.
