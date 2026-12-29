# Cenová kartička na desktopu — následné pokusy

Záznam zachovává výsledky jednotlivých pokusů. Série 10/10 zůstává otevřená.
Surové výstupy jsou v lokálním `.r3-artifacts`. Profil a databáze zůstávají
lokální.

| Pokus | Výsledek | Doložený průběh |
| --- | --- | --- |
| V2 | FAIL | Běh skončil před otázkou po TS dotazu, krok 3, `R1_MODEL_ADAPTER_FAILED`; test vypršel při čekání na otázku (240 s). Profil `kiOfjs`, log a JSON `r5-price-card-pilot-v2`. |
| V3 | FAIL | Příprava skončila kvůli chybějícímu balíčku v offline cache. Desktopový případ se nespustil. Log a JSON `r5-price-pilot-v3`. |
| V4 | FAIL | Instrumentovaný běh dokončil otázku, změny i dvě aktuální kontroly. Návrat byl v DB dokončený, ale následná obnova přehledu vrátila UI chybu `R3_INTERNAL`; test vypršel při čekání na návrat (240 s). Profil `gcwIcW`, log a JSON `r5-price-card-pilot-v4`. |
| V5 | FAIL | Běžný opakovaný běh zastavil první případ před otázkou po TypeScript dotazu. Profil `xbXPGM`. Další případy neproběhly. |
| V6 | PASS 1/1 | Instrumentovaný průchod v profilu `4Od56D` ověřil otázku, dvě oprávnění, aktuální kontroly a návrat k výchozím obsahům. Případ 136,526 s. Log a JSON `r5-price-pilot-v6`. |
| V7 | FAIL 1/1 | Běžný běh bez debuggeru skončil ve fázi otázky za 54,305 s. V profilu `f7Sfhw` zůstal přerušený text „Vyhledání definice TypeScriptu překročilo časový limit.“ Log a JSON `r5-price-card-pilot-v7`. |

V2–V4 používaly balíček s produkčním hashem `b9e54e5c…`. V5–V6 používaly
`4df7e477…`, V7 `c5a80c55…`. Úprava `cc0e52e` vrací již potvrzený
výsledek návratu bez dalšího chybujícího čtení; další načtení přehledu je
samostatné. Skutečný cílený test prokazuje návrat i opakované volání a
zneplatnění starého ověření. `b27471d` doplňuje pevnou sadu bezpečných
diagnostických zpráv.
V7 doložil timeout vyhledání v běžném běhu. Úspěch s debuggerem neprokazuje
spolehlivost běhu bez něj.

Poslední úplná regrese 1046/0/4 a instalační balíček z `59b5678` patří
staršímu produkčnímu hashi `0d20814d…`. Nepokrývají pozdější změny.
V7 má EXE `bb01b21a…` a ASAR `53150fd6…`. Živá placená série
neproběhla.

## Navázání 29. prosince

Oprava `4b15e5f` umožňuje při přesném prázdném výsledku `worker_timeout`
jedno skutečné textové hledání. Omezení přiznává v otázce, povinná kontrola
typů a testů i čerstvé čtení před čtyřmi zápisy zůstávají. Normální větev má
15 kroků, náhradní 16. Testy přešly z 17 passed / 2 failed na **19/19**, včetně
skutečného `ProjectFilesystem.searchText` a obnovení poskytovatele po otázce.
Typy infrastruktury i desktopového testu a lint tří souborů prošly.

Nový package má produkční hash
`28bf2d493e374430b515535138a24b500e4c868dd45615854b642e74b6ae2e86`,
ASAR `605c14e726ba8a109b5d62f559026c66c19674e2321822cfa8cc89b7c46b8a3b`
a EXE `c52f5c54cae25c6e3e43e9358de915b67ab492b03e1f56c014f39468610c3aa7`.

- Běžná série bez debuggeru (`r5-final-pipeline-v2`, profil `yNVIYi`):
  **1 passed / 1 failed / 8 NOT RUN**. První průchod 103,954 s včetně
  kontroly všech původních otisků a Git indexu. Druhý případ 94,108 s,
  `R5_PILOT_RETURN_DETAIL_UNAVAILABLE`: po úspěšných kontrolách a potvrzeném
  návratu se nepodařil načíst přehled. Přesná příčina čtení není doložená.
  Databáze potvrzuje dvě dokončené úlohy, dvě vrácené sady a všech 16
  mutačních záměrů `applied`; kontrola původních bajtů druhého případu už
  neproběhla. Oba průchody měly 13 nástrojových volání bez textového fallbacku.
- Úplná sériová regrese (`final-price-v4-source-tests.json`) **1062/1/4**,
  1349,84 s. Jediná chyba: vytváření čtyř skutečných Webpack kompilátorů
  překročilo 15s limit rychlé sady (24,588 s). Celé typy/lint/hranice vrstev
  prošly. Produkční hash se nezměnil. Tento failed běh zůstává zachovaný.
- Nový make se kvůli neúspěšné bráně nespustil. R4/R5 nejsou přijaté.
