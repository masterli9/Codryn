# Konsolidace první obhajoby — 27. prosince 2026

Autor zastavil další bezpečnostní experiment a požádal o jediný společný zdroj. [Závazná větev a pracovní adresář](../first-defense-source.md) jsou codex/first-defense-finalization a hlavní složka projektu. Výchozí body: R5 be64b51 a dokumentace e25592f, která již obsahuje celé UI 96cc68e i konzultaci ccc1e63. Fetch origin proběhl bez prune; origin/main zůstává 611bc20. Žádný push ani PR.

## Integrace a ověření

- Kontext zachovává obě historie. Konflikt adverse testu zachovává R5 live DB a úplné zavřené scany i všechny tři nové UI přechody na záložku Aktivita. Sloučení createR3 zachovalo initializationSignal/joinScan/cleanup i nový draft store.
- Nový integrační test vytváří vlastní databázi schématu 17, ověřuje zálohu před upgradem, původní ledger/checksumy a chat, schéma 18, draft po znovuotevření a žádnou další zbytečnou zálohu. Běžné SQLite WAL/SHM sidecars nejsou další databázové zálohy.
- [Cílená sada v5](first-defense-consolidation-tests-2026-12-27-v5.json): **199 passed / 0 failed / 0 skipped ve 44 souborech**, 63,58 s. Zahrnuje nové UI, shared kontrakty, draft/persistenci/projekce, upgrade a R5 zrušení inicializace. [Brána](first-defense-consolidation-checks-2026-12-27-v5.json) potvrzuje stejný zdrojový hash před/po: 85534f19a5c9a373ae157e792a254e575ca93945d280f4a77336491a0bfb6974.
- Globální typy v [v1](first-defense-consolidation-checks-2026-12-27-v1.json) prošly. [V2](first-defense-consolidation-checks-2026-12-27-v2.json) prokazuje typy infrastruktury, globální lint, hranice závislostí a Node testy guardu 7/7. Po finálních úpravách nové testovací fixture prošla i [samostatná kontrola typů infrastruktury a lintu testu](first-defense-consolidation-final-test-checks-2026-12-27.json).
- Předchozí pokusy se nepřeznačují: v1 selhal na zakázané non-null assertion v novém testu; v2 po 68 úspěších odhalil jeho nesprávný počet migrací (existuje i migrace 0); v3 odhalil záměnu počtu záloh s počtem jejich WAL/SHM souborů. V4 nový test samostatně prošel. Produkční kód se kvůli těmto opravám neměnil a assertions nebyly vypnuté.

## Ochrana zdroje distribuce

Root npm run make nyní kontroluje přesnou finalizační větev, všechny tři zdrojové předky a čisté sledované soubory. Nepřebírá Git routing ani replacement refs z prostředí. Vyžaduje aktuální verifyBuild, používá make --from-package s limitem 20 min a kontroluje zdroj i build po hashování nových artefaktů. Požaduje čerstvé EXE i ZIP a přidá portable first-defense-provenance.json s větví, commitem, zdrojovými předky a hashi. Nesledované PDF/ZIP tím nejsou přidávány do distribuce. Starý technický balíček R5 bez nového UI touto finální kontrolou neprojde.

## Omezení

Integrační testy nenahrazují novou úplnou regresi, nový společný balíček, desktopovou bránu, izolaci varianty A ani R5 živý/fake scénář a akceptaci. Přesun finalizační větve do hlavní pracovní složky a nové sestavení jsou další kroky. Ostatní worktree, historické větve, stash, referenční PDF/ZIP a Dokumentace příklady/ zůstávají zachované. Preflight restricted tokenu nevytvořil žádný kód ani nativní proces.

## Dokončení úklidu v hlavní pracovní složce

Merge 9477116 spojuje všechny tři výchozí body. Hlavní složka projektu je nyní na codex/first-defense-finalization; pomocný R5 worktree se vrátil na původní be64b51. UI a R4 worktree zůstaly beze změny. Nesledované PDF i konzultační ZIP mají shodné velikosti a SHA-256 jako před přepnutím.

[Instalace přesného lockfilu](first-defense-workspace-install-2026-12-27-v2.json) prošla: 662 balíčků, Electron 43.10.1, Forge 8.1.2 a Zod 4.6.7; lockfile se nezměnil. Esbuild CLI vrací 0.28.2 a dodané 7-Zip EXE/DLL odpovídají x64 variantě. npm upozornil na dva nepokryté instalační skripty; žádné plošné povolení nebylo provedeno. Samotné budoucí package/make zde dosud ověřené nejsou.

První distribuční guard chybně vypnul systémové Windows core.autocrlf. Navíc status může po ručním převodu řádků vykazovat stat cache změnu bez skutečného content diff. Opravená kontrola zachovává běžnou Git normalizaci, ignoruje routovací GIT proměnné a replacement refs a porovnává pracovní strom i staging přes dva readonly numstat diffy, bez external diff/textconv a fsmonitoru. Neprovádí obnovu indexu. [V7](first-defense-source-guard-2026-12-27-v7.json) prokazuje 8/8 testů a cílený lint; CRLF test má i negativní kontrolu původně vypnuté konfigurace. V2/v4/v6 zůstávají failed a diagnostika indexu je zachovaná v ignorovaných artefaktech.

Nová hlavní pracovní složka má vlastní byte hash 86af6b53366a804e98df0ae073ad6b3984f609b2749af0fd58560617e2349896. Předchozí integrační 199/199 patří integračnímu worktree před přepnutím a jeho hashi 85534f19...; Git obsah merge 9477116 je společný, ale různé konce řádků se zpětně nepřeznačují na totožné bajty. Budoucí balíček musí vzniknout nově v hlavní složce a mít vlastní důkaz. V tomto úklidovém kroku nová instalačka nevznikla.

Úklid je organizační a zdrojové sjednocení, nikoli dokončení R4/R5. Další krok je npm run package ze společného zdroje, nové aplikační ověření a teprve poté chráněné npm run make.

Závěrečná [kontrola skutečné hlavní pracovní složky](first-defense-source-actual-workspace-2026-12-27.json) prošla na commitu 0ed3a50: správná větev i všichni tři předci, beze změny produktového byte hashe a obou uživatelských souborů. Dosavadní build byl správně odmítnut jako R3_BUILD_STALE; žádné make ani instalace aplikace se při této kontrole nespustily.
