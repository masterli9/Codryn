# Codryn: průvodce psaním dokumentace k první obhajobě

Tento dokument je pracovní osnova a návod pro autora, nikoli hotová školní práce. Vychází z celé loňské dokumentace RehearsalHub, aktuálního kontextu Codrynu, PRD v1.1, architektonických podkladů a vybraných zdrojových souborů. Rozvržení loňské práce bylo navíc prohlédnuto na stranách 14, 20 a 32. Školní šablonu ani rozepsaný úvod jsem neměl k dispozici; názvy a formální náležitosti jim přizpůsob. Doporučený rozsah je odhad, nikoli školní předpis.

## 1. Co převzít z loňské práce

RehearsalHub má 38 stran. Úvod až závěr zabírají strany 8–35, tedy 28 stran; praktická část je na stranách 13–34, tedy 22 stran. Obsahuje 11 obrázků a 11 ukázek kódu. Zbytek tvoří úvodní náležitosti, zdroje, seznamy a obsah média.

Z hodnocení 25/25 známe výsledek, ale nemáme posudek, který by určoval důvody udělení bodů. Následující jsou proto konkrétní silné stránky textu, které má smysl zachovat:

| Silná stránka RehearsalHubu | Kde je vidět | Jak ji využít u Codrynu |
| --- | --- | --- |
| Jasný problém, cílový uživatel a měřitelné cíle | Úvod, s. 8 | Navázat na hotový úvod krátkým vymezením cíle první obhajoby. |
| Postup od návrhu k realizaci | Náčrt, databáze a design, s. 13–15 | Ukázat návrh členění aplikace, vztahy hlavních dat a pracovní plochu. |
| Vysvětlení důvodů rozhodnutí | Více kapel na uživatele, s. 18; návrh chatu, s. 19 | Vysvětlit například oddělení okna od přístupu k souborům a podporu složky bez Gitu. |
| Konkrétní problém a jeho řešení | Google přihlášení a doručování emailu, s. 16; historie chatu, s. 19–21 | Rozebrat ochranu před přepsáním novější ruční změny nebo před falešným označením výsledku za ověřený. |
| Ukázky doprovázené výkladem | Historie zpráv, s. 20; výpočet délky setlistu, s. 29 | Dát dva stručné pseudokódy a u každého vysvětlit vstup, rozhodnutí a výsledek. |
| Oddělený výklad realizace a návod pro uživatele | S. 16–30 oproti s. 31–34 | Nejprve vysvětlit princip, až v krátkém návodu popsat ovládání. |

**Hlavní pravidlo pro novou praktickou část: popiš problém, zvolený princip, konkrétní průchod a způsob ověření.** Výčet tříd, souborů a knihoven sám o sobě tento výklad nenahradí.

Co bych z loňského provedení nepřebíral:

- Dlouhé definice datových typů zabírají hodně místa. U Codrynu je užitečnější vysvětlit dvě klíčová rozhodnutí krátkým pseudokódem.
- Velké schéma celé databáze jako na s. 14 je v běžném tisku obtížně čitelné. Použij zjednodušený pohled na hlavní vztahy; úplný model případně do přílohy.
- Na s. 25 zůstal popis budoucího napojení setlistů, přestože pozdější kapitola popisuje jejich realizaci. Před odevzdáním sjednoť čas a stav všech kapitol k jednomu datu.
- U výpisů jako na s. 20 dej přednost kratší ukázce s výrazným kontrastem a komentářem. Samostatná stránka téměř vyplněná kódem pro tuto obhajobu není potřeba.

## 2. Doporučený rozsah a obsah

O třetinu kratší než 38 stran znamená přibližně 25–26 stran. Navrhuji cíl **26 stran celkem**, s tolerancí podle školní šablony. Samotný text od úvodu po závěr by měl přibližně 18 stran oproti loňským 28. Pokud šablona vyžaduje více formálních stran, nekracuj kvůli tomu důležitý výklad praktické části.

| Část | Orientační počet stran |
| --- | ---: |
| Titulní strana, prohlášení, případné poděkování, anotace, obsah | 5 |
| Úvod — již máš napsaný | 1 |
| 1 Teoretická část | 3 |
| 2 Praktická část | 13 |
| Závěr k první obhajobě | 1 |
| Zdroje, seznam obrázků a pseudokódů, případný obsah média | 3 |
| **Celkem** | **26** |

Rozsah kapitol používej jako rozpočet, ne jako požadavek vyplnit každou stránku. Pseudokódy i obrázky jsou v něm již zahrnuté.

### Obsah vhodný do školní šablony

```text
Úvod

1 Teoretická část
  1.1 Rešerše existujících řešení
  1.2 Princip programovacího AI agenta
  1.3 Použité technologie

2 Praktická část
  2.1 Cíle a rozsah první verze
  2.2 Návrh aplikace
    2.2.1 Rozdělení aplikace a komunikace jejích částí
    2.2.2 Ukládání dat
    2.2.3 Návrh pracovní plochy
  2.3 Realizace hlavního pracovního postupu
    2.3.1 Otevření projektu a zadání úkolu
    2.3.2 Řízení agenta a komunikace s modelem
    2.3.3 Nástroje a kontrola oprávnění
    2.3.4 Provádění, zobrazení a vracení změn
    2.3.5 Ověřování výsledků
    2.3.6 Zobrazení průběhu a obnova stavu
  2.4 Postup vývoje s využitím Codexu
  2.5 Testování a dosavadní výsledky
  2.6 Stručný návod k předvedení aplikace

Závěr
Seznam použitých zdrojů
Seznam obrázků
Seznam pseudokódů
Obsah média / přílohy podle šablony
```

## 3. Teoretická část: pouze potřebný základ

Na teorii počítej přibližně tři strany. Technologii vždy popiš pomocí tří otázek: Co to je? K čemu slouží v Codrynu? Proč se pro tento účel hodí? Neopakuj tutéž obecnou definici v praktické části.

### 1.1 Rešerše — asi jedna strana

Stačí dvě až tři relevantní alternativy. Kandidáty k vlastnímu prozkoumání jsou Codex, Claude Code a Cursor; jde o náměty k rešerši, nikoli zde ověřené srovnání jejich současných funkcí. Porovnej stejná kritéria: práce nad lokálním projektem, ovládání, přístup k nástrojům, schvalování akcí, viditelnost změn a ověřování výsledku. Zakonči krátce tím, které principy přebíráš a co chceš řešit vlastním způsobem. Aktuální vlastnosti ověř z oficiálních podkladů a uveď datum přístupu. Vyhni se tvrzení, že Codryn je lepší, pokud nemáš vlastní srovnávací měření.

### 1.2 Princip agenta — asi půl strany

Vysvětli jazykový model, tedy systém generující odpovědi podle vstupu; kontext, tedy podklady předané modelu; a nástroj, tedy konkrétní schopnost, o jejíž použití může model požádat. Pak jedním odstavcem popiš opakování „model navrhne akci → aplikace ji zkontroluje a provede → výsledek dostane model“. Bez podrobného výkladu trénování neuronových sítí.

### 1.3 Technologie — asi jeden a půl strany

Zaměř se na TypeScript, Electron, React, Node.js, SQLite a modelové API, tedy rozhraní pro komunikaci s poskytovatelem modelu. Stručně přidej Git a testovací nástroje. Ujasni, že React tvoří uživatelské rozhraní, zatímco lokální backend vykonává pravidla aplikace. Backend zde neznamená automaticky vzdálený server. Technologie plánované až pro další etapu, například cloudové služby, nepředstavuj jako aktuálně používané součásti prototypu.

## 4. Praktická část: konkrétní plán psaní

### 2.1 Cíle a rozsah první verze — 1 strana

**Účel:** čtenář musí poznat, co má být k první obhajobě předvedeno a jak bude úspěch posuzován.

Napiš:

- Pro koho je aktuální prototyp určen a jaký malý úkol má zvládnout.
- Hlavní cestu: otevření složky → zadání → získání podkladů → úprava → kontrola → zobrazení výsledku → případné vrácení.
- Jaká omezení ukázky vědomě volíš: Windows 11, malý kontrolovaný projekt, podporované typy souborů a kontrol.
- Co je další plán, co je implementováno a co jsi osobně ověřil. Tyto stavy neslučuj.

Přidej tabulku se sloupci **cíl / kritérium úspěchu / stav k datu / důkaz nebo omezení**. Vyber přibližně šest cílů. Například u vrácení změn je kritériem obnovení agentem upraveného souboru při zachování novější ruční práce. Jestli danou variantu nemáš ověřenou, napiš to do stavu.

**Podklad:** [PRD v1.1](../PRD_v1.1.md), zejména vymezení první obhajoby; [aktuální README](../README.md). PRD říká, co má produkt umět, nikoli co už funguje.

### 2.2 Návrh aplikace — 2 strany celkem

#### 2.2.1 Rozdělení aplikace a komunikace jejích částí

**Účel:** vysvětlit hlavní odpovědnosti bez znalosti jednotlivých tříd.

Popiš následující části a ke každé přidej jednu konkrétní odpovědnost:

| Část | Srozumitelné vysvětlení |
| --- | --- |
| Uživatelské rozhraní v Reactu | Zobrazí zprávu, průběh, schválení a změny. |
| Omezený komunikační most Electronu | Předává pouze vymezené a kontrolované požadavky mezi oknem a hlavním procesem; tato komunikace se označuje IPC. |
| Aplikační jádro | Řídí běh agenta, oprávnění a význam výsledků. |
| Infrastruktura | Zajišťuje skutečné čtení a zápis souborů, procesy, databázi a spojení s modelem. |
| SQLite | Uchovává místní historii a stav potřebný pro opětovné zobrazení a obnovu. |

Uveď důvod rozdělení: okno nemá přímý přístup k souborům a procesům; o provedení akce rozhoduje backend. Model je externí navrhovatel akcí, oprávnění mu nepřiděluje samotný text zadání.

**Obrázek 1:** jednoduché schéma „okno → komunikační most → jádro → infrastruktura“, s odbočkami k souborům, databázi a API modelu. Šipky rozlišují požadavek a výsledek. Nezobrazuj desítky souborů.

**Podklad:** [desktopová architektura](architecture/r3-desktop.md), [hranice R0](architecture/r0-boundaries.md).

#### 2.2.2 Ukládání dat

Vysvětli vztah **projekt → chat → zprávy a běhy agenta**. Běh agenta je jedno zpracování zadání; během něj vznikají volání nástrojů, události, změny a záznamy kontrol. Uveď, proč historie musí přežít zavření okna a proč starý úspěšný test nemusí platit po další změně souboru.

**Obrázek 2:** zjednodušený datový model s přibližně šesti až osmi pojmy. Označ jej jako konceptuální model, tedy přehled vztahů, nikoli přesný výpis databázových tabulek. API klíč není běžný obsah historie; stručně odkaž na jeho chráněné lokální uložení.

**Podklad:** databázová část [desktopové architektury](architecture/r3-desktop.md), [migrace databáze](../backend/infrastructure/src/persistence/migrations.ts). Není potřeba vysvětlovat všechny migrace.

#### 2.2.3 Návrh pracovní plochy

Popiš, proč jsou oddělené seznam projektů/chatů, konverzace, průběh a detail změn či kontrol. Vysvětli, podle čeho uživatel pozná běžící úkol, čekání na souhlas, chybu a dokončení. U dokončení rozlišuj, zda byl výsledek také ověřen. Finální podobu rozhraní představ jako další práci, pokud není uzavřená.

**Obrázek 3:** jeden současný snímek pracovní plochy s očíslovanými oblastmi. Existující návrhy použij jen se správným označením; nevydávej dodatečně vytvořený obrázek za původní návrh před vývojem.

### 2.3 Realizace hlavního pracovního postupu — 6 stran celkem

Použij napříč podkapitolami **jediný společný příklad**: opravu chybného součtu v připraveném malém projektu. Je to méně efektní než generování celé aplikace, ale dobře na něm ukážeš všechny důležité principy. Aktuální demonstrační režim pro tento scénář popisuje README. Jiný příklad můžeš zvolit, až jej skutečně projdeš.

#### 2.3.1 Otevření projektu a zadání úkolu — asi půl strany

Napiš, co je projektem: vybraná lokální složka a její metadata. Popiš založení chatu, odeslání zadání a trvalé přijetí požadavku backendem. Zmiň rozpoznání Gitu a možnost práce bez něj. Pro získávání podkladů vysvětli reference na konkrétní soubory a `.codrynignore`, tedy pravidla omezující automatické načítání projektového obsahu.

**Konkrétní příklad:** uživatel zadá „Oprav chybný součet a spusť připravený test.“ Otevření složky samo neznamená odeslání celého projektu modelu.

**Podklad:** [README](../README.md), [desktopová architektura](architecture/r3-desktop.md). Pokročilý výběr kontextu a mapu projektu stačí uvést stručně, pokud je ve své ukázce nepoužiješ.

#### 2.3.2 Řízení agenta a komunikace s modelem — asi jeden a půl strany

Toto je hlavní vysvětlení toho, co jsi vytvořil. Napiš v tomto pořadí:

1. Backend připraví zadání a vybrané podklady.
2. Překladová vrstva, označovaná jako adaptér, převádí interní požadavek do formátu konkrétního poskytovatele modelu.
3. Model může vrátit text nebo strukturovanou žádost o nástroj, například čtení souboru.
4. Aplikace požadavek zkontroluje, podle oprávnění jej provede a modelu předá výsledek.
5. Cyklus pokračuje až do konečné odpovědi, chyby, zastavení nebo dosažení limitu kroků.
6. Úspěch modelové odpovědi a ověření změny jsou různé věci.

Vlož pseudokód A níže. Vysvětli, že limit kroků brání neomezenému opakování, ale není zárukou maximální ceny.

Na závěr odliš dvě situace: skutečný model odpovědi generuje přes API; demonstrační model má odpovědi předem připravené. V demonstračním režimu přesto probíhá skutečná práce se soubory a testy. To je užitečné pro opakovatelnost, nikoli důkaz schopnosti živého modelu.

**Podklad:** [agentní smyčka](../backend/core/src/agent/run-agent-loop.ts), [kontrakt modelové vrstvy](architecture/r2-provider-contract.md), [návaznost chatu](architecture/r4-chat-continuity.md). Ze zdroje potřebuješ pochopit tok, ne každý chybový kód.

#### 2.3.3 Nástroje a kontrola oprávnění — asi jedna strana

Vysvětli, že model soubory sám fyzicky nečte ani nemění. Žádá o použití nástrojů, které provozuje aplikace. Použij malou tabulku: čtení souboru, vyhledávání, úprava textu a spuštění kontroly; ke každému napiš vstup, výsledek a hlavní omezení.

Pak popiš tři výsledky rozhodnutí: povoleno pravidlem, čekání na uživatele, zamítnuto. Akce uvnitř projektu nemusejí všechny vyžadovat ruční potvrzení. U příkazu je důležité kontrolovat program, argumenty, pracovní adresář a časový limit. Celé toto provozní zajištění se v podkladech označuje jako harness.

**Konkrétní situace:** model požádá o test, aplikace zobrazí konkrétní příkaz a při zamítnutí jej neprovede. Upřesňující otázka typu „Kam uložit výsledek?“ není povolením spustit příkaz.

**Obrázek 4:** skutečné čekání na schválení příkazu, bez citlivých údajů. Řízení procesů nepředstavuj jako úplnou izolaci od souborů a sítě; taková vlastnost zde není doložená.

**Podklad:** [harness](../backend/core/src/tools/tool-execution-harness.ts), část o oprávněních v [desktopové architektuře](architecture/r3-desktop.md).

#### 2.3.4 Provádění, zobrazení a vracení změn — asi jedna strana

Začni problémem: mezi načtením souboru a zápisem agenta může uživatel stejný soubor ručně upravit. Proto se před změnou kontroluje očekávaný obsahový otisk, označovaný jako hash. Jde o krátkou hodnotu odvozenou z obsahu. Při neshodě se starý návrh odmítne namísto přepsání novějšího obsahu.

Popiš uchování podkladů změny a zobrazení rozdílu mezi původní a novou verzí, označované jako diff. Při vracení je znovu potřeba zkontrolovat aktuální stav. Vrácení agentní změny nesmí znamenat bezpodmínečné obnovení celé složky nebo smazání ruční práce. Podrobný postup obnovy při pádu stačí shrnout jedním odstavcem.

**Konkrétní příklad:** agent přečetl verzi A, uživatel vytvořil verzi B, agent se pokusil uložit změnu vypočítanou z A. Očekávaný výsledek je odmítnutí zastaralého zápisu. Uveď jako princip; za vlastní provedený pokus jej označ až po vyzkoušení.

**Obrázek 5:** čitelný výřez přehledu změny opraveného součtu.

**Podklad:** [životní cyklus změny](architecture/r2-change-lifecycle.md), [aplikování úpravy](../backend/core/src/changes/apply-patch.ts), [test vracení](../backend/infrastructure/test/revert-changes.integration.test.ts). Základní kontrola otisku není sama o sobě celý mechanismus bezpečného zápisu; nepopisuj ji jako úplnou záruku proti všem souběhům.

#### 2.3.5 Ověřování výsledků — asi jedna strana

Vysvětli rozdíl mezi odpovědí „opraveno“ a skutečně provedeným testem. Backend uchovává výsledek kontroly a jeho vztah ke konkrétnímu stavu projektu. Pozdější relevantní změna může důkaz zneplatnit. Neúspěšný test se může vrátit modelu jako podklad pro další opravu.

Vlož pseudokód B. Popiš úspěšné ověření, neověřený výsledek a zastaralý důkaz. Kontrola typů zjišťuje nesrovnalosti v použití datových typů; test ověřuje vybrané očekávané chování. Ani úspěšný test nezaručuje bezchybnost celého programu.

**Konkrétní příklad:** oprava funkce součtu, spuštění testu a zobrazení skutečného výsledku. Pokud ukazuješ připravený scénář s `sum.mjs`, neprezentuj jej jako důkaz obecné podpory libovolného TypeScript projektu. Pro širší profil dolož zvláštní průchod.

**Podklad:** [podmínka dokončení](../backend/core/src/agent/r2-completion.ts), [její test](../backend/core/test/r2-completion.test.ts), [ověřování projektů v R4](architecture/r4-project-verification.md).

#### 2.3.6 Zobrazení průběhu a obnova stavu — asi jedna strana

Napiš, jak se uživatel dozví, že agent pracuje, čeká na schválení nebo skončil chybou. Průběžné předávání odpovědi se označuje jako streamování. Části odpovědi se zobrazují během jejího vzniku.

Vysvětli přínos trvalé historie: po obnově okna se znovu načte stav z backendu. Odliš obnovu okna a restart celé aplikace. Restart nesmí automaticky zopakovat příkaz nebo placené volání modelu. Podrobnosti front, kurzorů a intervalů načítání nejsou pro tuto obhajobu nutné.

Přidej příklad chyby nebo čekání, který jsi skutečně viděl. Případné lokální uchování rozepsané zprávy označ jako koncept zprávy; není to kopie všech referencovaných souborů. Snímek celé plochy z návrhové kapitoly zde znovu nevkládej.

**Podklad:** [desktopová architektura](architecture/r3-desktop.md), [aktuální kontext](../PROJECT_CONTEXT.md), [přehled stavů agenta](design/reviews/2026-12-16-spacing-agent-states.md).

### 2.4 Postup vývoje s využitím Codexu — 1 strana

Tato kapitola má vysvětlit skutečný způsob vzniku projektu. Codex jako vývojový nástroj a model připojený uvnitř aplikace Codryn jsou dvě různé role; jasně je rozliš.

Popiš jeden reálný vývojový cyklus:

1. Jaký požadavek jsi zadal a jak jsi určil očekávané chování.
2. Jaké řešení nebo úpravu navrhl Codex.
3. Co jsi sám zkusil v aplikaci a co ověřily pouze automatické kontroly.
4. Jaký problém nebo nedostatek se objevil.
5. Jak jsi upřesnil zadání a jaký byl výsledek další iterace.

Vyber například skutečnou změnu pracovní plochy nebo požadavek na zachování rozepsané zprávy, pokud si průběh pamatuješ. Pomohou datované záznamy v kontextu a historii. Nepřepisuj celý rozhovor. Jedna konkrétní ukázka má větší hodnotu než obecný popis zadávání pokynů.

Možná formulace, **kterou uprav podle skutečnosti**:

> Při vývoji jsem využíval Codex jako hlavní nástroj pro tvorbu a úpravy zdrojového kódu. Vlastní práce se soustředila na vymezení požadavků, zadávání úkolů, rozhodování o chování aplikace a zkoušení výsledného ovládání. Většinu implementace vytvořil Codex. Automatické kontroly a jejich záznamy odlišuji od částí, které jsem osobně vyzkoušel. Pro dokumentaci rozebírám hlavní pracovní postup a jeho rozhodovací pravidla pomocí zjednodušených pseudokódů.

Nevydávej kontrolu kódu nebo návrh architektury za osobní činnost, jestli jsi ji neprováděl. Ani citovaný odstavec není potvrzením, že jsi všechny uvedené činnosti už uskutečnil. Shodu prohlášení v šabloně s použitím AI řeš podle skutečných školních pravidel; tuto šablonu ani tato pravidla zde nemáme.

**Podklad:** [PROJECT_CONTEXT](../PROJECT_CONTEXT.md), existující rozhodnutí a vlastní historie práce. Bez potřeby vytvářet dodatečný příběh o manuálním programování.

### 2.5 Testování a dosavadní výsledky — 2 strany

První stranu věnuj vlastnímu srozumitelnému pokusu. Druhou souhrnu automatických kontrol, omezení a stavu cílů.

Připrav protokol přibližně těchto scénářů. **Tabulka obsahuje plán a očekávání, nikoli naměřené výsledky.**

| Scénář | Co uděláš | Co očekáváš |
| --- | --- | --- |
| Oprava chyby | Otevřeš připravený projekt a zadáš opravu součtu. | Změní se zamýšlený soubor, kontrola má viditelný skutečný výsledek. |
| Zamítnutí příkazu | U žádosti o test zvolíš zamítnutí. | Příkaz se neprovede a zamítnutí je viditelné. |
| Zastaralý návrh | V kontrolovaném pokusu připravíš ruční změnu mezi čtením a zápisem. | Starý návrh novější obsah nepřepíše. |
| Vrácení změny | Po kontrole změn potvrdíš návrat. | Vrátí se odpovídající agentní změna; případný konflikt se nezamlčí. |
| Obnovení okna | Obnovíš okno s uloženou historií. | Stav se načte bez opakovaného provedení akcí. |
| Projekt bez Gitu | Zopakuješ podporovanou základní cestu mimo repozitář. | Práce se soubory, přehled a vlastní návrat nejsou podmíněné Gitem. |

Pro zastaralý zápis nemusí být snadné trefit přesný okamžik v okně; můžeš místo vlastního ručního pokusu popsat existující automatický test a uvést tento rozdíl. Nic kvůli demonstraci záměrně nezkoušej nad jedinou kopií důležitého projektu.

Ke skutečnému pokusu zapisuj **datum, verzi aplikace nebo identifikátor změny v Gitu, režim modelu, vstup, očekávání, skutečný výsledek a omezení**. Identifikátor změny, nazývaný commit, umožňuje určit, který stav kódu byl zkoušen. U živého modelu eviduj také model, počet pokusů a podmínky; jeden úspěch nevydávej za obecnou spolehlivost.

V krátkém odstavci vysvětli automatické kontroly: testy vybraného chování, kontrolu typů, lint neboli kontrolu pravidel zápisu kódu a kontrolu povolených závislostí mezi částmi aplikace. Seznam nástrojů není výsledek testování.

**Důležité pro aktuální stav:** [akceptace R4](r4-acceptance.md) uvádí neúspěšnou úplnou sadu 879 úspěšných / 25 neúspěšných / 4 přeskočené testy a další omezení. Cílené pozdější úspěchy ji nenahrazují. Jde o historické výsledky konkrétního zdrojového stavu, nikoli o kontroly spuštěné při tvorbě této osnovy. Čísla do školní dokumentace převezmi jen s datem, verzí a omezením; ideálně použij nový záznam pro skutečně předváděnou verzi.

Zakonči stručnou tabulkou splnění cílů z 2.1. Uveď přibližně tři konkrétní zbývající problémy. „Implementováno“ není totéž co „osobně ověřeno“ a „dílčí kontrola prošla“ není totéž co „celá aplikace je stabilní“.

**Obrázek 6:** výsledek skutečné kontroly z téhož průchodu jako přehled změn. Celkem tak stačí přibližně šest vlastních obrázků v praktické části.

### 2.6 Stručný návod k předvedení aplikace — 1 strana

Čtenář má po přečtení zvládnout stejný malý scénář jako ty. Uveď:

1. Předpoklady a přesnou cestu spuštění používané verze. Pokud předáváš distribuční složku, nepopisuj ji jako hotový instalátor.
2. Připravenou kopii ukázkového projektu a zapnutí jasně označeného demonstračního režimu.
3. Otevření projektu a založení chatu.
4. Přesné zadání opravy.
5. Kontrolu a schválení konkrétního příkazu.
6. Zobrazení výsledku testu a přehledu změn.
7. Potvrzené vrácení změny a kontrolu výsledku.

Pokud budeš ukazovat živý model, vysvětli vlastní API klíč, možný náklad a souhlas s přenosem projektových dat. Pro případ výpadku měj připravený a přiznaný demonstrační průchod nebo záznam. Návod přizpůsob tomu, co skutečně předáváš; nepřebírej neověřený návod k instalaci.

## 5. Dva pseudokódy vhodné přímo do dokumentace

Pseudokód je slovní zápis algoritmu, který vysvětluje rozhodování bez syntaxe konkrétního programovacího jazyka. Obě ukázky jsou **didaktická zjednodušení**. Nenahrazují úplný popis implementace a jejich názvy nemusí odpovídat názvům funkcí.

### Pseudokód A: zpracování zadání agentem

Patří do 2.3.2. Vychází z `RunAgentLoop`; shrnuje základní cestu, ne všechny stavy při chybě nebo obnově.

```text
ulož přijaté zadání a založ běh
opakuj nejvýše do limitu kroků:
    pokud uživatel požádal o zastavení: ukonči běh
    připrav povolené podklady a dosavadní výsledky
    vyžádej další odpověď modelu
    pokud model žádá nástroj:
        zkontroluj vstup a oprávnění; případně vyčkej na uživatele
        při povolení proveď nástroj, jinak vytvoř výsledek odmítnutí
        ulož výsledek a předej jej modelu pro další krok
    jinak:
        vyhodnoť skutečné změny a platnost jejich ověření
        ulož konečný stav a odpověď; ukonči běh
při chybě nebo dosažení limitu ulož odpovídající ukončení
```

Pod ukázkou vysvětli tři věci: model navrhuje, aplikace rozhoduje o provedení; zamítnutí je také výsledek; konečný stav nevychází pouze z tvrzení modelu.

### Pseudokód B: podmínka ověřeného dokončení změny

Patří do 2.3.5. Vychází z krátké skutečné funkce `canComplete`. Vstupem je již backendem zjištěný stav; ukázka sama nespouští test a neurčuje jeho relevanci.

```text
lze_označit_změnu_za_ověřeně_dokončenou(stav):
    pokud neexistuje provedená změna: vrať NE
    pokud ověření není platné pro aktuální stav: vrať NE
    pokud je nutná obnova nedokončené operace: vrať NE
    pokud ještě čeká nedokončená akce: vrať NE
    vrať ANO
```

Vysvětli na příkladu: test prošel, ale uživatel poté změnil relevantní soubor. Historický výsledek existuje, avšak už nedokládá současný stav. Dále zdůrazni, že jde o dokončení úkolu měnícího kód; samotné čtení a vysvětlení projektu nemusí žádnou změnu vytvořit a řídí se jinou cestou dokončení.

**Třetí pseudokód není potřeba.** Ochranu očekávaným otiskem vysvětli příkladem verzí A a B v běžném textu. Pokud ukázku neumíš vlastními slovy projít, nejprve ji zjednoduš a vysvětli si ji, teprve potom ji vlož do práce.

## 6. Jak proměnit body osnovy v vlastní text

Pro každou důležitou funkci napiš tři až čtyři krátké odstavce:

1. **Potřeba:** co má uživatel zvládnout nebo jaký problém hrozí.
2. **Řešení:** která část aplikace za to odpovídá a jaký princip používá.
3. **Příklad:** co přesně proběhne v jednom konkrétním případě.
4. **Důkaz a hranice:** co bylo vyzkoušeno, s jakým výsledkem a co zůstává omezené.

Následující odstavec je vzor výkladu principu, nikoli tvrzení o provedeném osobním testu:

> Při práci agenta může uživatel stejný soubor zároveň upravit ručně. Návrh vytvořený podle starší verze by proto mohl přepsat novější obsah. Codryn při úpravě používá očekávaný obsahový otisk a ověřuje jej vůči aktuálnímu souboru. Pokud se obsah neshoduje, zastaralý návrh se odmítne. Například po ruční změně verze A na verzi B už nelze bez další kontroly použít úpravu připravenou pro A. Tento postup je součástí ochrany zápisů; samotný otisk nevysvětluje celý mechanismus obnovy nebo souběžných operací.

Pak doplň skutečný test či jeho přesný odkaz. Tím vznikne technicky konkrétní text bez potřeby opisovat implementaci.

### Pět témat, kterým musíš před obhajobou rozumět

- Cesta zprávy z okna do backendu a důvod, proč okno přímo neovládá soubory.
- Rozdíl mezi odpovědí modelu, žádostí o nástroj a skutečným provedením nástroje.
- Povolení, zamítnutí a čekání na souhlas, včetně rozdílu oproti upřesňující otázce.
- Rozdíl mezi provedenou změnou, úspěšným testem a stále platným ověřením.
- Vrácení změny a situace, kdy je bezpečnější návrat odmítnout.

U každého tématu si zkus odpovědět bez čtení dokumentace: Co je vstup? Kdo rozhoduje? Co se může pokazit? Co uvidí uživatel? Jak to doložím? Není nutné znát celý repozitář, ale u těchto principů už samotná znalost ovládání nestačí.

### Doporučené pořadí psaní

1. Nejprve vlastními slovy popiš jeden skutečně vyzkoušený průchod aplikací.
2. Doplň 2.1 a tabulku cílů, aby bylo jasné, co průchod dokazuje.
3. Rozděl popis průchodu do podkapitol 2.3 a doplň dva pseudokódy.
4. Přidej návrhové schéma, datový přehled a vybrané snímky.
5. Sepiš skutečný postup vývoje s Codexem.
6. Doplň protokol testování a omezení, poté krátký uživatelský návod.
7. Teprve podle potřeb vysvětlení doplň teorii a krátkou rešerši.
8. Nakonec napiš anotaci a závěr a zkontroluj návaznost na svůj úvod.

## 7. Závěr k první obhajobě a kontrola před odevzdáním

Závěr má odpovědět: Co se dosud podařilo vytvořit? Co to prokazatelně zvládá? Co ses naučil? Co zbývá do finální obhajoby? Vrať se k cílům úvodu a kapitoly 2.1. Nepoužívej loňskou formulaci o dokončeném celoročním vývoji. Pokud část cíle chybí nebo je pouze rozpracovaná, pojmenuj ji a uveď další krok.

Před odevzdáním ověř:

- Každý snímek je čitelný, má popisek, zdroj a vysvětlení v textu. Návrh a skutečná aplikace jsou označené rozdílně.
- Pseudokódy jsou označené jako zjednodušení a každý dokážeš vysvětlit na příkladu.
- Popis vývoje s AI odpovídá skutečnosti; osobní a automatické ověření se nezaměňují.
- Testovací výsledky patří ke konkrétnímu datu a verzi, neúspěšné nebo přeskočené pokusy nezmizely ze souhrnu.
- Pojmy jsou při prvním použití vysvětlené. Nezůstaly v textu nepotřebné interní zkratky R0–R5 nebo ID produktových požadavků.
- Zdroje použité pro teorii a rešerši jsou citované podle školy; u vlastních schémat odvozených z AI návrhu je vznik popsaný pravdivě.
- Stav funkcí je ve všech kapitolách sjednocený. Budoucí plán není napsaný jako hotová funkce.
- Návod odpovídá skutečně předávané podobě aplikace. Obrázky ani ukázky neobsahují klíče a soukromé údaje.
- Dodržel jsi šablonu, aktualizoval obsah i seznamy a dokument prohlédl po exportu do PDF.

Nemáme současnou hodnoticí rubriku ani posudek k loňské práci, proto nelze slíbit dalších 25 bodů. Navržený postup zachovává konkrétní vysvětlování rozhodnutí z loňského textu a přizpůsobuje jeho hloubku první obhajobě a skutečnému způsobu vývoje Codrynu.
