# Jediný zdroj pro dokončení první obhajoby

Závazná finalizační větev: **codex/first-defense-finalization**.
Závazný pracovní adresář: **C:/Users/andre/Desktop/folders/kodovani/Codryn**.
Main 611bc20 je historický integrační základ R4, nikoli aktuální verze pro finální sestavení.

## Nové oddělené dokončování R4

Od 29. prosince existuje `codex/r4-final-security` v
`C:/Users/andre/.codex/worktrees/r4-final-security/Codryn`, založená z `9f0264d`.
Lokální `ac91e5c` obsahuje pouze audit zdrojového kódu, bez procesních důkazů.
Tento worktree slouží bezpečnostnímu dokončení R4; není distribuční základ
a neslučuje se automaticky. Hlavní složka zůstává na společné finalizační
větvi. [Stav a pravidla předání](defense/next-session-handoff.md).

## Co je sjednoceno

| Původní větev / bod | Role po konsolidaci |
| --- | --- |
| codex/r5-security-diagnostics — be64b51 | Převzaté bezpečnostní opravy, aktualizace nástrojů a evidence R5. |
| codex/desktop-ui-refinement — 96cc68e | Převzaté celé nové UI včetně draftů a stavů agenta. |
| codex/december-consultation — ccc1e63 | Převzaté konzultační podklady a kontrola nového UI. |
| codex/first-defense-documentation-outline — e25592f | Převzatá osnova dokumentace; už obsahuje UI i konzultační větev. |
| main, codex/r4-*, feat/r2-change-lifecycle, feat/r3-electron-workspace | Historie již obsažená ve společném základu, nikoli oddělené nové dodávky. |
| feat/consultation-demo — f6ffb59 | Zachovaný starší samostatný CLI experiment; není automaticky přimíchán do aktuálního desktopu. |

Staré větve ani worktree se nemažou. Jejich zachování slouží dohledání historie, nikoli pokračování souběžné finalizace. Historický stash před pull z 8. října se neaplikuje ani nemaže. Referenční PDF v docs/example/ a původní output ZIP zůstávají na místě mimo commity; nejsou součástí produktových zdrojů. Dokumentace příklady/ zůstává nedotčená.

## Pravidla další práce

1. Před novým úkolem ověř větev, diff a tento dokument. Pro dokončení obhajoby vycházej ze společné finalizační větve. Samostatnou novou změnu vrať do této linie před finálním sestavením.
2. Hlavní adresář projektu musí ukazovat na tuto větev. Ostatní worktree jsou historické nebo oddělené rozpracované úlohy; nejsou zdrojem finální instalačky.
3. Finální distribuci vytvářej pouze přes **npm run make**. Kontrola musí ověřit správnou větev, předky UI/R5/dokumentace, čisté sledované soubory a aktuální build. Nejdřív proveď **npm run package** pro aktuální společné zdroje. Přímý Forge příkaz není podporovaný finalizační postup.
4. Původní technická instalačka ze security větve neobsahuje nové UI. Její zdrojový hash 12ce2a59... je pouze historický důkaz bezpečnostní větve; všechny nové integrační kontroly a balíček potřebují vlastní identitu. Staré úspěchy se na sjednocený strom nepřenášejí.
5. Push, PR, dokončení/přijetí R4/R5 a placené modelové požadavky vyžadují své dosavadní podmínky. Sjednocení větví neznamená přijetí produktu.

Konsolidace je dokončena merge commitem 9477116. Hlavní složka už používá společnou větev; pomocné worktree zůstávají historické. [Skutečné výsledky, instalace prostředí a omezení](evals/first-defense-consolidation-2026-12-27.md). Nový společný kandidát EXE/ZIP byl vytvořen 28. prosince; packaged 4/4 a adverse 4/4 prošly, Git série selhala. [Aktuální výsledek, známá regrese a provenance](evals/first-defense-build-desktop-2026-12-28.md). Není to přijetí R4/R5.
