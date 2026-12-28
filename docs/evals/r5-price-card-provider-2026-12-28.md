# Cenová kartička v záložním modelu

[Strojová evidence](r5-price-card-provider-2026-12-28.json) obsahuje výsledky
cílených běhů a otisky pěti změněných zdrojových souborů. Jde o souhrn výstupů
lokálních příkazů. Samostatné úplné výpisy terminálu nebyly uloženy.

## Červená a zelená kontrola

- [Discovery test](../../backend/infrastructure/test/r5-price-card-discovery.test.ts)
  nejprve selhal 1/1, protože pevná varianta příkazu Vitest chyběla v katalogu.
- [Test poskytovatele](../../backend/infrastructure/test/r5-price-card-provider.test.ts)
  nejprve selhal 1/1 s `R3_DEMO_UNSUPPORTED` pro zmrazený projekt.
- Cílený běh těchto dvou souborů a
  [původních testů poskytovatele](../../backend/infrastructure/test/r3-provider-factory.test.ts)
  prošel 6/6 ve třech souborech za 8,48 s. Pokrývá pevný příkaz i odmítnutí
  rozšířeného příkazu, rozpoznání projektu, původní součet, pokračování po
  odpovědi a odmítnutí jiné odpovědi, zastaralého čtení a neúspěšné či uťaté
  kontroly. Dva původní testy pokrývají syntetický test připojení a odmítnutí
  nepodporované složky.
- Kontrola typů infrastruktury a lint pěti změněných souborů prošly před
  poslední úpravou omezeného čtení. Po ní prošly 3/3 testy poskytovatele a
  lint dvou dotčených souborů. Velký soubor byl odmítnut. V sandboxu vytvoření
  junction skončilo `EPERM`, proto se její odmítnutí v tomto běhu neověřilo.
  Kontrola junction se provede jen tam, kde ji systém dovolí.

Zelený běh použil Node 24.19.0 a příkaz

```text
node node_modules/vitest/vitest.mjs run backend/infrastructure/test/r5-price-card-discovery.test.ts backend/infrastructure/test/r5-price-card-provider.test.ts backend/infrastructure/test/r3-provider-factory.test.ts --maxWorkers=1
node node_modules/typescript/bin/tsc --noEmit -p backend/infrastructure/tsconfig.json
```

Lint byl spuštěn přes místní ESLint pro pět souborů uvedených v JSON s
`--max-warnings=0`.

## Samostatná kontrola skutečně vytvořených změn

Testovací ovladač prošel skutečnou třídou pro kontrolu čerstvosti historie,
vytvořil nového poskytovatele po otázce a aplikoval čtyři změny vydané
modelem do vlastní dočasné kopie. Výsledky nástrojů a oprávnění v tomto
ovladači byly syntetické. Ovladač tedy neprokazuje průchod přes skutečné
nástroje, dialogy ani návrat změn v Codrynu.

V této kopii následně skutečně prošly offline `npm ci --ignore-scripts`
(87 balíčků, 26 s), `npm run typecheck`, `npm run test` (10/10, 4,47 s)
a `npm run build` (1,63 s). Použity byly Node 24.19.0 a npm 11.17.0.
Dočasná kopie byla odstraněna. Otisky čtyř výchozích souborů jsou v JSON,
otisky výsledných souborů se před úklidem nezaznamenaly.

Skutečný průchod Codrynem a série 10/10 zůstávají **PENDING**. Placené
modelové požadavky neproběhly.
