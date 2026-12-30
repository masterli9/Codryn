# R5 — diagnostika odmítnutého návratu

30. prosince 2026. Zdrojová oprava `c579afe` na společné finalizační větvi.
**Opravené jsou dvě prokázané chyby diagnostiky. Historická příčina odmítnutí
PriceCard.tsx ani úspěšnost nové celé série nejsou prokázané. R4/R5 nejsou přijaté.**

## Provedené opravy

- `RevertChanges` již nezahazuje kód odmítnutí z `PublishMutation`.
  `createR2Infrastructure` jej ukládá do SQLite `tool_calls.error_code`,
  bezpečného výsledku i události. Používá uzavřený seznam známých kódů;
  neznámý text se mění na `R2_MUTATION_FAILED`. Výjimky, cesty a tajemství
  se do nové diagnostiky nepřenášejí.
- Windows `GuardWorker` již neodmítá čekání hned při `exit`. Nejdřív dočte
  stdout a obecný `R2_GUARD_WORKER_EXITED` použije až při `close`, pokud
  nepřišla konkrétní odpověď. Řízený test prokázal původní záměnu
  `R2_GUARD_BROKEN` za obecnou chybu ukončení procesu.

Ochrany souborů, limity, pravidla návratu a bezpečnostní varianta A se nemění.
Nejde o automatický retry odmítnutého zápisu. Tři již dokončené návraty
zůstávají zachované a blokovaný soubor se nepřepisuje.

## Skutečné ověření

| Oblast | Výsledek |
| --- | --- |
| Regrese čtvrtého odmítnutého návratu | Platný red 3 failed / 5 passed → green 8/8; finální tři nové případy 3/3, pět ostatních filtrováno |
| Pořadí exit → stdout → close | Red 1 failed / 1 passed → green 2/2 |
| Skutečný SQLite audit a události | 3/3, 18 ostatních integračních případů filtrováno |
| Skutečný Windows guard | 2/2: běžný zápis a odmítnutí podvrženého hardlinku; 11 ostatních případů filtrováno |
| Typy | Dotčené projekty core a infrastructure PASS |
| Lint | Šest dotčených souborů PASS po opravě non-null assertions v testu |
| Hranice závislostí | PASS, backend/shared: 357 modulů / 1440 vazeb |

První návrh core fixture omylem sdílel pole očekávání s žurnálem; platný red
report je až `r5-revert-audit-red-v2.json`. Původní neúspěšné reporty zůstávají.
Otisky reportů a přesné rozsahy jsou v [JSON](r5-revert-diagnostics-2026-12-30.json).

## Omezení a další krok

Plánovaný nový package a jediný desktopový průchod se nedokončily.
První sestavení skončilo při nedostatku paměti hostitelského PowerShellu.
Po uvolnění builderu systém hlásil 3387 MB volné fyzické a 3718 MB volné
virtuální paměti. Jeden opakovaný build přes systémový cmd skončil přímo
na V8 `Zone Allocation failed - process out of memory`, npm exit 134.
Mezilehlé chybné předání uvozované cesty Node do cmd sestavení vůbec nespustilo.
Žádný nový desktopový případ nezačal; žádná nová 10/10 ani make neproběhly.
Cizí procesy ani souběžná R4 session se neukončovaly.

Dosavadní package `f00015fb…` a instalačka `35c79ed3…` novou diagnostickou
opravu neobsahují. Stále platí [FAILED 9/10](r5-current-ten-failed-2026-12-30.md).
Původní audit nelze zpětně doplnit. Z kódu je také patrný společný 10s IPC
limit zahrnující přípravu návratu; jeho vypršení při posledním zápisu je
dosud pouze hypotéza, nikoli určená historická příčina. Limity se nezvyšovaly.

Další krok: po vyřešení paměťové překážky dokončit jeden diagnostický package
a jeden cílený PriceCard průchod. Při odmítnutí číst konkrétní kód a stav
částečného návratu, nikoli opakovat celou sérii do zeleného výsledku.
Žádné placené požadavky, změny závislostí, zásah do R4 worktree, chráněných
příkladů nebo uživatelského PDF/ZIP.
