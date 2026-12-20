# První obhajoba — vysvětlení architektury

Podklad k přípravě autora, nikoli potvrzení jeho porozumění nebo přijetí
aplikace. Aktuální stav a neúspěchy jsou v [navazující diagnostice R4](../evals/r4-stabilization-followup-2026-12-20.md);
[brány R5](../r5-readiness.md) zůstávají povinné. Generální zkouška podle
tohoto podkladu zatím neproběhla.

## Hlavní sdělení

Codryn je desktopový coding agent, jehož vlastní část řídí práci modelu:
ověřuje požadavky na nástroje, vyžaduje oprávnění, chrání soubory před
zastaralým zápisem a spojuje výsledek s provedenou kontrolou. Kvalitu
neprokazuje samotná věta modelu „hotovo“.

```mermaid
flowchart LR
  U[Zadání v desktopovém UI] --> I[Validované IPC]
  I --> B[Backend: chat a běh]
  B --> C[Relevantní kontext]
  C --> M[Modelový adaptér]
  M --> H[Validace nástroje a oprávnění]
  H --> E[Čtení, cílená změna nebo příkaz]
  E --> V[Kontrola aktuálního stavu]
  V --> R[Diff a pravdivý výsledek]
  R --> S[Bezpečný návrat změny]
  E --> M
  B --> D[(SQLite: stav a události)]
```

IPC jsou zprávy mezi izolovaným uživatelským rozhraním a hlavním procesem.
Renderer nemá přímý přístup k Node API, souborům, klíčům ani obecné databázi.
Zprávy mají konkrétní schémata a backend kontroluje také vztah projektu,
chatu a běhu. Model může navrhnout akci; tuto hranici nemůže změnit textem.

## Doporučené pořadí vysvětlení

1. **Zadání a kontext.** Ukázat konkrétní malý syntetický projekt, jeho
   výchozí chybu a přesné očekávání. Vysvětlit, které soubory agent skutečně
   načetl a proč se starý obsah nesmí vydávat za nový. `.codrynignore` je
   hranice automatického získávání kontextu, nikoli oprávnění ke všem zápisům.
2. **Model a vlastní infrastruktura.** Adaptér převádí formát poskytovatele
   na společné zprávy a volání nástrojů. Orchestrátor řídí opakované kroky,
   jejich limity a trvalé události. Registry popisuje nástroje; execution
   harness je vrstva, která je validuje, autorizuje a spouští.
3. **Změna a kontrola.** Patch obsahuje očekávaný otisk původního obsahu.
   Novější ruční změna musí vyvolat konflikt. Kontrola typů a test mají
   konkrétní příkaz, výsledek a vztah ke kontrolovaným vstupům. Samotný
   úspěšný příkaz bez souvislosti se změnou není důkaz kvality.
4. **Výsledek a návrat.** Ukázat agentní diff odděleně od původní práce
   uživatele. Ověření platí jen pro odpovídající stav projektu; relevantní
   změna ho zneplatní. Návrat smí vracet konkrétní agentní změnu, ne odstranit
   libovolné uživatelovy soubory. Bez Gitu tuto roli plní obsahové snapshoty.
5. **Záloha a pravdivost.** Fake adaptér vrací připravené modelové kroky,
   zatímco souborový systém, backend a kontroly pracují skutečně. Neprokazuje
   schopnost živého modelu. R5 musí mít významově shodné živé i fake demo;
   dosavadní referenční R3 demo tuto shodu pro každý R4 úkol nezaručuje.

## Otázky pro osobní přípravu

| Otázka | Co má odpověď vysvětlit |
| --- | --- |
| Proč není hlavní logika v Reactu? | Backend vlastní autoritativní stav, oprávnění a data; renderer je může pouze ovládat přes validované operace. |
| Co když model navrhne neplatný nástroj? | Validace ho odmítne před účinkem a událost zůstane dohledatelná. |
| Co když kontrola selže? | Výsledek se vrátí do smyčky pro případnou opravu; běh se nesmí neprávem vydávat za ověřený. |
| Co když uživatel mezitím změní soubor? | Rozhoduje očekávaný obsah/revize; informace o aktivitě jiné relace tuto kontrolu nenahrazuje. |
| Proč nestačí zabít hlavní proces? | Potomci mohou pokračovat. Windows Job Object řeší jejich vlastnictví a ukončení, ale sám neomezuje přístup k souborům. |
| Co dnes blokuje úplné R4/R5? | Otevřené bezpečnostní a důkazní brány se musí ukázat konkrétně; nesmějí se zakrýt historickým úspěšným balíčkem. |

Před obhajobou doplnit skutečné časy a ukázky z uzamčeného buildu, procvičit
odpovědi bez nápovědy a provést osobní checklist. Tento text tato ověření
nenahrazuje.
