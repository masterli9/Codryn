# Společný build a cílený desktop — 28. prosince 2026

**Výsledek: vytvořen ověřovací kandidát s novým UI; Git regrese selhala. R4/R5 nejsou přijaté.** [Úplný souhrn](first-defense-build-desktop-2026-12-28.json).

Zdroj: codex/first-defense-finalization, commit 97412f2a2ba66bce21d6c0ce0d0ca98875402bec. Guard ověřil předky UI 96cc68e, R5 be64b51 a dokumentace e25592f. Produktový byte hash 86af6b53366a804e98df0ae073ad6b3984f609b2749af0fd58560617e2349896, ASAR f629d10e55b271b8507aebb59e58cd73ed42f4864b00b55adb93249db4e69118, EXE 2104aee33abfde9c1573299cae4e2261ba18b836eb29dece12eee84b4f46c617 zůstaly shodné po všech testech i make.

| Kontrola | Skutečný výsledek |
| --- | --- |
| Typy / lint / vrstvy | PASS, 446 modulů / 1636 vazeb; v1 před sestavením. Produktové zdroje se potom neměnily. |
| Package | V2 PASS 162,41 s; skutečná cache Electron 43.10.1 ověřena před opraveným pokusem. |
| Základní packaged | V3 4/4 PASS, bez skipů. |
| Desktop adverse | V5 4/4 PASS, bez skipů: audit, klávesnice, dva pády hosta, citlivá data a restart. |
| Git 1–5 | 2 passed / 1 failed, 15 případů filtrováno a další 2 vybrané případy kvůli bail neběžely. |
| Make | PASS, --from-package bez dalšího překladu; EXE/ZIP i jejich hashe ověřeny. Pouze kandidát. |

## Neúspěchy se zachovávají

[V1](first-defense-targeted-2026-12-27-211117-v1.json) selhal na fetch v sandboxové cache; [diagnostika](first-defense-targeted-2026-12-27-211117-v1-diagnostic.json) potvrzuje virtualizované LOCALAPPDATA a ENOTFOUND GitHubu. Opravený běh s běžnými Windows oprávněními a výchozí validací cache prošel, bez změny TLS/hashe/zdrojů. Statiky se neopakovaly.

[V2](first-defense-targeted-2026-12-27-211843-v2.json) měl packaged 3/1: R2 skončil před aplikací na chybějícím rodiči .r2-test-artifacts. Commit c50772d přidává mkdir; cílené typy/lint a nový packaged V3 4/4 prošly. Produkční balíček se neopakoval.

[V3](first-defense-targeted-2026-12-27-212520-v3.json) a [V4](first-defense-adverse-2026-12-27-v4.json) odhalily zastaralé selektory auditu a skrytou záložku Aktivita. Commit 97412f2 zachovává všechny DB/početní/XSS/keyboard/secret/cancel assertions a přizpůsobuje pouze navigaci aktuálnímu UI. [V5](first-defense-adverse-2026-12-28-v5.json) prošel 4/4; typy/lint změněného testu prošly. V4 má historický název 27. prosince, skutečný začátek je v jeho timestampu 28. prosince. Raw výsledky a snapshoty adverse evidence před/po jsou v ignorovaných artefaktech.

## Otevřený Git problém

[Nová Git série](first-defense-git-distribution-2026-12-28-v1.json) skončila ve třetím případu po 60 s při čekání na oprávnění. První dva případy prošly za 48 668 a 42 592 ms. [Read-only DB snapshot](first-defense-git-timeout-2026-12-28.json) ukazuje, že třetí agentní běh selhal dříve: waiting_for_model → failed, stepCount 3, R1_INTERNAL_ERROR, po třech úspěšných nástrojích. Příčina interní chyby není zjištěná; samotný UI timeout ji nevysvětluje. Limity se nezvyšovaly a série se neopakovala.

Make následně vytvořil pouze **kandidáta se známou regresí**; [výsledek](first-defense-candidate-distribution-2026-12-28-v1.json) má functionalAcceptance false a [skutečná provenance](first-defense-candidate-provenance-2026-12-28-v1.json) váže artefakty na správný zdroj. Vedle distribuce je VERIFICATION-STATUS.md. Instalační EXE nebylo spuštěno.

## Závěr a další krok

Vlastní Codryn procesy 0, původní PDF/ZIP beze změny. Nové placené modelové požadavky, push ani PR neproběhly. Úplná zdrojová/desktopová regrese, hlavní R5 cenová kartička živě i fake 10/10, čistý testovací účet, výpadek API, bezpečnost varianty A a generální zkouška nejsou těmito průchody doložené. Další krok je zjistit původ R1_INTERNAL_ERROR po třetím nástroji navazujícího Git běhu; neopakovat plošné sady ani nezvyšovat timeout naslepo.
