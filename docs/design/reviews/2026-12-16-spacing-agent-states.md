# Odsazení a stavy agenta — 16. prosince 2026

## Rozsah a zadání

Navazující úprava hlavní pracovní plochy na větvi `codex/desktop-ui-refinement`, nikoli nový redesign. Prosincový bod v `output/docx/Zadavaci_list_Codryn_Zdvorak_Andrej_4ITB.docx` požaduje stavy „pracuje, čeká, skončil nebo chyba“. PRD v1.1 FR-DESK-08 navíc rozlišuje čekání na model/uživatele, nástroj, ověřování, přerušení a selhání.

Použit Impeccable, postup layout a craft floor; dvě izolované zdrojové analýzy bez změn souborů. Automatický `detect --json --scope layout` nebyl dostupný: launcher nenašel engine 0.1.42 a nemohl vytvořit jeho adresář. Nejde o úspěšný automatický audit a instalace se neopakovala.

## Zjištění z komponent, stylů a testů

- Mapa měla pouze horní margin; následující Lokální Git neměl zaručenou mezeru. Projektová navigace nyní používá společný gap 8 px.
- Archiv navazoval těsně na seznam chatů. Navigace má mezeru 8 px a dolní skupina nástrojů gap 4 px.
- Záhlaví, záložky a obsah detailu měly tři různé osy. Oznámení mimo sekce navíc začínala pouhé 4 px od okraje. Nyní sdílejí levé odsazení 16 px; scrollbar zůstává uvnitř obrysu.
- Tlačítka návratu změn a dvojice Git akcí spoléhaly na inline rozložení nebo jednotlivé marginy. Mají společné flex skupiny s mezerou 8 px a zalamováním.
- Popisek limitu kroků přidával 12 px pod polem, ale ukládací tlačítko nikoli. Spodní hrany jsou sjednocené. V dialozích se také zmenšilo násobení marginů sekcí a nadpisů.
- Patě zadávacího pole chybělo zalamování. Nyní se skupiny ovládacích prvků mohou rozdělit do řádků.

## Stav agenta

Společná komponenta zobrazuje textový stav v záhlaví a barevnou ikonu v každém tlačítku chatu: modrá práce, jantarové čekání, zelené dokončení, červená chyba. Přidává názvy, vlastní SVG ikony a podrobnější fázi v záhlaví. Zastavení a přerušení mají vlastní význam; nedostupná aktuální data se nesmí vydávat za potvrzené dokončení. „Skončil“ netvrdí úspěšné ověření výsledku.

Backend vrací validovaný souhrn posledního či aktivního běhu v existující operaci `chat.list`, ze stejných tabulek a stejným pravidlem fáze jako snapshot chatu. Neotevřené chaty se obnovují každé dvě sekundy bez překrývání požadavků; po chybě se stav označí jako nedostupný. Otevřený chat nadále používá svůj průběžný snapshot. Nevznikla nová migrace ani přístup rendereru k Node API.

První vizuální průchod ukázal, že textový štítek v úzkém seznamu příliš zkracoval názvy chatů. Finální varianta v seznamu proto používá barevnou ikonu s úplným textem v popisku a přístupném popisu; záhlaví ponechává viditelný text. Dlouhé názvy mají zkrácení s dostupným celým názvem. Stav je připojen přes přístupný popis; živé oznámení má pouze stav otevřeného chatu, nikoli celý seznam. Pohyb ikony práce respektuje omezení animací. Opakování stavového štítku pod zprávami bylo odstraněno.

Vypočtený kontrast osmi nových dvojic text/pozadí: světlý motiv 6,11–6,88 : 1, tmavý 7,37–9,05 : 1. Nejde o nové měření celého UI ani test čtečkou.

## Automatické ověření

- Cílená regrese před širším průchodem: 74/74 testů v 6 souborech.
- Širší sériová regrese: 184/184 testů v 38 souborech (`apps/desktop/test`, `shared/test`, `r3-chat-persistence`, `r3-projection-store`).
- Po posledním sjednocení backendového výpočtu fáze: 21/21 testů ve 2 backendových souborech a znovu kontrola typů infrastruktury.
- `npm run typecheck` pro všechny workspace balíčky a `npm run lint`: prošly. `npm run check:deps`: bez porušení, finální kontrola po přesunu dočasného skriptu: 441 modulů / 1599 vazeb.
- První širší běh: 182 prošlo / 1 selhal; očekávaný výčet IPC operací ještě neobsahoval `chat.draft.get/save` z předchozího úkolu. Očekávání bylo doplněno, následná celá zvolená sada prošla. Zaznamenaný konzolový výpis `R0 smoke startup failed.` pochází také ze zelené sady a není samostatným výsledkem packaged kontroly.

Úplná sada celého repozitáře, nové balíčkování a skutečná čtečka neběžely. Testy stavů pokrývají také rozdíl mezi dokončováním a skončením, nedostupná data, čekání na uživatele/schválení/model, zastavení a backendový stav neotevřeného chatu bez přepnutí výběru.

## Nálezy ze skutečného prvního průchodu

Electron běžel s odděleným profilem `apps/desktop/.r3-artifacts/ui-clean-20261215`, bez API klíče a se scénářem `question`. Původní syntetický projekt uvnitř worktree se v Gitu hlásil jako součást celého repozitáře a snapshot jej označoval za nedostupný. Nový malý projekt `ui-state-fixture` byl proto připraven mimo Git v pracovním adresáři vizualizací; ověřeno také `git rev-parse`. S ním bylo možné skutečně zadávat úkoly. Tento postup neprokazuje obecnou opravu detekce či výkonu velkého Git projektu.

Skutečně viděno a ovládáno: prázdný chat, čekání na doplnění, volba odpovědi, čekání na samostatné povolení `node --version`, modré ověřování a dokončení. Druhý chat s limitem 1 po odpovědi skončil chybou; červené označení bylo vidět v záhlaví i seznamu v obou motivech. Dokončení bylo zobrazené současně s jiným chybovým chatem. Pravý panel měl ověřené všechny tři záložky; šipky přepínaly záložky s viditelným zaměřením. Prohlédnuté byly také rozbalená mapa, nastavení se zarovnaným limitem a prázdný Git dialog pro projekt mimo Git.

První průchod 1536 × 816 a úzkým oknem 888 × 816 odhalil příliš širokou otázku a vnitřní boční margin karty povolení. Následná oprava sjednotila jejich šířku s vláknem chatu a editorem (nejvýše 840 px, stejné okraje také pod breakpointem). Odstraněna byla i opakovaná instrukce před novým pokusem. Scrollbary otázek a detailu zůstaly uvnitř obrysů.

## Finální vizuální ověření

Po opravách byl Electron znovu spuštěn. V obou motivech byly ověřeny finální karty otázky, nový kompaktní seznam chatů a shodné kraje otázky i editoru při 1536 × 816 a 888 × 816. Karta povolení následného `node --version` už sdílela také kraje a šířku editoru. Čekající běh zůstal viditelně označený i při otevření jiného, dokončeného chatu. Zastavení bylo skutečně vyžádáno a backend následně potvrdil „Zastaven“; nešlo jen o změnu barvy po kliknutí.

Tabulátor v seznamu chatů odhalil ořezané boční části původního vnějšího obrysu zaměření. Obrys se proto posunul dovnitř celého tlačítka a při opakovaném Tab průchodu byl celý viditelný. Ponechána je stejná tloušťka a kontrast. Šipky v detailu a Home/End/Enter ve vlastním stylu selectu byly skutečně ovládány. Otevřený popup projektu vizuálně odpovídal tmavému motivu.

Finální označení historického běhu bylo prohlédnuto přímo v pravém panelu: začíná na stejné ose jako nadpisy a akce sekcí. Poslední odstranění opakované instrukce po zastavení bylo rovněž znovu viděno v aplikaci. Nastavený limit testovacího profilu je vrácen na 16. Aplikace byla následně zavřena kvůli izolovanému opakování posledního testu.

Po hlavním vizuálním doladění prošlo dalších 35 testů ve 3 souborech a opakovaný desktopový typecheck. Opakovaný lint nejprve zachytil nepoužitý syntetický `stream-child.mjs`, vytvořený v ignorované testovací složce pod aplikací. Skript byl přesunut mimo kontrolovaný strom; pravidla ani rozsah lintu se neoslabily. Následný celý lint, kontrola závislostí a cílený lint poslední úpravy pracovní plochy prošly.

Přechodné „Zastavování“, přerušení po pádu, výpadek spojení a všechny krátké fáze nebyly nově vizuálně zachyceny; jsou pokryté testy prezentace. Změněné dvojice Git akcí byly ověřeny komponentovými testy a z kódu, nikoli novým úplným Git workflow v GUI. Skutečná čtečka, 200% zoom, fyzický projektor, živý placený model a nová distribuční sestava nebyly ověřeny. Při některých chybách backend neposílá konkrétní důvod; UI ponechává poctivé obecné vysvětlení a odkaz na kontrolu změn.

## Opakování lokálního vizuálního průchodu

PowerShell, profil je oddělený od běžných dat. V nabídce projektu vyberte `ui-state-fixture`.

```powershell
Set-Location 'C:\Users\andre\.codex\worktrees\desktop-ui-refinement\Codryn'
$env:PATH = 'C:\Users\andre\AppData\Local\Author Software\nvm\installs\v24.19.0;' + $env:PATH
$env:ELECTRON_OVERRIDE_DIST_PATH = 'C:\Users\andre\Desktop\folders\kodovani\Codryn\node_modules\electron\dist'
npm.cmd run start --workspace @codryn/desktop -- -- --r3-test-profile=C:\Users\andre\.codex\worktrees\desktop-ui-refinement\Codryn\apps\desktop\.r3-artifacts\ui-clean-20261215 --r3-test-scenario=question
```

## Uzavření změn

Backendový souhrn a jeho testy: `835bfe4`. Vizuální úpravy a jejich testy: `0e94aa9`. Poslední pokus o test pracovní plochy při běžícím Electronu nespustil žádné testy: testovacímu procesu vypršel startovací limit 60 s. Po zavření aplikace prošlo nezměněných 17/17 testů v jednom souboru; limity se neměnily. Jde o časovou souvislost, přesná příčina timeoutu nebyla diagnostikována. Před každým commitem byl zkontrolován staging. Žádný push ani PR nebyl proveden.
