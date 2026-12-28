# Cílené ověření společné větve — 2026-12-27

Výsledek: **FAIL / další fáze zastaveny**. Větev codex/first-defense-finalization, commit 6834fad3edc38cc8ae0d1c347391856d4b050fb6.

| Fáze | Výsledek | Čas / limit (s) | Skutečné počty |
| --- | --- | --- | --- |
| native-cache-preflight | PASS | 1.27 / 30 | výstup příkazu |
| package | PASS | 162.41 / 900 | výstup příkazu |
| packaged | FAIL | 31.83 / 180 | {"passed":3,"failed":1,"filtered":0,"total":4} |

Chyba: PHASE_FAILED:packaged:UNEXPECTED_TEST_COUNTS.

Původní 60s limit Git případů a sdílená historie fixture zůstaly zachované. Nejde o celou desktopovou regresi ani přijetí R4/R5. Žádné placené nebo živé modelové požadavky. Neověřeno: úplné GUI/R5 živé a fake demo 10/10, čistý účet Windows 11 a izolace libovolného shellu ve variantě A.

[Přenosný JSON](first-defense-targeted-2026-12-27-211843-v2.json). Raw logy a Vitest reporty: .r3-artifacts/first-defense-targeted-2026-12-27-211843-v2.
Distribuční provenance v tomto pokusu nevznikla.

Závěrečné kontroly: PASS; vlastní Codryn procesy: 0; referenční PDF/ZIP beze změny: true.
