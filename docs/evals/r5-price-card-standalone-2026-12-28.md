# Samostatná příprava cenové kartičky

Výsledek přípravy je PASS pro samostatnou instalaci a kontroly projektu na
Windows s Node 24.19.0 a npm 11.17.0. [Výsledky jednotlivých kontrol](r5-price-card-standalone-results.json)
obsahují časy a počty testů. Jde o kopii mimo pracovní strom.

- Bez lockfile skončilo `npm ci --offline --ignore-scripts` chybou EUSAGE
  a návratovým kódem 1. První generování jen z cache skončilo ETARGET pro
  `@types/react-dom@19.3.0`.
- Jednorázový dotaz na verzi ve veřejném registru vrátil 19.3.0. Automatická
  kontrola následné síťové generování odmítla. Lockfile proto vznikl místně
  z kořenového lockfile odstraněním pracovních balíčků a odkazů, nahrazením
  kořenového manifestu a ořezáním přes `npm install --package-lock-only --offline`.
- Výsledný lockfile má 138 položek včetně kořene a žádné odkazy na pracovní
  strom. `npm ci --offline --ignore-scripts --no-audit --no-fund --workspaces=false`
  prošlo, na této platformě nainstalovalo 87 balíčků.
- Vyřešení šesti požadovaných modulů vedlo do místního `node_modules`.
  Proměnné `NODE_PATH` a `NODE_OPTIONS` byly odstraněny.
- Výchozí typy a sestavení prošly, testy 2/2. Po nahrazení čtyř souborů
  vzorovými změnami prošly typy, sestavení a testy 8/8. Nezávislá kontrola
  cen a přepínače prošla 8/8. Otisky deseti výchozích souborů a původního
  kořenového lockfile byly ověřeny.

Tento průchod používá vzorové změny pouze v dočasné kopii. Běh Codrynu,
otázka, oprávnění, jeho návrat změn a série 10/10 zůstávají PENDING.
Instalace závisí na předem naplněné místní cache npm. Placené modelové požadavky
neproběhly.
