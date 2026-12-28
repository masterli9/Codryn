# Navazující opravy společného zdroje

Autorita zůstává PRD v1.1 a bezpečnostní varianta A. R4 ani R5 nejsou přijaté.
[Strojový souhrn](r5-finalization-followup-2026-12-28.json) váže výsledky na zdroj,
balíček a jednotlivé skutečné běhy. Starší neúspěchy se nepřeznačují.

## Co se změnilo

- Bezpečná diagnostika zachytila `R2_GIT_CANCELLED` při přípravě modelového
  tahu. Nezapisuje zprávu výjimky, cestu ani zásobník; pouze povolený druh,
  fázi a číselnou pozici zabaleného zdroje. [Původní opakování](gui-git-diagnostic-20261228T094724218Z-b5e1dd11.md).
- Oprava sdíleného čtení odděluje rušení jednotlivých odběratelů. Poslední
  odběratel zruší operaci a počká na úklid; během něj nelze připojit dalšího.
  Pětisekundový limit se nezvyšuje. Jeho vypršení diagnostika odlišuje jako
  `TimeoutError`. Cílené testy 8/8; stejný soubor prošel i úplnou regresí.
  Test prokazuje mechanismus přenosu rušení, nikoli vlastníka signálu v původním GUI.
- [Samostatná cenová kartička](r5-price-card-standalone-2026-12-28.md) má vlastní
  lockfile a ověřenou instalaci offline mimo pracovní strom. Vyžaduje naplněnou cache.
- [Záložní model cenové kartičky](r5-price-card-provider-2026-12-28.md) je zapojený
  do demonstračního režimu. Pokračuje po otázce, znovu čte aktuální soubory,
  mění jen čtyři povolené cesty a používá existující katalog kontrol.
  Test skutečně vydaných patchů prošel kontrolou typů, sestavením a 10 testy.
  Modelový test používá syntetické výsledky nástrojů; nejde o desktopový důkaz R5.
- Čtyři selhávající databázová očekávání nyní zahrnují existující migraci 18
  `r3_local_chat_drafts` z UI větve. Produkční migrace ani data se nemění.

## Co ověření skutečně ukázalo

Typy, lint a hranice vrstev prošly: 449 modulů / 1 659 vazeb.
Jedna úplná zdrojová regrese skončila **994 passed / 8 failed / 4 skipped**,
navíc se nepodařilo spustit tři testovací procesy. Zdrojový hash se během ní nezměnil.
Selhání zahrnují čtyři zastaralá databázová očekávání, test šifrovaného úložiště
s neparsovatelným výstupem a tři časové limity (architektura, Webpack, hledání souborů).
Procesy se nespustily pro `git-panel`, `workspace` a `run-detail`.

Po opravě očekávání prošla sériová sada sedmi dotčených souborů **98/0/1**,
s původními testovými limity. Tento výsledek nenahrazuje neúspěšnou úplnou regresi.
Dodatečné kontroly typů a lintu prošly; skutečný test šifrovaného úložiště
prošel 2/2 v samostatném běhu. Výsledky jsou samostatně v JSON.
Dosavadní audit závislostí z 27. prosince se neopakoval; kontrola hranic vrstev
není nový bezpečnostní audit balíčků. Kořenový lockfile se nezměnil.

Nový package ze společného commitu `9d1c766` prošel, stejně jako shoda zdroje,
ASAR a EXE před i po GUI. První ze tří vybraných Git případů ale selhal:
oprávnění bylo vidět po 41,803 s, ověření po 53,668 s a na načtení změn
nezbyl čas z celkového 60s limitu. Další dva vybrané případy neběžely, 17 bylo
filtrováno. Screenshot ukazuje „Načítání změn…“. DB potvrzuje dokončený agentní
běh a čtyři úspěšné nástroje; `change.revert` se vůbec nevyžádal. Nový záznam
`unknown_failure` nevznikl. **Nejde o úspěšný návrat ani o důkaz odstranění
původní občasné chyby.** Další opakování celé sady se neprovedlo.

Po ověření neběží žádný proces testovaného Codrynu. Nová instalačka nevznikla
a žádná se nespouštěla. Starší distribuční kandidát
neobsahuje tyto navazující opravy. Žádné nové placené modelové požadavky.
Samostatné přípravné výsledky nenahrazují R5 fake 10/10, živou sérii,
čistý testovací účet Windows 11, bezpečnost A ani generální zkoušku autora.

Další krok: změřit čekání na čerstvý diff po dokončeném běhu, odstranit zdržení
bez oslabení aktuálnosti a poté ověřit návrat i cenovou kartičku ve skutečném desktopu.
