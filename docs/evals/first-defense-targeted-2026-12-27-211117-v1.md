# Cílené ověření společné větve — 2026-12-27

Výsledek: **FAIL / další fáze zastaveny**. Větev codex/first-defense-finalization, commit 6834fad3edc38cc8ae0d1c347391856d4b050fb6.

| Fáze | Výsledek | Čas / limit (s) | Skutečné počty |
| --- | --- | --- | --- |
| typecheck | PASS | 43.08 / 120 | výstup příkazu |
| lint | PASS | 14.35 / 120 | výstup příkazu |
| check:deps | PASS | 27.18 / 120 | výstup příkazu |
| package | FAIL | 129.21 / 900 | výstup příkazu |

Chyba: PHASE_FAILED:package:R3_GATE_EXIT_.

Původní 60s limit Git případů a sdílená historie fixture zůstaly zachované. Nejde o celou desktopovou regresi ani přijetí R4/R5. Žádné placené nebo živé modelové požadavky. Neověřeno: úplné GUI/R5 živé a fake demo 10/10, čistý účet Windows 11 a izolace libovolného shellu ve variantě A.

[Přenosný JSON](first-defense-targeted-2026-12-27-211117-v1.json). Raw logy a Vitest reporty: .r3-artifacts/first-defense-targeted-2026-12-27-211117-v1.
Distribuční provenance v tomto pokusu nevznikla.

Závěrečné kontroly: FAIL; vlastní Codryn procesy: nezjištěno; referenční PDF/ZIP beze změny: true.
