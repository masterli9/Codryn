# Codryn — hloubkové hodnocení hlavního UI

Method: dual-agent (A: `/root/ui_assessment_a` · B: `/root/ui_assessment_b`).

Datum: 13. prosince 2026. Hodnocený zdrojový základ: `792d455`, větev `codex/desktop-ui-refinement`. Režim použití: Operate — pracovní prostředí pro delegování a kontrolu změn kódu. Report zachycuje hodnocení **před následnými opravami**; jejich stav je v posledním sloupci a závěru. Skóre nebylo po opravách uměle navýšeno.

## Závěr a specifičnost návrhu

**24/40 — použitelný základ s významnými mezerami v použitelnosti.** Lesní paleta, Instrument Sans a konzistentní zaoblení vytvářejí klidnou identitu. Rozložení projekt → chat → kontrola odpovídá produktu. Největší zbývající problém je pochopení výsledku práce: přesvědčivá odpověď modelu, stav Selhalo, Neověřeno a již vrácené změny mohou současně vytvářet protichůdný dojem. Rozhraní potřebuje vysvětlovat rozdíl mezi tvrzením modelu a důkazem backendu.

Nejde o doporučení měnit vizuální svět. Největší přínos mají srozumitelný výsledek, správné oddělení chatů a výběrové zpřístupnění technických podrobností.

## Metoda a skutečné pokrytí

Dva oddělené kontexty provedly vlastní posouzení. A neviděl výsledky detektoru ani B; B neviděl report A. Desktopové okno ovládaly postupně. Oba četly komponenty a styly; A použil Nielsenovy heuristiky a rubric impeccable, B kontroloval technická, přístupnostní a asynchronní rizika.

Živě byly prohlédnuty existující chat a dokončený neúspěšný běh, karty Aktivita a Změny, ve viditelném okně přibližně 1354–1355 × 762 včetně rámu Windows. A viděl systémový tmavý motiv, B i světlý. Výstup neobsahuje soukromé texty chatu. Původní motiv a karta byly obnoveny. Nebyly odesílány úlohy, klíče, povolení ani placené modelové požadavky.

Pozorovaná instance je vývojový Electron na localhost:3000. Nebyla ověřena hashová shoda jeho sestavení s hodnoceným commitem; vizuální důkaz proto není dokladem přesné parity buildu. Minimum 900 × 640, zoom 200 %, čtečka obrazovky, dlouhé otázky, povolení a obnovovací stavy byly posouzeny z kódu, nikoli nově živě vyzkoušeny. Starší vizuální průchody v tomto chatu tento nový rozsah nerozšiřují.

## Skóre podle heuristik

| Heuristika | Skóre / 4 | Co je potřeba pro další bod |
|---|---:|---|
| Viditelnost stavu systému | 3 | F1: důvod a další krok přímo u výsledku |
| Soulad s jazykem uživatele | 2 | F3, F8: projektově relevantní ověření a české popisky |
| Kontrola a možnost návratu | 3 | F6: ochrana rozepsaného konceptu při obnově |
| Konzistence a standardy | 3 | F8, F9: jazyk a souměrné předávání zaměření prvku |
| Prevence chyb | 3 | F10: bezpečně potvrzovaná editace limitu kroků |
| Rozpoznání místo pamatování | 2 | F2, F11: přehledná aktivita a akce u celého běhu |
| Efektivita zkušeného uživatele | 2 | F7: dostupné navigační zkratky |
| Estetika a střídmost | 3 | F4, F5: váha mapy a čitelnost drobného textu |
| Rozpoznání a řešení chyb | 2 | F1, F3: příčina a podmínka bezpečného pokračování |
| Nápověda a dokumentace | 1 | F12: nápověda podle pracovního úkolu |
| **Celkem** | **24/40** | **Skóre základního průchodu A, před opravami** |

## Co funguje

- Stabilní prostorová orientace a tři karty detailu snižují množství současně viditelného obsahu.
- Kontrolní vrstva odděluje výrok modelu od ověřeného výsledku. Návrat má potvrzení rozsahu a backend chrání novější obsah.
- Přístupné názvy ikon, nativní dialog s návratem zaměření, viditelné zaměření, šipky/Home/End pro karty a klávesnicový výběr reference tvoří dobrý základ.

## Prioritní problémy

1. **F14, F15 · P1:** opožděné odpovědi nesmějí zobrazit historii či historický detail jiného chatu. Opravit identitu a generaci požadavku. Postup: harden.
2. **F1 · P1:** u neúspěšného výsledku chybí bezpečné vysvětlení a další krok. Postup: clarify/harden.
3. **F2 · P1:** auditní aktivita obsahuje mnoho generických stejně pojmenovaných událostí; chybí stručná rekapitulace. Postup: distill/layout, s úplným zachováním auditu.
4. **F3 · P1:** rozsah referenčního ověření sum.mjs se objevuje u jiných projektů. Jde také o backendovou pravdu, kterou renderer nesmí vylepšovat jen textem. Postup: clarify ve spolupráci s vlastníkem ověřovací vrstvy.

## Úplný registr nálezů a následná reakce

P1 = významný problém, P2 = menší problém s obcházením, P3 = doplnění. „Kód“ neznamená živě reprodukovanou chybu. Stav „částečně“ záměrně neuzavírá původní nález.

| ID | P | H | Místo a důkaz | Problém / doporučení | Následná reakce |
|---|---|---|---|---|---|
| F1 | P1 | 1,9 | workspace.tsx; viděno + kód | Selhalo bez bezprostředního vysvětlení. Zobrazit bezpečný důvod, stav evidence změn a další krok; nedostupný důvod přiznat. | Opraveno v rozsahu UI: zpráva backendu nebo výslovná nedostupnost, evidence sady a odkaz slovem na kontrolu před retry. Backendovou příčinu nedoplňuje odhadem. |
| F2 | P1 | 6,8 | run-detail.tsx; viděno + kód | Mnoho „Událost běhu“/„Změna fáze“ překrývá důležitá rozhodnutí. Doplnit rekapitulaci, generické řádky seskupit, zachovat úplný audit. | Otevřeno. Významové seskupení potřebuje samostatné ošetření typů a stránkování událostí. |
| F3 | P1 | 2,9 | run-detail.tsx a sqlite-desktop-projection-store.ts; viděno + kód | Referenční sum.mjs důvod v běžném projektu; demo tip i mimo demo. Vysvětlit skutečné pokrytí pro projekt. | Částečně: úvodní demo tip omezen na demo režim. Backendový důvod zachován; změna ověřovacího kontraktu neprovedena. |
| F4 | P2 | 8 | workspace.tsx, project-map.tsx; viděno + kód | Název projektu se opakuje a mapa má neúměrnou váhu vůči chatům. Kompaktní stav a podrobnosti na vyžádání. | Otevřeno. |
| F5 | P2 | 8 | styles.css; viděno + kód | 11px nápověda a 12px metadata jsou drobné pro prezentaci/projektor. Cíleně zvětšit rozhodovací obsah, ověřit zoom. | Otevřeno; projektor ani zoom 200 % nebyly v tomto review ověřeny. |
| F6 | P2 | 3,5 | composer.tsx; kód | Koncepty existují pouze v paměti komponenty. Obnova je ztratí. Zvážit trvalé lokální koncepty nebo ochranu restartu podle datové politiky. | Otevřeno; nové ukládání uživatelského obsahu nebylo přidáno. |
| F7 | P2 | 7 | workspace.tsx; kód | Chybí navigační zkratky pro nový chat a přesun do vstupu a jejich přehled. | Otevřeno; přemapování má v PRD etapu ŠF. |
| F8 | P2 | 2,4 | settings.tsx, run-detail.tsx; kód, shoda A/B | Interní názvy capabilities, command.status, Exit a providerError.category v češtině. Přeložit popisky, technickou identitu zachovat v podrobnostech. | Částečně: české schopnosti modelu s původním klíčem v title; české stavy příkazů a návratový kód. Kategorie poskytovatele zůstává technická. |
| F9 | P2 | 4,7 | workspace.tsx, styles.css; kód | Otevření detailu nepředává zaměření do oblasti; úzký překryv má nejasný model. | Částečně: explicitní otevření a historický detail zaměří aktivní kartu; zavření tlačítkem vrací zaměření. Úplný model úzkého překryvu se čtečkou neověřen. |
| F10 | P2 | 5 | settings.tsx; kód | Limit kroků se ukládá při každé platné mezihodnotě, vstup se při požadavku zakáže. Oddělit koncept čísla a potvrzenou hodnotu. | Otevřeno. |
| F11 | P2 | 6,8 | workspace.tsx; viděno + kód | Stejný Detail běhu u obou zpráv téhož požadavku. Umístit kontrolu k celému běhu, odlišit historii. | Otevřeno. |
| F12 | P2 | 10 | workspace.tsx, diagnostics.tsx; kód + navigace | Diagnostika R0 není úkolová nápověda pro kontrolu a návrat. Doplnit krátkou dostupnou pomoc. | Otevřeno. |
| F13 | P3 | 8 | workspace.tsx; kód + dojem | Celá modelová odpověď je jediný prostý odstavec, backticky a plány nemají strukturu. Případné formátování musí zachovat zákaz nedůvěryhodného HTML. | Otevřeno. |
| F14 (B1) | P1 | 3,5 | workspace.tsx/readOlder; kód | Po přepnutí chatu může opožděná historie naplnit aktuální stav cizími zprávami. | Opraveno: generace historie a identita vybraného chatu chrání úspěch i chybu odpovědi. Regresní test. |
| F15 (B2) | P1 | 3,5 | workspace.tsx/loadChats, inspect; kód | Přechod projektu/archivu obchází invalidaci historického detailu, včetně rozpracovaného inspect. | Opraveno: invalidace při přechodu i při výsledném výběru chatu. Regresní test. |
| F16 (B3) | P2 | 1,7 | workspace.tsx; kód | Nová odpověď není řízeně oznamována čtečce. Fázový status nenahrazuje oznámení dokončené zprávy. | Otevřeno. Nezavádět čtení každého tokenu nebo celé obnovené historie. |
| F17 (B4) | P2 | 2,8 | run-detail.tsx; viděno oba motivy | ISO čas s UTC/milisekundami se špatně skenuje. Zobrazit český místní čas, přesný údaj ponechat v title. | Otevřeno. |
| F18 | P2 | 1,9 | settings.tsx; doplňková kontrola kódu | Po otevření je dialog před odpovědí prázdný; po selhání chybí opakované načtení. | Opraveno: stav načítání a explicitní opakování; test úspěšného zotavení. |
| F19 | P2 | 1,9 | project-map.tsx; doplňková kontrola kódu | Před prvním stavem prázdná karta; při chybě prvního activate chybí retry. | Opraveno: stav načítání a opakování prvního načtení; test zotavení. |

Celkem **19 nálezů: 5 P1, 13 P2 a 1 P3**, žádný prokázaný P0. Samostatné preventivní opatření R1: dlouhá QuestionCard je sourozenec zpráv a composeru v overflow:hidden pracovní ploše. Přidán výškový limit a vlastní posouvání, aby obsah nemohl bez omezení vytlačit spodní akce. Před opravou ani po ní nebyl v tomto review vykreslen skutečný dlouhý backendový dotaz; jde o kódově doložené riziko, nikoli živou reprodukci.

## Kognitivní zátěž a emoční průchod

Z osmi kontrol zátěže nejsou splněny tři: aktivita nemá dostatečně smysluplné skupiny, priorita příčiny výsledku je slabá a diagnostika výsledku vyžaduje držet v paměti několik míst UI. Ostatní: hlavní fokus zadání, prostorové seskupení, jedno rozhodnutí v okamžiku, malý počet možností hlavních rozhodnutí a postupné odkrývání složitosti jsou přiměřené. Výsledek: střední zátěž.

Začátek je klidný a srozumitelný. Emoční propad přichází na konci, když text modelu zní úspěšně a stav systému selhal. Poctivé Neověřeno a chráněný návrat jsou silné stránky, ale bez přímého vysvětlení nepřinášejí dost jistoty. F1 nyní alespoň výslovně přiznává nedostupný důvod a navádí ke kontrole změn před opakováním.

## Persony a rizika

- Zkušený samostatný vývojář: ocení audit, návrat a stabilní rozložení. Nejvíce ho brzdí generická aktivita, duplicita akcí a chybějící navigační zkratky (F2/F7/F11).
- Student se základy programování: potřebuje odlišit odpověď modelu od výsledku kontroly. Referenční sum.mjs v cizím projektu a diagnostika místo úkolové pomoci zvyšují nejistotu (F1/F3/F12).
- Uživatel klávesnice/čtečky: názvy a karty jsou dobrý základ; problematické zůstávají příchod nové odpovědi, model překryvu a mnoho identických akcí (F9/F11/F16). Skutečná čtečka nebyla použita.

Otázky k dalšímu návrhu: Dokáže uživatel za deset sekund zjistit, co se změnilo a proč běh neprošel? Má první pohled na Aktivitu vysvětlovat práci, nebo vypisovat veškeré implementační události? Má po dokončení vést hlavní akce ke kontrole změn? Nejde o blokující otázky; opravy výše byly autorizovány uživatelovým pokynem pokračovat během jeho nepřítomnosti.

## Nástroje, omezení a evidence

`impeccable.cmd detect --json apps/desktop/src/renderer` i `critique-storage slug apps/desktop/src/renderer/workspace.tsx` skončily exit 1: engine 0.1.42 není nainstalovaný a nelze vytvořit cache `C:\Users\andre\.impeccable\bin\0.1.42`. Neexistuje použitelný JSON, počet nálezů ani slug. **Detektor nedostupný není čistý scan.**

Ignore list `.impeccable/critique/ignore.md` neexistuje. CDP není zapnuté a overlay nebyl vkládán. Nezávislé vstupní průchody nespouštěly další server ani profil; následné ověření nové sestavy je oddělené níže. Kontrast nebyl přístrojově změřen a nelze tvrdit WCAG shodu. Oficiální persistence/trend impeccable nejsou dostupné; tento Markdown je ručně uložený dokumentový výstup s úplnou proveniencí. Pro tento cíl není předchozí trend. Pomocné skripty a pracovní kopie reportu vznikly mimo repozitář v adresáři vizualizací; po použití byly odstraněny, nejsou součástí commitu.

Questions skipped: uživatel výslovně povolil rovnou reagovat a oznámil nepřítomnost; zbývající produktová rozhodnutí jsou zaznamenána jako otevřená, nikoli považována za souhlas.

## Následné ověření

Nová sestava z pracovního stromu byla spuštěna samostatně na localhost:3010 s odděleným dřívějším testovacím profilem; původní okno localhost:3000 zůstalo otevřené. V nové sestavě backend oznámil `R3_RECOVERY_REQUIRED`, takže nebylo možné bezpečně projít skutečný chat, novou výsledkovou kartu ani mapu projektu. Obnovu nejisté operace jsem automaticky neprováděl.

Živě ověřeno v nové sestavě, okno 1354 × 762: viditelný stav Načítání nastavení, následná chyba s tlačítkem opakování, opětovné vyvolání načítání tlačítkem a zavření přes Escape; chybový dialog vizuálně zkontrolován v tmavém i světlém motivu. Výběr motivu fungoval. V tomto obnovovacím stavu byl po Escape ve stromu přístupnosti zaměřen dokument, nikoli spouštěcí tlačítko — návrat zaměření tedy nelze pro tento stav označit za ověřený. Pokus tažením zmenšit okno nezměnil jeho rozměry; menší velikost v tomto novém průchodu ověřena nebyla. Testovací motiv byl vrácen na systémový, vlastní proces ukončen a dočasná změna portů vrácena.

Automatické ověření oprav v commitu `0841de0`: desktopové testy **19 souborů / 72 testů prošlo**, typecheck všech workspace balíčků prošel, lint prošel a kontrola hranic závislostí prošla (**429 modulů / 1563 vazeb**). Příkazy: `npm exec -- vitest run apps/desktop/test --maxWorkers=2`, `npm run typecheck`, `npm run lint`, `npm run check:deps`; Node 24.19.0. Úplná testovací sada celého repozitáře nebyla v tomto průchodu spuštěna. Typecheck nejprve našel nesprávné typové přetypování nových mocků v testech; po opravě prošel. Nové regresní testy pokrývají opožděnou historii a detail přes změnu chatu/projektu a zotavení nastavení i mapy po chybě načtení.

Bez měření kontrastu, čtečky obrazovky, zoomu 200 %, nového placeného API běhu, kompletní obnovy a balíčkování aplikace. Vizuální ověření výsledkové karty, dlouhé otázky a nového předávání zaměření do detailu zůstává omezením; jednotkové testy nejsou náhradou tohoto pozorování. Opravy z tohoto průchodu nejsou novým úplným critique skóre; nové nezávislé přehodnocení se musí udělat nad novým zdrojovým základem. Neuzavřené nálezy zůstávají otevřené.

## Navazující implementace

Stav po opravách a přesné důkazy z 16. prosince jsou v [navazujícím záznamu](2026-12-16-ui-review-followup.md). Tento dokument zůstává výchozím hodnocením se skóre před opravami.
