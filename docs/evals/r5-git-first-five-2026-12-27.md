# R5: prvních pět desktopových Git průchodů — 27. prosince 2026

[Nový souhrn](r5-git-first-five-2026-12-27-v1.json) a [Vitest report](r5-git-first-five-tests-2026-12-27-v1.json): **5 passed / 0 failed / 15 skipped filtrem**. Celý příkaz skončil exit 0. Spuštěny přesně Git případy 1–5 nad jedinou fixture se společnou historií; dalších pět Git a deset non-Git případů se úmyslně nespustilo. Bail 1 zastavuje při první chybě; nepřidává nový pokus ani nezvyšuje limit. Původní case budget zůstal 60 000 ms, vnější gate 480 s nebyla vyčerpána.

| Pokus | Celkem ms | Oprávnění viditelné ms | Ověřeno ms | Vráceno ms |
| --- | ---: | ---: | ---: | ---: |
| 1 | 46575 | 26064 | 32180 | 46029 |
| 2 | 44828 | 23251 | 31499 | 44267 |
| 3 | 37392 | 18065 | 25191 | 36883 |
| 4 | 41187 | 21755 | 29537 | 40664 |
| 5 | 41358 | 21780 | 27864 | 41048 |

Časy jsou kumulativní od začátku případu; poslední sloupec není izolovaná délka samotného návratu. Každý případ ověřoval skutečné UI oprávnění, test, diff a návrat, přesné původní bajty souboru i Git indexu, HEAD, status, zachování uživatelské poznámky a audit nástrojů/oprávnění v SQLite. Stávající test se neměnil. Zdroj, EXE a ASAR před/po zůstaly shodné s [novým balíčkem](r5-critical-dependencies-package-2026-12-27-v1.json).

Dřívější pátý timeout z 26. prosince zůstává failed. Tento průchod neprokazuje, která změna odstranila jeho příčinu, dlouhodobou spolehlivost, zbývající desktopové případy, úplnou zdrojovou regresi ani bezpečnost libovolného shellu. R5 cenová kartička, 10/10 živého/fake scénáře, výpadek API, čistý testovací účet a obhajobové podklady tím nejsou přijaty. Žádné placené požadavky ani push/PR neproběhly.
