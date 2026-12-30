# Codryn: průvodce psaním dokumentace k první obhajobě

Tento dokument je pracovní osnova a návod pro autora, nikoli hotová školní práce. Vychází z celé loňské dokumentace RehearsalHub, aktuálního kontextu Codrynu, PRD v1.1, architektonických podkladů a vybraných zdrojových souborů. Rozvržení loňské práce bylo navíc prohlédnuto na stranách 14, 20 a 32. Aktualizace z 30. prosince 2026 zohledňuje také rozepsaný dokument `codryndokumentaceotazka.pdf`, zejména strany 10–12. Číslování této osnovy je orientační; vlastní dokument může ponechat členění Návrhy / Realizace / Popis pro uživatele. Doporučený rozsah je odhad, nikoli školní předpis.

**Jak číst rozšířená vysvětlení:** odstavce „Pro pochopení“ jsou učební podklad, ze kterého si vybereš několik vět. Jejich přidáním neroste doporučený rozsah odevzdávané práce. Obecné informace o technologiích ověř v odkazovaných zdrojích; vlastní použití v Codrynu vysvětli podle implementace a zkušenosti. Ukázkové formulace uprav do vlastního stylu a nepřebírej tvrzení o osobním rozhodování či testování, pokud se nestalo.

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

**Pro pochopení:** v rozepsané práci už používáš Claude Code, Antigravity a Codex; tuto trojici není nutné měnit. Odděl popis doložitelných vlastností od osobní zkušenosti. Věta „Při mém používání odpovědi často neodpovídaly zadání“ popisuje tvou zkušenost, zatímco „tento produkt je méně spolehlivý“ zobecňuje a potřebuje srovnávací pokus. „Je to totéž od jiné firmy“ čtenáři rozdíly nevysvětlí. U každého nástroje napiš stručně, co nabízí podle ověřené dokumentace, co jsi používal ty a jaký konkrétní princip tě inspiroval. Formulaci „pouze tento nástroj měl danou funkci“ použij jen s doloženým srovnáním a časovým vymezením.

Stačí dvě až tři relevantní alternativy. Kandidáty k vlastnímu prozkoumání jsou Codex, Claude Code a Cursor; jde o náměty k rešerši, nikoli zde ověřené srovnání jejich současných funkcí. Porovnej stejná kritéria: práce nad lokálním projektem, ovládání, přístup k nástrojům, schvalování akcí, viditelnost změn a ověřování výsledku. Zakonči krátce tím, které principy přebíráš a co chceš řešit vlastním způsobem. Aktuální vlastnosti ověř z oficiálních podkladů a uveď datum přístupu. Vyhni se tvrzení, že Codryn je lepší, pokud nemáš vlastní srovnávací měření.

### 1.2 Princip agenta — asi půl strany

**Pro pochopení:** model, aplikace a nástroje nejsou jeden celek. Model může navrhnout čtení souboru, ale konkrétní funkci spustí Codryn. Orchestrátor řídí pořadí kroků; harness zajišťuje kontrolu a provedení nástroje v povolených mezích. Názvosloví se mezi produkty liší, proto zde vysvětli význam používaný v Codrynu. Kontext chápej jako podklady poskytnuté pro dané volání, nikoli jako automatickou trvalou paměť modelu. Aplikace rozhoduje, co ze staršího rozhovoru znovu předá. Také protiklad „chatbot pouze odpovídá, agent používá nástroje“ je jen úvodní zjednodušení: chatové rozhraní může rovněž zprostředkovávat nástroje. Přesnější je napsat, že se tato práce soustředí na opakovanou práci modelu s nástroji nad projektem. Obecnou cestu žádost → provedení aplikací → výsledek vysvětluje [oficiální průvodce function calling](https://developers.openai.com/api/docs/guides/function-calling).

Vysvětli jazykový model, tedy systém generující odpovědi podle vstupu; kontext, tedy podklady předané modelu; a nástroj, tedy konkrétní schopnost, o jejíž použití může model požádat. Pak jedním odstavcem popiš opakování „model navrhne akci → aplikace ji zkontroluje a provede → výsledek dostane model“. Bez podrobného výkladu trénování neuronových sítí.

### 1.3 Technologie — asi jeden a půl strany

**Pro pochopení:** technologie zastávají různé role. TypeScript je jazyk, React knihovna pro rozhraní, Node.js prostředí pro vykonávání programu, Electron desktopový rámec a SQLite databázový systém. OpenAI API je rozhraní vzdálené služby, zatímco Codex je nástroj použitý při vývoji. Není potřeba každé věnovat stejně dlouhý text. U hlavních technologií obvykle stačí čtyři až šest věcných vět; u drobné pomocné knihovny méně. Čtenář má po odstavci vědět, kterou potřebu projektu daná technologie pokrývá.

Zaměř se na TypeScript, Electron, React, Node.js, SQLite a modelové API, tedy rozhraní pro komunikaci s poskytovatelem modelu. Stručně přidej Git a testovací nástroje. Ujasni, že React tvoří uživatelské rozhraní, zatímco lokální backend vykonává pravidla aplikace. Backend zde neznamená automaticky vzdálený server. Technologie plánované až pro další etapu, například cloudové služby, nepředstavuj jako aktuálně používané součásti prototypu.

### Jak psát a zdrojovat popisy technologií

Úvodní stránka produktu bývá reklamní rozcestník. Jdi do části Documentation / Learn / Handbook / About a hledej konkrétní vlastnost, o které chceš psát. Nemusíš najít odstavec ve stejné podobě, v jaké jej chceš mít v práci. Parafráze znamená vysvětlení vlastními slovy se zachováním významu a odkazem na původní zdroj; tuto cestu doporučuje i [knihovna ČVUT](https://knihovna.cvut.cz/seminare-a-vyuka/jak-psat/jak-citovat?start=2).

Postup pro jeden odstavec:

1. Vyber dvě až tři vlastnosti důležité pro Codryn, například komponenty a aktualizaci zobrazení u Reactu.
2. Najdi je v konkrétní dokumentaci. Mohou být na více stránkách; potom u příslušných vět uveď více zdrojů.
3. Sepiš obecný popis vlastními slovy a připoj odkaz. Ani překlad anglického textu se nestává vlastní informací.
4. V dalším odstavci popiš vlastní použití v projektu a skutečný důvod volby. Dokumentace Reactu nedokládá, proč sis ho zvolil ty.

Odkaz za odstavcem je vhodný, pokud je jasné, že dokládá všechny jeho převzaté informace. Při změně zdroje nebo přechodu k vlastnímu hodnocení odstavce rozděl. Citovat lze tutéž stránku na více místech pod stejným číslem. Není potřeba hledat pokaždé nový zdroj ani dávat odkaz za každou jednotlivou větu. Zdroj ale musí skutečně podporovat celý připsaný obsah. Za vlastní tvrzení o použití v projektu může sloužit jeho popis, ukázka nebo příloha; nemusíš hledat cizí web, který by popisoval tvůj program.

| Technologie | Konkrétní ověřený zdroj | Co z něj můžeš vysvětlit |
| --- | --- | --- |
| TypeScript | [TypeScript for the New Programmer](https://www.typescriptlang.org/docs/handbook/typescript-from-scratch.html), části o statické kontrole a vztahu k JavaScriptu | Doplnění typových informací a hledání určitých chyb před spuštěním. Nezaručuje odhalení všech chyb. |
| Electron | [Process Model](https://www.electronjs.org/docs/latest/tutorial/process-model) | Odlišné role hlavního a vykreslovacího procesu; návaznost na webové technologie. |
| IPC v Electronu | [Inter-Process Communication](https://www.electronjs.org/docs/latest/tutorial/ipc) | Předávání zpráv mezi procesy, vzor požadavek–odpověď a zprostředkování přes preload. |
| React | [Quick Start](https://react.dev/learn), části o komponentách a aktualizaci obrazovky | Skládání rozhraní z komponent, předávání dat a reakce na události. |
| Node.js | [Introduction to Node.js](https://nodejs.org/en/learn/getting-started/introduction-to-nodejs) | Vykonávání JavaScriptu mimo prohlížeč a práce se vstupy a výstupy programu. |
| SQLite | [About SQLite](https://www.sqlite.org/about.html), doplňkově [Appropriate Uses](https://www.sqlite.org/whentouse.html) | Vložená databáze bez samostatného databázového serveru a lokální použití v aplikacích. |
| OpenAI API | [Function calling](https://developers.openai.com/api/docs/guides/function-calling) | Model vrací žádost o nástroj; vlastní funkci provádí aplikace a výsledek vrací modelu. |
| Codex jako vývojový nástroj | [Introducing the Codex app](https://openai.com/index/introducing-the-codex-app/) | Příklad oficiálního popisu práce s agenty, projekty a kontroly změn. Jde o datovaný článek; nedokládá automaticky všechny současné funkce. |

Zdroje byly při rozšíření osnovy otevřené a zkontrolované. Než je vložíš do bibliografie, sám si přečti konkrétní použité pasáže. Tvůj rozepsaný dokument odkazuje na ISO 690. V citačním manažeru vyplň autora nebo odpovědnou organizaci, skutečný název stránky, název webu podle formuláře, dostupné datum vydání či aktualizace, přesnou URL a skutečné datum svého přístupu. Datum vydání neodvozuj z copyrightu v patičce. Chybějící údaje nevymýšlej; způsob jejich vynechání či označení převezmi z používaného stylu. Odkaz ve šabloně vede na starší příručku k vydání 2011; existují také [příklady knihovny ČVUT k vydání 2022](https://knihovna.cvut.cz/seminare-a-vyuka/jak-psat/jak-citovat?catid=12:seminare-a-vyuka&id=399:priklady-citaci-podle-csn-iso-690-4-vyd-2022&view=article). V celé práci dodrž jeden školou používaný způsob.

**Příklad dvou jasně oddělených odstavců:**

> React umožňuje sestavovat uživatelské rozhraní z komponent, které mají vlastní vzhled a logiku. Komponenty lze vkládat do sebe a předávat jim data. Změny stavu umožňují aktualizovat zobrazení při interakci uživatele. *(Zde vlož citaci React Quick Start.)*
>
> V Codrynu React používám pro zobrazení chatů, průběhu úkolu a detailu změn. Umožňuje oddělit tyto oblasti do samostatných komponent. Přístup k projektovým souborům zajišťuje lokální backend prostřednictvím vymezené komunikace s oknem. *(Vlastní popis projektu; případně odkaz na jeho schéma.)*

Tento příklad nepřebírej jako přímý citát dokumentace Reactu: jde o parafrázi a vlastní popis aplikace. AI výklad je pomůcka k pochopení; odborné tvrzení dokládej ověřenou dokumentací.

## 4. Praktická část: konkrétní plán psaní

### 2.1 Cíle a rozsah první verze — 1 strana

**Pro pochopení:** celoroční cíl může být širší než lednová ukázka. Přihlášení, další poskytovatelé nebo více současných relací mohou být součástí plánu, aniž by patřily mezi už ověřené schopnosti první verze. Proto ke každému cíli potřebuješ pozorovatelnou podmínku úspěchu. „Bezpečný agent“ se obtížně hodnotí; „zamítnutý příkaz se nespustí a rozhodnutí je vidět v historii“ je konkrétní. V rozepsaném úvodu označ široký seznam funkcí jako cílovou podobu projektu a zde vymez dosavadní rozsah. Kapitolu PRD můžeš využít právě k tomuto rozlišení: PRD je dokument produktových požadavků, tedy co má aplikace umět, ne potvrzení, že to už umí.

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

**Upřesnění původní osnovy a tvé strany 12:** pět původních položek nebylo pět rovnocenných vrstev. Smíchaly se části kódu, komunikační mechanismus a technologie úložiště. Odpovědnosti jsi popsal převážně správně, ale přehledněji se aplikace člení takto:

| Část | Srozumitelné vysvětlení |
| --- | --- |
| Uživatelské rozhraní | React ve vykreslovacím procesu Electronu: zprávy, průběh, schválení a změny. |
| Desktopová integrace a komunikace | Hlavní proces Electronu spravuje okno a napojení služeb; preload zpřístupňuje omezené rozhraní a IPC přenáší požadavky a výsledky. |
| Lokální backend: aplikační jádro | `backend/core`: pravidla běhu agenta, oprávnění a vyhodnocování výsledků. |
| Lokální backend: infrastruktura | `backend/infrastructure`: konkrétní práce se soubory, procesy, databází a poskytovatelem modelu. SQLite je použitá databázová technologie, nikoli samostatná rovnocenná vrstva kódu. |

**Pro pochopení:** ano, infrastruktura je součást backendu. Jádro říká například „tuto změnu lze za daných podmínek provést“, zatímco infrastruktura zajišťuje konkrétní přístup k souborům a uchování výsledku. Jádro pracuje přes vymezená rozhraní, aby nemuselo přímo znát konkrétní databázový nebo souborový mechanismus. V repozitáři jsou oba adresáře pod `backend`. Neznamená to však dva samostatné servery či dva samostatné procesy. Rozdělení do složek popisuje odpovědnosti kódu; rozdělení hlavní/vykreslovací proces popisuje běh programu. SQLite je knihovna vložená do aplikace, ne další vzdálený server. Ani `shared`, společné typy a validační schémata, není dalším serverem.

Název kapitoly může zůstat **Rozdělení aplikace a komunikace jejích částí**; formálnější možnost je **Architektura aplikace**. „Infrastruktura“ je správné označení, jen ji zanoř pod lokální backend. Pro hlavní kapitolu o vzniku funkcí je srozumitelnější **Realizace aplikace** než Produktizace, která může naznačovat širší přípravu produktu k distribuci.

**Souvislá formulace, ze které můžeš vyjít:**

> Codryn tvoří uživatelské rozhraní, desktopová integrace a lokální backend. Uživatelské rozhraní je vytvořené v Reactu a běží ve vykreslovacím procesu Electronu. Zobrazuje konverzaci, činnost agenta a přehled změn. S hlavním procesem komunikuje prostřednictvím omezeného rozhraní zpřístupněného preload skriptem. Lokální backend je rozdělen na aplikační jádro a infrastrukturu. Jádro řídí zpracování úkolu a pravidla pro použití nástrojů; infrastruktura zajišťuje jejich konkrétní provedení a přístup k souborům, databázi a modelovému API. K ukládání místní historie a stavu aplikace slouží SQLite.

**IPC krátce a na příkladu:** IPC = Inter-Process Communication = komunikace mezi procesy. Proces je spuštěná instance programu s vlastním prostředím. Electron odděluje hlavní proces a proces vykreslující okno. IPC jim umožňuje předávat zprávy. Preload je skript, který oknu zpřístupní vybrané funkce; není to samostatný server ani synonymum IPC. Konkrétní model oddělených prostředí popisuje [Process Model](https://www.electronjs.org/docs/latest/tutorial/process-model) a způsoby předávání zpráv [IPC dokumentace](https://www.electronjs.org/docs/latest/tutorial/ipc).

Příklad v Codrynu: klikneš na odeslání zadání → rozhraní zavolá povolenou funkci z preloadu → IPC přenese požadavek do hlavního procesu → obsluha zkontroluje vstup a předá jej příslušné službě → přijetí a další aktualizace se vracejí do okna. IPC je způsob dopravy; samo nerozhoduje o oprávnění agenta a samo nezaručuje bezpečnost. Tu tvoří mimo jiné omezená nabídka operací a kontrola požadavků. Volání modelového API je jiná komunikace, vedená z backendu k poskytovateli.

**Věta k zapamatování:** Okno požádá, backend rozhodne a vykoná, IPC mezi nimi přenese zprávu.

Uveď důvod rozdělení: okno nemá přímý přístup k souborům a procesům; o provedení akce rozhoduje backend. Model je externí navrhovatel akcí, oprávnění mu nepřiděluje samotný text zadání.

**Obrázek 1:** jednoduché schéma „okno ↔ preload / IPC ↔ hlavní proces a lokální služby“, uvnitř backendu jádro a infrastruktura, vedle databáze, soubory a modelové API. Označ, že jde o logické vztahy; šipka není vždy přechod do jiného procesu. Nezobrazuj desítky souborů. Tok požadavku ke službám také nezaměňuj se směrem importů v kódu: jádro přímo neimportuje infrastrukturní implementace.

**Podklad:** [desktopová architektura](architecture/r3-desktop.md), [hranice R0](architecture/r0-boundaries.md).

#### 2.2.2 Ukládání dat

**Pro pochopení:** projekt je evidovaná pracovní složka, chat je rozhovor nad úkolem a běh je konkrétní zpracování jednoho zadání. Jeden chat může obsahovat více postupných běhů. Zpráva uchovává, co bylo řečeno; událost zaznamenává, co aplikace provedla nebo rozhodla. Změnová sada spojuje související úpravy a ověřovací záznam dokládá kontrolu určitého stavu. Databáze historie není totéž co zdrojové soubory otevřeného projektu. Ty zůstávají v jeho složce. V konceptuálním schématu proto vysvětluj tyto významy, nikoli všechny interní tabulky a sloupce.

Vysvětli vztah **projekt → chat → zprávy a běhy agenta**. Běh agenta je jedno zpracování zadání; během něj vznikají volání nástrojů, události, změny a záznamy kontrol. Uveď, proč historie musí přežít zavření okna a proč starý úspěšný test nemusí platit po další změně souboru.

**Obrázek 2:** zjednodušený datový model s přibližně šesti až osmi pojmy. Označ jej jako konceptuální model, tedy přehled vztahů, nikoli přesný výpis databázových tabulek. API klíč není běžný obsah historie; stručně odkaž na jeho chráněné lokální uložení.

**Podklad:** databázová část [desktopové architektury](architecture/r3-desktop.md), [migrace databáze](../backend/infrastructure/src/persistence/migrations.ts). Není potřeba vysvětlovat všechny migrace.

#### 2.2.3 Návrh pracovní plochy

**Pro pochopení:** návrh pracovní plochy vysvětluje, proč jsou informace rozmístěné daným způsobem. Konverzace slouží k zadání a vysvětlení, aktivita ke sledování akcí a detail změn ke kontrole výsledku. Když se tyto role mísí, uživatel obtížně hledá, co agent skutečně udělal. Neomezuj kapitolu na barvy a zaoblení. Důležité je, co má být vidět během čekání, kde se schvaluje příkaz a jak se člověk vrátí k výsledku staršího běhu. U snímku vyber dva až tři konkrétní důvody rozložení místo popisu každého tlačítka.

Popiš, proč jsou oddělené seznam projektů/chatů, konverzace, průběh a detail změn či kontrol. Vysvětli, podle čeho uživatel pozná běžící úkol, čekání na souhlas, chybu a dokončení. U dokončení rozlišuj, zda byl výsledek také ověřen. Finální podobu rozhraní představ jako další práci, pokud není uzavřená.

**Obrázek 3:** jeden současný snímek pracovní plochy s očíslovanými oblastmi. Existující návrhy použij jen se správným označením; nevydávej dodatečně vytvořený obrázek za původní návrh před vývojem.

### 2.3 Realizace hlavního pracovního postupu — 6 stran celkem

Použij napříč podkapitolami **jediný společný příklad**. Níže zůstává jednoduchý výukový příklad opravy součtu. Novější připravovaná obhajobová cesta používá cenovou kartičku se slevou 10 %; její postup a otevřená omezení jsou v [předváděcím scénáři](defense/o1-rehearsal-runbook.md). Pro školní text si vyber skutečně použitý a vyzkoušený scénář. Tyto dvě ukázky neslučuj do jednoho tvrzení o testování a nevyvozuj z existence připraveného scénáře jeho přijetí.

#### 2.3.1 Otevření projektu a zadání úkolu — asi půl strany

**Pro pochopení:** otevřením projektu určujeme pracovní prostor, nikoli neomezené povolení k celému počítači. Zadání vysvětluje záměr, reference ukazuje na možný podklad a kontext tvoří skutečně vybrané informace předané modelu. Odkaz na složku proto automaticky neznamená odeslání celého jejího obsahu. Založení běhu musí také rozlišit nové zadání od opakovaného doručení téhož požadavku, aby například pomalejší odpověď nevytvořila dvě stejné práce. Pro obhajobu stačí význam tohoto chování, není nutné vypisovat všechny identifikátory.

Napiš, co je projektem: vybraná lokální složka a její metadata. Popiš založení chatu, odeslání zadání a trvalé přijetí požadavku backendem. Zmiň rozpoznání Gitu a možnost práce bez něj. Pro získávání podkladů vysvětli reference na konkrétní soubory a `.codrynignore`, tedy pravidla omezující automatické načítání projektového obsahu.

**Konkrétní příklad:** uživatel zadá „Oprav chybný součet a spusť připravený test.“ Otevření složky samo neznamená odeslání celého projektu modelu.

**Podklad:** [README](../README.md), [desktopová architektura](architecture/r3-desktop.md). Pokročilý výběr kontextu a mapu projektu stačí uvést stručně, pokud je ve své ukázce nepoužiješ.

#### 2.3.2 Řízení agenta a komunikace s modelem — asi jeden a půl strany

**Pro pochopení:** adaptér připomíná překladač dvou formátů: jádro pracuje s jednotným popisem zpráv a nástrojů, poskytovatel má vlastní podobu požadavků a odpovědí. Adaptér řeší převod, ale nedostává tím právo vykonat navrženou akci. Když model požádá o čtení, kontrolovaný nástroj načte obsah a předá jej jako výsledek dalšího kroku. Úkol tak může vyžadovat více volání modelu. Nová zpráva ve stejném chatu zároveň potřebuje vybranou historii, protože poskytovatel nemusí znát předchozí rozhovor automaticky. V Codrynu se staré podklady nemají vydávat za nový stav souborů.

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

**Pro pochopení:** správný tvar žádosti ještě neznamená povolenou akci. Požadavek může obsahovat platně zapsanou cestu mimo projekt nebo příkaz, který uživatel neschválil. Proto rozlišuj validaci, tedy kontrolu struktury a hodnot, autorizaci, tedy rozhodnutí o oprávnění, a vlastní provedení. Například syntakticky platná žádost o test může skončit čekáním na souhlas a po zamítnutí se vůbec nespustí. Výsledek se přesto zapíše, aby bylo zřejmé, proč agent nepokračoval. Upřesňující odpověď o požadovaném chování programu pouze doplní zadání a tento kontrolní postup nenahradí.

Vysvětli, že model soubory sám fyzicky nečte ani nemění. Žádá o použití nástrojů, které provozuje aplikace. Použij malou tabulku: čtení souboru, vyhledávání, úprava textu a spuštění kontroly; ke každému napiš vstup, výsledek a hlavní omezení.

Pak popiš tři výsledky rozhodnutí: povoleno pravidlem, čekání na uživatele, zamítnuto. Akce uvnitř projektu nemusejí všechny vyžadovat ruční potvrzení. U příkazu je důležité kontrolovat program, argumenty, pracovní adresář a časový limit. Celé toto provozní zajištění se v podkladech označuje jako harness.

**Konkrétní situace:** model požádá o test, aplikace zobrazí konkrétní příkaz a při zamítnutí jej neprovede. Upřesňující otázka typu „Kam uložit výsledek?“ není povolením spustit příkaz.

**Obrázek 4:** skutečné čekání na schválení příkazu, bez citlivých údajů. Řízení procesů nepředstavuj jako úplnou izolaci od souborů a sítě; taková vlastnost zde není doložená.

**Podklad:** [harness](../backend/core/src/tools/tool-execution-harness.ts), část o oprávněních v [desktopové architektuře](architecture/r3-desktop.md).

#### 2.3.4 Provádění, zobrazení a vracení změn — asi jedna strana

**Pro pochopení:** změna patří ke konkrétnímu podkladu a konkrétnímu běhu. Zobrazený diff umožňuje člověku porovnat obsah, ale není sám o sobě povolením ani důkazem bezpečného zápisu. U vrácení se musí posuzovat skutečný současný stav. Příklad: agent změní A na B, člověk potom B na C. Slepý návrat na A by zničil C, proto je potřeba novější obsah zachovat a konflikt přiznat. Ochrana platí i ve složce bez Gitu; Git zde není jediný způsob evidence změn. Tyto principy popisují zamýšlené a implementované kontroly, nikoli záruku, že je celý mechanismus už přijatý bez omezení.

Začni problémem: mezi načtením souboru a zápisem agenta může uživatel stejný soubor ručně upravit. Proto se před změnou kontroluje očekávaný obsahový otisk, označovaný jako hash. Jde o krátkou hodnotu odvozenou z obsahu. Při neshodě se starý návrh odmítne namísto přepsání novějšího obsahu.

Popiš uchování podkladů změny a zobrazení rozdílu mezi původní a novou verzí, označované jako diff. Při vracení je znovu potřeba zkontrolovat aktuální stav. Vrácení agentní změny nesmí znamenat bezpodmínečné obnovení celé složky nebo smazání ruční práce. Podrobný postup obnovy při pádu stačí shrnout jedním odstavcem.

**Konkrétní příklad:** agent přečetl verzi A, uživatel vytvořil verzi B, agent se pokusil uložit změnu vypočítanou z A. Očekávaný výsledek je odmítnutí zastaralého zápisu. Uveď jako princip; za vlastní provedený pokus jej označ až po vyzkoušení.

**Obrázek 5:** čitelný výřez přehledu změny opraveného součtu.

**Podklad:** [životní cyklus změny](architecture/r2-change-lifecycle.md), [aplikování úpravy](../backend/core/src/changes/apply-patch.ts), [test vracení](../backend/infrastructure/test/revert-changes.integration.test.ts). Základní kontrola otisku není sama o sobě celý mechanismus bezpečného zápisu; nepopisuj ji jako úplnou záruku proti všem souběhům.

#### 2.3.5 Ověřování výsledků — asi jedna strana

**Pro pochopení:** příkaz se může spustit úspěšně, ale testy mohou selhat; také může proces skončit bez platného testového výstupu. Proto nestačí jakýkoli text „OK“. Backend potřebuje konkrétní výsledek relevantní kontroly a vazbu na kontrolovaný stav. Historický úspěch se nemaže, ale po změně již nemusí opravňovat k aktuálnímu označení „ověřeno“. Kontrola typů, test chování a kontrola vzhledu navíc ověřují různé vlastnosti. V protokolu přesně pojmenuj, která z nich proběhla, a u nepokrytých částí nepředstírej úplné ověření.

Vysvětli rozdíl mezi odpovědí „opraveno“ a skutečně provedeným testem. Backend uchovává výsledek kontroly a jeho vztah ke konkrétnímu stavu projektu. Pozdější relevantní změna může důkaz zneplatnit. Neúspěšný test se může vrátit modelu jako podklad pro další opravu.

Vlož pseudokód B. Popiš úspěšné ověření, neověřený výsledek a zastaralý důkaz. Kontrola typů zjišťuje nesrovnalosti v použití datových typů; test ověřuje vybrané očekávané chování. Ani úspěšný test nezaručuje bezchybnost celého programu.

**Konkrétní příklad:** oprava funkce součtu, spuštění testu a zobrazení skutečného výsledku. Pokud ukazuješ připravený scénář s `sum.mjs`, neprezentuj jej jako důkaz obecné podpory libovolného TypeScript projektu. Pro širší profil dolož zvláštní průchod.

**Podklad:** [podmínka dokončení](../backend/core/src/agent/r2-completion.ts), [její test](../backend/core/test/r2-completion.test.ts), [ověřování projektů v R4](architecture/r4-project-verification.md).

#### 2.3.6 Zobrazení průběhu a obnova stavu — asi jedna strana

**Pro pochopení:** okno je pohled na běh, ne jeho jediná paměť. Když se obnoví jen okno, backend může pokračovat a nové zobrazení si načte uložený stav. Pád celé aplikace je jiný případ: přerušená práce se nemá automaticky opakovat, protože nevíme, zda už například zápis nebo placený požadavek neproběhl. Obnova zobrazení tedy není opakování posledního příkazu. Podobně „odesílám žádost o zastavení“ ještě neznamená „proces skončil“. Uživatelské označení má odpovídat potvrzenému stavu backendu. Na těchto rozdílech můžeš dobře ukázat přínos trvalých událostí.

Napiš, jak se uživatel dozví, že agent pracuje, čeká na schválení nebo skončil chybou. Průběžné předávání odpovědi se označuje jako streamování. Části odpovědi se zobrazují během jejího vzniku.

Vysvětli přínos trvalé historie: po obnově okna se znovu načte stav z backendu. Odliš obnovu okna a restart celé aplikace. Restart nesmí automaticky zopakovat příkaz nebo placené volání modelu. Podrobnosti front, kurzorů a intervalů načítání nejsou pro tuto obhajobu nutné.

Přidej příklad chyby nebo čekání, který jsi skutečně viděl. Případné lokální uchování rozepsané zprávy označ jako koncept zprávy; není to kopie všech referencovaných souborů. Snímek celé plochy z návrhové kapitoly zde znovu nevkládej.

**Podklad:** [desktopová architektura](architecture/r3-desktop.md), [aktuální kontext](../PROJECT_CONTEXT.md), [přehled stavů agenta](design/reviews/2026-12-16-spacing-agent-states.md).

### 2.4 Postup vývoje s využitím Codexu — 1 strana

**Pro pochopení:** vlastní přínos neprokazuje množství ručně napsaných řádků. Prokazuješ, jak jsi vymezil problém, rozhodoval o chování a posuzoval výsledek. Tyto činnosti ale popiš jen v rozsahu, který opravdu odpovídá tvé práci. Pokud Codex navrhl architekturu i implementaci a ty jsi vybíral mezi možnostmi nebo zkoušel ovládání, napiš právě to. U jedné skutečné iterace můžeš doložit původní požadavek, nalezený nedostatek a upravené zadání. Technické vysvětlení převzaté od AI se snaž ověřit ve zdrojích a především pochopit; příprava dokumentace je zároveň příležitost toto porozumění doplnit.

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

Nevydávej kontrolu kódu nebo návrh architektury za osobní činnost, jestli jsi ji neprováděl. Ani citovaný odstavec není potvrzením, že jsi všechny uvedené činnosti už uskutečnil. Rozepsané PDF obsahuje šablonové prohlášení; jeho výslednou podobu přizpůsob skutečným školním pravidlům pro použití AI, která zatím doložená nejsou.

**Podklad:** [PROJECT_CONTEXT](../PROJECT_CONTEXT.md), existující rozhodnutí a vlastní historie práce. Bez potřeby vytvářet dodatečný příběh o manuálním programování.

### 2.5 Testování a dosavadní výsledky — 2 strany

**Pro pochopení:** test je pokus s předem stanoveným očekáváním. Automatický test kontroluje vybrané chování programově, ruční průchod ukazuje, co jsi opravdu pozoroval při ovládání. Oba mají hodnotu, ale neprokazují automaticky stejné věci. Test předem připravené odpovědi ověří mechanismy aplikace, ne schopnosti živého modelu. Úspěch devíti případů a selhání desátého se zapíše jako 9/10, nikoli jako spolehlivá série po vynechání chyby. Zkušební tabulka níže je až do doplnění skutečných výsledků pouze plánem. Počty testů také nenahrazují vysvětlení, co přesně jejich výsledek dokládá.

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

**Aktualizace stavu k 30. prosinci:** původně zmíněná regrese 879/25/4 je historická a nelze ji používat jako současný souhrn. Aktuálnější důkazy mají různé verze aplikace: [úplná regrese 1063/0/4](evals/r5-final-candidate-2026-12-29.md) patří staršímu produktu, zatímco [novější demonstrační série 9/10](evals/r5-current-ten-failed-2026-12-30.md) skončila konfliktem při posledním návratu. Současný kontext také uvádí, že nová instalačka po této sérii nevznikla a R4/R5 nejsou přijaté. Nová diagnostika odmítnutí sama o sobě neprokazuje opravu konfliktu. Jde o převzaté datované důkazy, nikoli testy spuštěné při rozšíření osnovy. Při psaní vyber výsledek odpovídající skutečně předváděné verzi a nepropojuj starší úspěšný test s novějším produktem.

Zakonči stručnou tabulkou splnění cílů z 2.1. Uveď přibližně tři konkrétní zbývající problémy. „Implementováno“ není totéž co „osobně ověřeno“ a „dílčí kontrola prošla“ není totéž co „celá aplikace je stabilní“.

**Obrázek 6:** výsledek skutečné kontroly z téhož průchodu jako přehled změn. Celkem tak stačí přibližně šest vlastních obrázků v praktické části.

### 2.6 Stručný návod k předvedení aplikace — 1 strana

**Pro pochopení:** tento návod píšeš z pohledu člověka, který aplikaci ještě nezná. Předchozí kapitoly vysvětlovaly mechanismy, zde stačí potřebné vybavení, konkrétní vstup a postup ovládání. Uveď, kde se objeví žádost o souhlas, podle čeho pozná výsledek a co má dělat při chybě. Nemusíš znovu vysvětlovat adaptér nebo databázi. Požadavky na spuštění rozliš podle toho, zda jde o připravenou distribuční aplikaci, nebo spouštění ze zdrojového kódu. Záložní režim označ jako záložní režim; díky tomu čtenář správně pozná, co ukázka skutečně ověřuje.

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

**Pro pochopení:** pseudokód vynechává detaily potřebné pro spuštění programu a zachovává rozhodovací princip. Přesto musí odpovídat tomu, co popisuješ. Nesmí například tvrdit, že každá akce vyžaduje ruční souhlas, pokud aplikace některé povoluje pravidlem. U první ukázky vysvětli opakování modelových kroků; u druhé význam konečné podmínky. Není potřeba mechanicky překládat řádky TypeScriptu. Nech v ukázce pouze kroky, které dokážeš ukázat na konkrétním zadání, a omezení zjednodušení pojmenuj v doprovodném textu.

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

**Pro pochopení:** závěr porovnává původní záměr a doložený výsledek k určitému datu. Není reklamním souhrnem všech plánovaných funkcí. Může například ocenit, že vznikl propojený průchod od zadání k testu, a současně přiznat neuzavřenou spolehlivost návratu. Osobní přínos popiš věcně: čemu už rozumíš, jak ses naučil specifikovat chování a co si ještě potřebuješ osvojit. V rozepsané šabloně je závěr zamýšlen jako souvislý text; přehledovou tabulku výsledků proto nech v testovací kapitole a v závěru ji zhodnoť slovně.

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

## 8. Schémata a přiznání použití AI při jejich tvorbě

Pro tuto práci jsou vhodná tři jednoduchá schémata: architektura aplikace, průběh jednoho agentního úkolu a konceptuální vztahy hlavních dat. Lze je později připravit jako ostré vektorové obrázky, tedy grafiku zachovávající kvalitu při zvětšení, a dodat i upravitelný zdroj. Obsah se má odvodit z konkrétního stavu projektu. Vizuálně pěkné schéma, které zamění databázi za samostatný server nebo přeskočí kontrolu oprávnění, by čtenáře mátlo. Schéma nemusí být vytvořené obrazovým generátorem; lze je přesně sestavit z popisků a šipek.

Pro uvedení AI není jedna univerzální formulace závazná pro všechny školy. [Doporučení knihovny ČVUT k AI](https://knihovna.cvut.cz/seminare-a-vyuka/jak-psat/jak-citovat?catid=12:seminare-a-vyuka&id=399:priklady-citaci-podle-csn-iso-690-4-vyd-2022&view=article) navrhuje zaznamenat nástroj, verzi a datum a ideálně uchovat konverzaci. Zde jde o doporučení jiného pracoviště, nikoli pravidlo tvé školy. Prakticky rozlišuj **podklad obsahu** (například vlastní implementace) a **způsob vytvoření grafiky** (například návrh s Codexem).

Příklady popisků podle skutečné účasti:

- Pokud návrh i vykreslení schématu vytvořím já: „Obrázek X – Architektura aplikace Codryn. Zdroj: vlastní implementace; schéma vytvořeno pomocí Codexu (OpenAI), dne [datum], obsah ověřil autor.“ Poslední část použij až po vlastní kontrole.
- Pokud schéma obsahově navrhneš ty a AI pouze převede zadané uzly a vazby do grafiky: „Obrázek X – Průběh zpracování úkolu. Zdroj: autor; grafické zpracování s využitím Codexu (OpenAI), [datum].“
- Pokud přebíráš myšlenky cizího schématu nebo jeho strukturu, uveď navíc skutečný původní zdroj. Použití AI tento odkaz nenahrazuje.

Do přehledu použití AI nebo přílohy ulož zadání, nástroj, známou verzi/model, datum, vzniklý soubor a případné vlastní úpravy. Verzi ani model neodhaduj. Veřejný odkaz na soukromou konverzaci není nutné vytvářet; použij dostupný záznam v příloze. Pokud škola požaduje i bibliografickou položku konkrétního AI výstupu, připrav ji v používaném stylu jako identifikaci konkrétního výstupu a jeho původu, nikoli jen jako odkaz na úvodní stránku nástroje. Přesný formát musí odpovídat školní metodice.

## 9. Konkrétní poznámky k rozepsanému PDF

- **Strana 12, rozdělení aplikace:** použij opravené seskupení výše. Původní seznam v mé osnově nebyl dostatečně přesný; infrastruktura patří do lokálního backendu a SQLite je použitá technologie.
- **Strana 10, princip agenta:** odděl orchestrátor a harness a nepopisuj kontext jako automatickou trvalou paměť. Obecný mechanismus používání nástrojů doplň zdrojem, například oficiálním průvodcem function calling.
- **Strana 7, úvod:** široký seznam schopností představ jako cílovou podobu. První obhajobu vymez zvlášť, aby registrace, více současných relací nebo vzdálené Git operace nebyly automaticky chápané jako už ověřené funkce.
- **Strana 9, rešerše:** osobní zkušenost může zůstat, ale odliš ji od měřeného srovnání. Nahraď formulace „totéž od jiné firmy“ několika konkrétními, doloženými vlastnostmi. Obecné tvrzení o lepších modelech změň na vlastní zkušenost, pokud nemáš srovnávací měření.
- **Strany 3–6 a konec dokumentu:** zůstaly zástupné texty a chyby záložek v obsahu. Jde o rozpracovanou šablonu; před odevzdáním doplň údaje, odstraň její pracovní pokyny a znovu vygeneruj obsah i seznamy. Vysvětlení z této osnovy nenahrazuje školní pravidla autorství a citování.
