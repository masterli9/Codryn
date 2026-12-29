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
