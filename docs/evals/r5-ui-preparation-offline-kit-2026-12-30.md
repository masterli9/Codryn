# R5 — úprava přípravy návratu a offline podklady

## Ověřená zdrojová oprava `c486275`

Návrat přes R3 nyní používá jednu pomocnou instanci pro čerstvý diff i zápis.
Dříve ji `diff()` vytvořil/zavřel a návrat ji inicializoval podruhé, čímž
znovu skenoval projekt uvnitř společného 10s IPC rozpočtu. Vyčleněný
`readChangeView` umožňuje sdílet stejnou instanci a bezpečně ji zavřít
v `finally`. Inicializace proběhne před `actions.begin`.

Limit zůstává stejný. Zachovává se vlastník sady, aktuální pořadí a revize,
čerstvé čtení, kontrola zrušení před zápisem, nativní ochrany i idempotence.
UI už při obecném odmítnutí netvrdí, že prokazatelně zachovalo novější cizí
obsah; popisuje nedokončený a případně částečný návrat a nabízí nový detail.

| Kontrola | Skutečný výsledek |
| --- | --- |
| Počet inicializací | Red: 2 místo 1; green: jedna i pro souběžné/opakované stejné ID |
| Git, non-Git, již uložený výsledek | 3/3 PASS, 6 ostatních případů filtrováno |
| Finální non-Git se zrušením a ruční změna | 2/2 PASS, 8 ostatních případů filtrováno; žádný nový záznam akce, ruční bajty zachované |
| Panel změn | Red nové hlášky 1 failed / 1 passed → všech 17 testů PASS |
| Typy/lint | Infrastruktura a desktop PASS; čtyři změněné soubory lint PASS |
| Hranice závislostí | PASS, 455 modulů / 1704 vazeb |

Jde o prokázanou odstraněnou duplicitu, nikoli určenou příčinu historického
selhání 9/10. Výsledky i otisky logů jsou v sousedním JSON. Původní neplatné
sandbox/OOM pokusy subagenta zůstávají označené jako neplatné předpoklady.

## Běhové ověření blokuje paměť Windows

První build s jedním minifikačním pracovníkem a haldou 1536 MB skončil na
V8 `Zone Allocation failed`. Další sériový pokus s 1024 MB dosáhl limitu
haldy (po GC stále cca 1010 MB). Při sériovém pokusu s 1536 MB zanikla
relace; builder už nebyl přítomný a report zůstal bez dokončené fáze.
Tento pokus je **INTERRUPTED**, nikoli PASS. Nová celá UI série ani make
v žádném z těchto pokusů nezačaly.

Následné čtení OS ukázalo asi 1,7 GB volné virtuální paměti. Autor sdělil,
že ji uvolní později, a požádal pokračovat jinou prací. Další buildy se
nespouštěly a cizí aplikace se neukončovaly. Po uvolnění paměti navázat
sestavením a celou UI sérií; již hotové zdrojové kontroly neopakovat.
Poslední skutečně ověřený package i instalačka mají starší produkt
`333853ce…` a novou opravu `c486275` neobsahují.

## Nezávisle dokončený offline balíček pro obhajobu

Artefakt: `output/Codryn-O1-offline-eNfmWR.zip`, 852892 bajtů,
SHA-256 `60a24ff1a5d4fca031157bcb87498a0275ac2d048c9439018d3aa1b68572631f`.
Obsahuje **31 souborů + manifest**, všechny znovu přečtené a ověřené uvnitř ZIPu:

- výchozí cenovou kartičku se samostatným lockfilem, zmrazeným zadáním
  a otisky; cílové referenční řešení není přibalené;
- samostatně otevřitelnou místní galerii sedmi skutečných historických
  snímků produktu `35c79ed3…`, výslovně označenou jako fake;
- postup prezentace, index důkazů a známá omezení;
- formuláře pěti živých pokusů, tří generálních zkoušek a instalace na
  čistém podporovaném účtu, všechny poctivě ve stavu `NOT_RUN`.

Vstup je `START.md`. Kopie dokumentů mají také odkazy zpět do původního
repozitáře; galerie je plně místní. Balíček neobsahuje instalátor,
node_modules, cache, API klíče, osobní PDF/ZIP ani domnělé nové důkazy.
Offline příprava závislostí vyžaduje předem naplněnou cache a Node 24.19.0.

Reprodukce: `node scripts/prepare-o1-offline.mjs`. Skript vytváří novou
unikátní složku/ZIP, neodstraňuje ani nepřepisuje staré balíčky. Ověřuje
zmrazené vstupy, snímky a celý archiv včetně manifestu. Syntaxe a cílený
lint nového JS prošly; první lint vyžadoval doplnění explicitního importu
URL ještě před vytvářením artefaktu. Zkušební první ZIP se nepřepisoval.

**R4/R5 nejsou přijaté.** Odhad přípravy zůstává orientačně kolem 70 %,
nikoli procento formálně splněných kritérií. Zbývá celý stabilní UI tok,
bezpečnost R4, aktuální live série se schváleným rozpočtem, čistý testovací
účet a osobní obhajobové zkoušky. Žádné placené požadavky ani zásah do R4.
