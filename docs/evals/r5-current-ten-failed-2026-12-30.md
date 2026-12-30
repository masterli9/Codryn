# R5 — aktuální série 9/10, částečný návrat a nevytvořená instalačka

30. prosince 2026. **FAILED: 9 passed / 1 failed / 0 skipped. Make se nespustil.
R4/R5 nejsou přijaté.**

## Provedené ověření

Jedna běžná série nad hotovým balíčkem
`f00015fb98277e7ef5a20f241c9ea497e26b28ae501e5ff094e2089a500f0411`,
společná větev `codex/first-defense-finalization`, výchozí HEAD `4377277`.
Obsahuje aktuální UI a opravu `c9b92bf`. Identita EXE/ASAR a zdrojů před/po
souhlasí. Bez diagnostické sondy, ručního resetu, náhradních pokusů nebo skipů.
Celkem 932,08 s. Typy, lint, ostatní úspěšné sady ani package se neopakovaly.

| Pokus | Výsledek | Doba případu (s, měření testu) |
| --- | --- | --- |
| 1 | PASS | 70,127 |
| 2 | PASS | 57,309 |
| 3 | PASS | 76,428 |
| 4 | PASS | 93,728 |
| 5 | PASS | 87,827 |
| 6 | PASS | 90,670 |
| 7 | PASS | 117,961 |
| 8 | PASS | 104,809 |
| 9 | PASS | 86,141 |
| 10 | FAILED při návratu | 123,661 |

Prvních devět ověřilo obě skutečné kontroly, čtyři změny a úplný návrat
původních bajtů, Git indexu, HEAD, statusu a vlastní poznámky. Desátý dokončil
agenta i kontroly, ale celý návrat **neprovedl**. Chyba testu
`R5_PILOT_RETURN_DETAIL_UNAVAILABLE` sama nevystihuje skutečný problém.

## Co prokázala následná diagnostika

[Strojový report](r5-current-ten-failed-2026-12-30.json) a
[skutečný snímek](assets/r5-current-ten-2026-12-30/attempt-10-return-conflict.png)
ukazují konflikt návratu, nikoli pouze timeout načítání přehledu:

- sada `40321bb6-1493-4a23-b8c5-52cb72713923` je v DB `conflicted`;
- tři návraty (`PriceCard.test.tsx`, `price.test.ts`, `price.ts`) jsou uložené
  se stavem `applied` a původními očekávanými hashi;
- `src/PriceCard.tsx` zůstalo blokované; čtvrtý audit návratu má stav `failed`
  a pouze výsledek `{status: rejected}`, bez konkrétního `error_code`;
- desktopová akce skončila `conflicted`, se třemi vrácenými ID a jedním
  blokovaným. Preflight čtyř souborů tedy prošel, odmítnutí přišlo až při
  publikaci posledního návratu. Není prokázaná skutečná cizí změna obsahu.

`RevertChanges` předává auditu jen stav výsledku a konkrétní kód odmítnutí
z `PublishMutation` se ztrácí. To je prokázaná diagnostická mezera, nikoli
určená příčina samotného odmítnutí. Hláška UI o novějším obsahu není důkaz,
že obsah skutečně změnil jiný aktér. Bezpečnostní ochrany se neobcházely.

Test skončil před bajtovými/Git kontrolami desátého případu. Jeho vlastní
dočasný projekt následně uklidil existující `afterAll`; nelze dodatečně
deklarovat kompletní obnovení souborů ani Git indexu. DB, snímek a jednotlivé
reporty zůstaly v profilu `r5-price-pilot-BpHRBN`. Úspěšných devět nepřepisuje
neúspěšnou sérii na 10/10.

## Distribuce, posun a další krok

Podmínka autora „když projde, udělej instalačku“ nebyla splněná.
`npm run make`, kontrola archivů ani spuštění instalátoru neproběhly.
Dosavadní EXE/ZIP z `9f0264d` / produktu `35c79ed3…` zůstaly bajtově stejné
a opravu `c9b92bf` neobsahují. Jejich hashe jsou v sousedním JSON.

Posun: máme devět úplných běžných průchodů současného balíčku a konkrétní
novou blokaci čtvrtého návratu. Opakovatelnost R5 ani nový distribuční
kandidát tím nejsou uzavřené. Další úzký krok je zachovat bezpečný konkrétní
kód odmítnutí návratu a řízeně ověřit poslední zápis, včetně zachování cizího
obsahu a částečného výsledku. Nezvyšovat limity ani neopakovat celou sérii
bez nové příčiny nebo opravy.

Bezpečnost/přijetí R4, aktuální živá série, čistý testovací účet Windows 11,
video, projektor a tři zkoušky autora zůstávají otevřené. Žádné placené modelové
požadavky, zásah do R4 worktree, chráněných příkladů nebo uživatelského PDF/ZIP.
