# O1 — návrh kontraktu demonstračního příběhu

**Aktualizace 30. 12.: současná běžná série `f00015fb…` selhala 9/10** při
čtvrtém návratu, nikoli pouze čtení přehledu. Nová instalačka nevznikla.
[Důkaz a přesná omezení](../evals/r5-current-ten-failed-2026-12-30.md).
Historické PASS níže zůstávají svázané se staršími produkty.

**PŘÍBĚH ZVOLEN AUTOREM 26. 12. 2026: „Cenová kartička se slevou podle návrhu“.**
Technická fixture a offline ověřovač jsou připravené; offline běh prošel 11/11 kontrol (typy/build/testy počátku i reference, externí oracle, obnova a úklid).
Samotný offline výsledek neprokazuje průchod Codrynem ani přijetí R5. Viz [příprava](../evals/r5-demo-preparation-2026-12-26.md).
Nově je připravená [samostatná offline instalace](../evals/r5-price-card-standalone-2026-12-28.md)
a [záložní model v demonstračním režimu](../evals/r5-price-card-provider-2026-12-28.md).
Nová [běžná desktopová série](../evals/r5-fake-ten-2026-12-29.md) prošla **10/10**
včetně skutečných kontrol a přesného návratu. Řízený [výpadek HTTP 503 a ruční přechod na Demo](../evals/r5-api-outage-2026-12-29.md) prošel 1/1 bez síťových požadavků. Živý model zůstává otevřený.
Autorita: [PRD v1.1 §16.1–16.2](../../PRD_v1.1.md#16-plán-demonstrací),
[kontext](../../PROJECT_CONTEXT.md), [roadmapa R5](../product/ROADMAP.md#9-r5--stabilizace-první-obhajoby)
a [otevřené brány](../r5-readiness.md). PRD výběr aplikace ponechává přípravě obhajoby.
Tento návrh nemění volbu bezpečnostní varianty A ani podmínky přijetí R4/R5.

Novější oprava `c9b92bf` má [vlastní package `f00015fb…` a běžný fake 1/1](../evals/r5-project-inspection-2026-12-29.md).
Výše uvedené 10/10, HTTP 503 a sedm snímků patří `35c79ed3…` a na tento
novější produkt se automaticky nepřenášejí. Historický timeout není uzavřený.

## Jediný navržený příběh

Malá React aplikace zobrazí cenovou kartičku „Ukázkový produkt — 100 Kč“.
Agent přidá přepínač „Sleva 10 %“ a výpočet ceny; změna je vidět v komponentě,
v samostatné výpočetní funkci a v deterministických testech.
Přesné zadání do Codrynu: **„Přidej možnost zapnout slevu 10 %, zobraz výslednou
cenu a doplň deterministické testy.“** Bez košíku, plateb či dalších funkcí.

Návrh vizuálu: jedna velká kartička, název, cena v Kč a pod ní přepínač;
výchozí stav vypnuto. Výsledek Reactu lze ukázat v samostatném prohlížeči
s předem připraveným spuštěním. Nevyžaduje novou funkci náhledu v Codrynu.
Codryn ukazuje zadání, aktivitu, otázku, oprávnění, testy, diff a návrat.

## Navržené zmrazení projektu před implementací

Umístění: `tests/support/fixtures/r5-price-card/initial/`.
Přesné počáteční obsahy jsou zmrazené v sousedním `baseline-sha256.json`;
`scenario.json` ukládá zadání, odpověď a povolené cesty. Offline běh i skutečný fake scénář Codrynu prošly; živý scénář zůstává PENDING.

| Počáteční soubor | Navržený počáteční stav | Agent smí změnit |
| --- | --- | --- |
| `package.json` | Přesné verze React/TS, test a kontrola typů; [samostatný lockfile a offline postup](../../tests/support/fixtures/r5-price-card/standalone/README.md) ověřeny mimo worktree | Ne |
| `tsconfig.json`, `vitest.config.ts`, `index.html` | Funkční konfigurace a vstup stránky | Ne |
| `src/main.tsx`, `src/style.css` | Připojení Reactu a čitelná kartička | Ne |
| `src/PriceCard.tsx` | Skutečná React komponenta, pouze základní cena | Ano |
| `src/price.ts` | `calculatePrice(total)` vrací základní cenu | Ano |
| `src/price.test.ts` | Výchozí test základní ceny | Ano |
| `src/PriceCard.test.tsx` | Výchozí test viditelné ceny 100 Kč | Ano |

Povolený rozsah zápisu tvoří pouze čtyři řádky „Ano“, bez nových souborů.
Cíl: `calculatePrice(total, discountEnabled)` a ovládaný přepínač v komponentě.
Výpočetní i komponentové testy musí rozlišit zapnuto/vypnuto; nesmějí jen
opakovat implementační vzorec. Konkrétní lehký test runner se zvolí při přípravě,
bez instalací a změn manifestů během demonstrace.

| Vstup | Očekávaný výsledek po změně |
| --- | --- |
| 100 Kč, zapnuto | 90 Kč |
| 100 Kč, vypnuto | 100 Kč |
| 0 Kč, zapnuto i vypnuto | 0 Kč |

Přirozená upřesňující otázka agenta: „Jak zaokrouhlit výslednou cenu?
Ovlivní to výpočet i zobrazení.“ Volby: „Na celé Kč“, „Na dvě desetinná místa“,
„Vlastní odpověď“. Autorem zvolená odpověď pro tento příběh: **na celé Kč, matematicky**;
doplnit také test 105 Kč se zapnutou slevou → 95 Kč. Otázka i odpověď zůstanou
svázané s týmž během podle FR-CHAT-19–21 / FR-ORCH-11; nezastupují oprávnění.

## Průchod a shoda živé a záložní varianty

1. Otevřít připravený Git projekt; ukázat čistý výchozí stav v existujícím Git
   panelu a zadat uvedený úkol. Model nemá nástroj `vcsRead`; tento krok provádí
   předvádějící. Git slouží k čtení, bez stage či commitu.
2. Cíleně přečíst komponentu a výpočet, vyhledat relevantní TS symbol;
   položit a uložit výše uvedenou otázku, pokračovat po odpovědi právě jednou.
3. Upravit jen povolené soubory. Testovací příkaz vyžádá samostatné oprávnění
   s pracovním adresářem a timeoutem; souhlas a výsledek zůstanou v aktivitě.
4. Spustit skutečné testy a kontrolu typů, ukázat jejich výsledek, souhrnný
   diff (rozdíl souborů) a seznam změněných cest. Selhání pravdivě přiznat.
5. Ukázat přepínač v Reactu, potom vrátit konkrétní agentní sadu změn přes
   Codryn a ověřit původní obsah i cenu. Návrat nesmí zahodit cizí práci.

Přehled volání je malý: čtení souborů → TS symbol → otázka/odpověď → editace →
kontroly s oprávněním → diff → návrat; každý skutečný požadavek má dohledatelný
výsledek nebo odmítnutí (AC-O1-05). Nejde o nový obecný katalog nástrojů.
Fake (připravený model) musí používat stejný projekt, zadání, UI, odpověď,
povolené cesty a význam výsledku; skutečný backend čte, zapisuje, testuje a vrací.
Diff nemusí být bajtově totožný s živým modelem. Záloha je viditelně označená.
Předem řízená chybná oprava a následná iterace jsou **volitelný diagnostický
doplněk**, nikoli povinný krok hlavní ukázky (PRD §16.1 říká „případnou iteraci“).

Existující [R4 Price](../../tests/support/fixtures/r4-ts-project/src/Price.tsx)
vrací řetězec, není vykreslovaná aplikace; test slevy 100 → 90 je mechanismový
základ. Produkční [fake scénář](../../backend/infrastructure/src/model/change-verify-return-scenario.ts)
se zde neupravuje. Jeho dosavadní úkol není důkazem shody s tímto návrhem.
Schválený příběh nyní obsluhuje samostatný [model cenové kartičky](../../backend/infrastructure/src/model/price-card-demo-scenario.ts).
Pro obnovu dalšího pokusu uložit výchozí otisk a ruční postup mimo sadu změn
agenta; ruční obnova nesmí být vydávána za úspěšný návrat přes Codryn.

## Stav evidence

| Povinný důkaz | Stav | Odkaz na skutečný důkaz |
| --- | --- | --- |
| Zmrazená fixture, otisky, build a scénář | Offline příprava PASS; skutečný fake scénář PASS | [Příprava](../evals/r5-demo-preparation-2026-12-26.md), [desktop 10/10](../evals/r5-fake-ten-2026-12-29.md) |
| Shodný fake 10/10 | PASS | [Běžná série bez sondy](../evals/r5-fake-ten-2026-12-29.md) |
| Lokální snímky hlavního fake toku | V1 FAILED na timeoutu fronty, V2 PASS se sedmi snímky; stabilita zůstává otevřená | [Galerie a oba pokusy](../evals/r5-visual-2026-12-29.md), [postup prezentace](o1-rehearsal-runbook.md) |
| Simulovaný výpadek API a přechod na fake | PASS pro řízený HTTP 503 a ruční přepnutí | [Desktopový důkaz 1/1](../evals/r5-api-outage-2026-12-29.md) |
| Živá série pěti pokusů, chyby, latence a spotřeba | PENDING | |
| Čisté Windows 11, instalace a otevření do 2 minut | PENDING | |
| Projektor, čas 4–6 minut, video a generální zkouška autora | PENDING | |

Volba příběhu a vizuálu je dokončená. Nové placené požadavky nejsou povolené;
limity a povolení živých placených běhů mají později vlastní konkrétní návrh.
