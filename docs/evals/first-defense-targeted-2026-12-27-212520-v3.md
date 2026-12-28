# Cílené ověření společné větve — 2026-12-27

Výsledek: **FAIL / další fáze zastaveny**. Větev codex/first-defense-finalization, commit c50772d2f51bad4d6432415f3a0f31d3e9864125.

| Fáze | Výsledek | Čas / limit (s) | Skutečné počty |
| --- | --- | --- | --- |
| packaged | PASS | 28.71 / 180 | {"passed":4,"failed":0,"filtered":0,"total":4} |
| adverse | FAIL | 25.18 / 300 | {"passed":0,"failed":1,"filtered":0,"total":4} |

Chyba: PHASE_FAILED:adverse:UNEXPECTED_TEST_COUNTS.

Původní 60s limit Git případů a sdílená historie fixture zůstaly zachované. Nejde o celou desktopovou regresi ani přijetí R4/R5. Žádné placené nebo živé modelové požadavky. Neověřeno: úplné GUI/R5 živé a fake demo 10/10, čistý účet Windows 11 a izolace libovolného shellu ve variantě A.

[Přenosný JSON](first-defense-targeted-2026-12-27-212520-v3.json). Raw logy a Vitest reporty: .r3-artifacts/first-defense-targeted-2026-12-27-212520-v3.
Distribuční provenance v tomto pokusu nevznikla.

Závěrečné kontroly: PASS; vlastní Codryn procesy: 0; referenční PDF/ZIP beze změny: true.
