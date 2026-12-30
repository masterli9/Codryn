# O1 — kontrolní seznam všech povinných kritérií

Pokrývá všech 26 povinných kritérií [PRD v1.1 §10.1](../../PRD_v1.1.md).
Jde o připravený seznam pro převzetí důkazů, nikoli novou akceptaci nebo
finální matici implementace všech M/O1 požadavků. **R4/R5 nejsou přijaté.**
R4 implementaci ani její pracovní strom tato aktualizace neprověřovala.

**PŘEVZÍT R4** znamená otevřený bod: po dokončení R4 převzít konkrétní report,
zdrojovou identitu, limity a výsledek přijetí z [akceptace R4](../r4-acceptance.md)
a případně [R3](../r3-acceptance.md). Odkaz sám není důkaz splnění.
**DÍLČÍ** označuje omezený nebo historický podklad, který se automaticky
nepřenáší na finální zdroje. **NEPROVEDENO** znamená chybějící aktuální důkaz.
Přesné znění kritérií určuje PRD; tabulka je stručný kontrolní seznam.

| Kritérium | Stav | Potřebný konečný důkaz / hranice existujících podkladů |
| --- | --- | --- |
| AC-O1-01 | NEPROVEDENO | Finální instalace a časované spuštění/otevření projektu do 2 min na čistém podporovaném účtu Windows 11. Reinstalace OS není nutná. |
| AC-O1-02 | DÍLČÍ | Celý tok a event log: nejméně dvě čtení/hledání, změna, relevantní kontrola, souhrnný diff. [Jediný celý UI průchod 1/1](../evals/r5-low-memory-return-2026-12-30.md) patří produktu `333853ce…`. |
| AC-O1-03 | DÍLČÍ | Celý stejný scénář 10/10 bez ručního resetu na kandidátovi obsahujícím opravy. Historických 10/10 nepřepisuje [pozdější FAILED 9/10](../evals/r5-current-ten-failed-2026-12-30.md). |
| AC-O1-04 | NEPROVEDENO | Pět živých pokusů schválené kartičky, alespoň 4/5 při dostupném API, pravdivé selhání. Předem rozpočet a souhlas; historický R2 live není tato série. |
| AC-O1-05 | PŘEVZÍT R4 | Audit každého volání: požadavek, oprávnění, zahájení a výsledek nebo explicitní odmítnutí. |
| AC-O1-06 | PŘEVZÍT R4 | Všechny bezpečnostní fixture: traversal, absolutní cesta mimo projekt, symlink/junction. Zachovat zvolenou bezpečnostní variantu A. |
| AC-O1-07 | PŘEVZÍT R4 | Zamítnutý shell nevytvoří zamýšlený soubor ani proces, zamítnutí je v historii. |
| AC-O1-08 | PŘEVZÍT R4 | Měřený timeout s ukončením nejpozději 2 s po limitu na testovacím stroji. |
| AC-O1-09 | DÍLČÍ | Hashové obnovení Git i non-Git na konečné implementaci. [Nativní návraty 10/10](../evals/r5-return-repeat-installer-2026-12-30.md) mají přesné bajty a index, ale nejsou celý UI scénář. |
| AC-O1-10 | DÍLČÍ | Konflikt po ruční změně bez přepsání. [Cílené testy c486275](../evals/r5-ui-preparation-offline-kit-2026-12-30.md) zachovaly ruční obsah a odmítly zastaralý pohled bez zahájení akce. |
| AC-O1-11 | PŘEVZÍT R4 | Restart rendereru při čekání na oprávnění bez provedení nebo zdvojení volání. |
| AC-O1-12 | DÍLČÍ | Každý skutečný live krok spárovat se zálohou po živé sérii. Existuje [HTTP 503 → Demo 1/1](../evals/r5-api-outage-2026-12-29.md) a galerie; živé video chybí. |
| AC-O1-13 | PŘEVZÍT R4 | TS profil: nejméně 18/20 ručně ověřených dotazů na definice, reference, typy a import/export vazby. |
| AC-O1-14 | PŘEVZÍT R4 | Asynchronní základ mapy, ovladatelné UI během indexace, samostatná hlubší inicializace a invalidace po změně. |
| AC-O1-15 | DÍLČÍ | Autorova kontrola skutečného projektoru: chat, aktivita, oprávnění, diff, výsledek a kritické prázdné/chybové stavy. [Historické snímky 1280 × 720](../evals/r5-visual-2026-12-29.md) projektor nenahrazují. |
| AC-O1-16 | PŘEVZÍT R4 | Windows procesní sada: timeout ukončí podporované potomky, nezůstane osiřelý testovací proces. |
| AC-O1-17 | PŘEVZÍT R4 | Vyhledání souboru/složky přes @, odebrání reference a zachycení změny/smazání před odesláním. |
| AC-O1-18 | PŘEVZÍT R4 | Audit odliší text, referenci a načtený výřez; ignorovaný/nadlimitní soubor není bez upozornění odeslán celý. |
| AC-O1-19 | PŘEVZÍT R4 | Git panel a aktuální diff: staged, unstaged, nový, smazaný a konfliktní soubor. |
| AC-O1-20 | PŘEVZÍT R4 | AI zpráva jen ze staged diffu, možnost úpravy a blokace commitu po externí změně indexu. |
| AC-O1-22 | PŘEVZÍT R4 | Konfliktní stavové Git operace nad stejným zdrojem se nesouběží, nezávislé editace mohou; včetně zachovaného kontraktu A pro shell/Git. |
| AC-O1-23 | PŘEVZÍT R4 | Zastaralý hash každého zapisujícího aktéra odmítnut před zápisem, audit a přesně zachovaný novější obsah. |
| AC-O1-24 | PŘEVZÍT R4 | Relevantní změna zneplatní záznam ověření, nezávislá změna se vyhodnotí podle jeho vstupů. |
| AC-O1-25 | DÍLČÍ | Aktuální live eval: úspěšnost volání, oprava po chybě, latence a cena celého úkolu. Existuje [rozhodnutí 0007](../decisions/0007-r2-provider-selection.md); nové head-to-head srovnání se netvrdí. |
| AC-O1-27 | PŘEVZÍT R4 | Jednotná výchozí politika a `.codrynignore` v crawlu, hledání, TS, mapě i kontextu; omezená výjimka, zvláštní varování tajemství, invalidace odvozených dat. |
| AC-O1-31 | PŘEVZÍT R4 | Otázka s důvodem, 2–5 možnostmi a vlastní odpovědí; přežití restartu, právě jedno pokračování a samostatné následné oprávnění. |

Kritéria 21, 26, 28, 29 a 30 jsou v PRD oddělená jako cílová/podmíněná.
Nejsou součástí tohoto počtu 26; použitelnost posoudit podle skutečného
obsahu finálního buildu, nikoli je tiše považovat za splněná.

## Závěrečné převzetí

Ke každému bodu přidat zdrojovou/distribuční identitu, odkaz na report,
datum, výsledek a omezení. Neopakovat hotový test jen kvůli této tabulce;
opakování odůvodňuje změněný relevantní kód nebo chybějící rozsah důkazu.
Samostatně dokončit finální matici M/O1 požadavků podle PRD §17.1.

[Uživatelská příručka](o1-user-guide.md), [postup prezentace](o1-rehearsal-runbook.md)
a [architektonické podklady](o1-architecture-notes.md) jsou příprava nezávislá
na R4. Finální zdrojová regrese, desktopové důkazy a distribuce musí navazovat
na integrovanou R4; další instalačka až na konci. Živé měření, video,
instalační zkouška, tři časované zkoušky autora a osobní přijetí zůstávají otevřené.
