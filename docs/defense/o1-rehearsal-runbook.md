# O1 — postup předvádějícího

Nejnovější pokyn: další instalačka až po dokončení/integraci R4 a ověření
společného kandidáta. R4/R5 nejsou přijaté. Pro obsluhu viz
[uživatelská příručka](o1-user-guide.md), pro převzetí důkazů
[všech 26 povinných kritérií](o1-mandatory-acceptance-checklist.md).
Starší výsledky níže zůstávají datovanými podklady, nikoli doporučením
použít zastaralý instalátor při konečné obhajobě.

Aktualizace 30. prosince: [aktuální série FAILED 9/10](../evals/r5-current-ten-failed-2026-12-30.md)
zachytila částečný návrat 3/4 a konflikt `PriceCard.tsx`. Současný balíček
není přijatý demonstrační kandidát. Nová instalačka nevznikla; při konfliktu
nepředvádět výsledek jako úplné obnovení projektu.

Stav 29. prosince 2026. Schválený příběh: cenová kartička, sleva 10 %,
zaokrouhlení na celé Kč. Tento postup připravuje zkoušku autora;
automatizovaný průchod ji nenahrazuje. R4/R5 nejsou přijaté.

Aktualizace: oprava `c9b92bf` má [vlastní aplikační balíček a ověření](../evals/r5-project-inspection-2026-12-29.md).
Starší instalační EXE/ZIP `35c79ed3…` ji neobsahují. Před finálním
instalačním ověřením je potřeba nová distribuce ze společné linie.

## Příprava před prezentací

1. Pro konečnou zkoušku použít až finální společný distribuční kandidát
   s doloženým původem a shodou s ověřeným balíčkem. Starší produkt
   `35c79ed3…` není aktuálním kandidátem. Instalační EXE dosud nebyl spuštěn.
   Čistý testovací účet Windows 11
   ověřuje chybějící závislosti a nastavení; nevyžaduje reinstalaci OS.
2. Připravit samostatnou kopii `tests/support/fixtures/r5-price-card/initial/`
   mimo zdrojový strom, přidat lockfile a nainstalovat podle
   [offline postupu](../../tests/support/fixtures/r5-price-card/standalone/README.md).
   Nepoužívat hotovou `reference/` jako vstup agenta. Závislosti připravit
   předem; při chybějící cache ukázku zastavit, neinstalovat za pochodu.
3. V samostatné ukázkové kopii připravit výchozí Git commit. Zkontrolovat
   původní soubory proti `baseline-sha256.json`, lockfile proti
   `standalone/metadata.json`; neobnovovat pracovní repozitář destruktivním
   resetem. Případnou vlastní poznámku ponechat mimo agentní sadu.
4. V Codrynu otevřít tuto kopii, ověřit název projektu, Git stav a zvolený
   model. Pro zálohu výslovně vybrat **Demo** a ukázat označení
   „Demo · připravený scénář“. Živá varianta vyžaduje samostatný souhlas
   s náklady; tímto postupem se žádné placené požadavky nepovolují.
5. Připravit lokálně [galerii skutečného fake průchodu](assets/r5-fake-2026-12-29/index.html),
   [index důkazů](o1-evidence-index.md) a po ověření živého modelu jeho video.
   Video zatím chybí. Skrýt osobní oznámení a klíče, zkontrolovat velikost
   textu na skutečném projektoru. Snímky 1280 × 720 toto ověření nenahrazují.

## Hlavní tok — plán 4 až 6 minut

Následující časy jsou plán prezentace, nikoli naměřená generální zkouška.

| Čas | Akce a vysvětlení |
| --- | --- |
| 0:00–0:40 | Ukázat projekt, výchozí Git stav a zda běží živý model, nebo připravená záloha. |
| 0:40–1:10 | Zadat přesně: „Přidej možnost zapnout slevu 10 %, zobraz výslednou cenu a doplň deterministické testy.“ |
| 1:10–2:10 | Ukázat cílená čtení a hledání. Na otázku zvolit „Na celé Kč“; 105 Kč se slevou má být 95 Kč. Pokud TS dotaz vyprší, přiznat náhradní textové dohledání. |
| 2:10–3:30 | Schválit zvlášť kontrolu typů a testy. Před schválením ukázat konkrétní příkaz, pracovní složku a limit; nevydávat otázku za oprávnění. |
| 3:30–4:40 | V panelu Změny ukázat aktuální „Ověřeno“, výsledky obou kontrol a čtyři povolené soubory. V Aktivitě výstup testů; dlouhý JSON není dobře čitelný souhrn pro projektor. |
| 4:40–6:00 | „Vrátit celou sadu“, potvrdit záměr a ukázat vrácené položky. Po návratu jsou předchozí kontroly zastaralé; nejde o nové ověřené dokončení. Vysvětlit vlastní nástroje, oprávnění a dohledatelný návrat. |

Volitelný React náhled připravit předem v samostatném prohlížeči podle
[kontraktu](o1-demo-contract-draft.md); sedm snímků Codrynu jeho vykreslení
neprokazuje. Při zkoušce zkontrolovat zapnuto 100 → 90, vypnuto 100 → 100,
nulu a zaokrouhlení 105 → 95. Agent smí měnit jen čtyři schválené cesty.

## Výpadek a reset

- Při chybě API pojmenovat selhání, neoznačovat úkol za ověřený. Teprve po
  jeho ukončení ručně vybrat Demo a zopakovat stejné zadání ve stejném
  projektu. [Simulace HTTP 503](../evals/r5-api-outage-2026-12-29.md) ověřila
  přechod bez změn po neúspěšné API části; nezaručuje stejný stav po
  libovolném skutečném výpadku. Při částečných změnách nejdřív zkontrolovat
  přehled a bezpečný návrat, případně použít jinou připravenou čistou kopii.
- Při pádu aplikace otevřít místní galerii. Říct: „Jde o záznam záložního
  scénáře s připravenými odpověďmi; soubory, testy a návrat provedl Codryn.“
  Nevydávat snímky za video nebo právě běžící živý model.
- Mezi úspěšnými pokusy vracet agentní sadu přes Codryn a zkontrolovat
  původní obsahy, Git stav a vlastní poznámku. Ruční oprava nebo nová kopie
  po selhání je příprava dalšího pokusu, nikoli úspěšný automatický návrat.
- Známá otevřená závada: první vizuální pokus skončil na timeoutu fronty
  workspace. [Záznam obou pokusů](../evals/r5-visual-2026-12-29.md).
  Neřešit zvýšením limitů nebo opakováním do zeleného výsledku.

## Tři zkoušky autora — zatím neprovedené

Pro každou uložit datum, zařízení/rozlišení, dobu otevření projektu, dobu
celého příběhu, režim modelu, výsledek kontrol/návratu, čitelnost jednotlivých
panelů a důkaz přechodu na zálohu. Prověřit lokální video, instalační běh
a čistý testovací účet. Ověření těchto bodů je dosud PENDING podle PRD §16.4.
