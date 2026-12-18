# Codryn — reakce na hloubkové UI review

Datum: 16. prosince 2026. Větev `codex/desktop-ui-refinement`, samostatný worktree. Navazuje na [výchozí review](2026-12-13-main-ui-critique.md). Výchozí skóre 24/40 se tímto dokumentem nepřepočítává; nejde o další nezávislé hodnocení.

## Provedené změny

- Aktivita má stručný souhrn druhů kroků s počty a identitou nástroje, oddělený od úplného auditu. Načtená část auditu zachovává všechny události a jejich pořadí, detaily i stránkování. Sousední shodné události lze rozbalit jako skupinu. Souhrn není tvrzením o celém běhu, pokud zbývají starší stránky.
- Jeden odkaz na detail pro jednu výměnu nahrazuje dvojici stejných akcí. Mapa je standardně sbalená a název projektu se neopakuje v další kartě. Pravý panel má čitelnější rozdělení obsahu a kompaktnější auditní řádky.
- Limit kroků má rozepsanou hodnotu a výslovné potvrzení. Česká pojmenování zahrnují i chyby poskytovatele; čas ověření a událostí se zobrazuje místně s přesným ISO údajem v popisku.
- Nápověda popisuje kontrolu výsledku a návrat změn. Ctrl+Alt+L zaměří zadání, Ctrl+Alt+N otevře nový chat; zkratky nezasahují do otevřených dialogů. Dokončení pozorovaného streamu má stručné oznámení pro čtečku, bez oznamování tokenů nebo obnovené historie.
- Text odpovědi je rozdělen do odstavců a ohraničených bloků kódu. HTML zůstává prostým textem; nevkládá se nedůvěryhodné HTML ani skripty.
- Backendové náhradní vysvětlení ověření vychází z evidovaných změn a kontrol. Obecná zpráva o `sum.mjs` byla odstraněna. Samotné pravidlo posouzení stavu ověření se nemění.

## Koncepty — rozhodnutí autora a implementace

Autor výslovně zvolil místní ukládání přes backend až do odeslání nebo smazání. Nová migrace 18 ukládá koncepty po chatech do aplikační SQLite databáze. Obsahuje text, reference, postup a metadata opakovaného odeslání; neukládá se obsah referencovaných souborů. Backend validuje nové úzké operace `chat.draft.get/save`, existenci chatu a očekávanou verzi. Renderer nezískává Node API.

Ukládání je řazené po jednotlivých chatech. Pozdní smazání neodpovídající verzi nemůže přepsat novější koncept. Po přijatém odeslání se smaže pouze nezměněný odeslaný koncept; nový rozepsaný obsah se zachová. Identita nejistého odeslání se ukládá před odesláním. Neshodný obsah požadavku backend nadále odmítá — nedochází k automatickému opakování práce.

Formulář nabízí výslovné smazání a opakování neúspěšného načtení nebo uložení. Uložení je potvrzené až odpovědí backendu. Nelze slíbit zachování editace, která při náhlém výpadku ještě nedošla do backendu.

## Stav nálezů

| Nález | Reakce |
|---|---|
| F1 | Dřívější oprava vysvětlení selhání zachována. |
| F2 | Souhrn bez opakovaných řádků, úplný audit se skupinami a stránkováním. |
| F3 | Opraveno náhradní backendové vysvětlení; obecné projektové ověřování se tím nerozšiřuje. |
| F4 | Sbalená mapa a odstraněný opakovaný název projektu. |
| F5 | Metadata a nápověda zvětšeny; projektor a zoom 200 % nejsou potvrzené. |
| F6 | Trvalé lokální koncepty podle výslovné volby autora. |
| F7 | Zkratky zadání a nového chatu, dostupný přehled v nápovědě. |
| F8 | Přeložené popisky; technické identity zůstávají v auditních podrobnostech. |
| F9 | Předávání zaměření z předchozí opravy zachováno; úzký překryv živě prohlédnut, skutečná čtečka nepoužita. |
| F10 | Ukládání limitu až potvrzením. |
| F11 | Jedna akce detailu na výměnu. |
| F12 | Úkolová nápověda ke kontrole a návratu. |
| F13 | Odstavce a bloky kódu; nejde o úplný Markdown parser. |
| F14, F15 | Dřívější ochrany opožděné historie a detailu zachovány. |
| F16 | Oznámení přechodu streamované odpovědi do dokončeného stavu; živá čtečka neověřena. |
| F17 | Místní časy a přesný původní údaj v popisku. |
| F18, F19 | Dřívější načítací a obnovovací stavy zachovány a zahrnuty v testech. |

## Skutečné vizuální ověření

Byl založen existující prázdný profil `.r3-artifacts/ui-clean-20261215` a samostatná kopie syntetického projektu. První start odmítl neexistující adresář profilu; po jeho založení aplikace startovala bez požadavku na obnovu. Použit byl skutečný Electron se scénářem `long-activity`, bez API klíče a bez placených požadavků.

Ve skutečné aplikaci proběhlo otevření projektu, založení chatu a syntetický běh. Viděna byla Aktivita se 137 událostmi, rozbalení úplného auditu a po obnově poslední stránka se 100 událostmi. Byly ověřeny oba motivy, pracovní plocha přibližně 1354×762 maximalizované okno přibližně 1536×816 a úzký překryv na snímku přibližně 888×816; jde o rozměry zachycených oken, ne měření CSS viewportu. V úzkém okně zjištěné vodorovné přetékání sidebaru bylo upraveno.

Živě bylo ověřeno také rozepsání limitu bez automatického uložení, nápověda a zavření přes Escape, český místní čas a jediná akce detailu u dvojice zpráv. Po restartu sestavy se zobrazilo nové backendové vysvětlení bez odkazu na `sum.mjs`. Syntetické HTML odpovědi zůstalo viditelným textem.

Syntetický koncept byl zadán do editoru, backend potvrdil jeho uložení a po obnovení rendereru se znovu načetl. Přechodné chyby snapshotu a označení projektu jako nedostupného byly viděny během zatížení a vývojových restartů; příčina není potvrzena a tento dokument je neoznačuje za opravené. Koncept zůstal dostupný i při této chybě chatu.

Po úplném zavření a novém spuštění procesu Electronu se syntetický koncept znovu načetl do zadávacího pole. Následně byl výslovně smazán a jeho odstranění ověřeno po dalším obnovení rendereru.

## Automatické kontroly a omezení

Opravy rozhraní jsou v commitu `0091938`, trvalé koncepty v `32ef5a3`, poslední doladění nabídek a zkratek v `353097b`. Před každým commitem byl zkontrolován staging; žádný push ani PR nebyl proveden.

- `npm run typecheck`: prošlo pro všechny workspace balíčky.
- `npm run lint`: prošlo bez varování.
- `npm run check:deps`: prošlo, 444 modulů / 1596 vazeb.
- Finální sériová regrese: **25 souborů / 92 testů prošlo**. Příkaz `npm exec -- vitest run apps/desktop/test backend/infrastructure/test/chat-draft-store.test.ts backend/infrastructure/test/r3-projection-store.test.ts backend/infrastructure/test/database-coordination.test.ts --maxWorkers=1 --no-file-parallelism`.

Testy pokrývají zachování stránek auditu a nejstaršího rozhodnutí přes refresh, seskupení bez ztráty událostí, inertní HTML, potvrzování limitu, migraci existující databáze, restart úložiště konceptů, oddělení chatů, odmítnutí staré verze a obnovu identity nejistého odeslání. Použit Node 24.19.0 a Electron 43.4.0.

Předchozí souběžná finální regrese skončila neúspěšně: 66 testů prošlo, syntetický test chráněného úložiště selhal a dvěma testovacím procesům vypršel startovací limit. Úplné sériové opakování prošlo včetně tohoto testu úložiště. Po posledním doladění nabídek a zkratek navíc prošlo **27 cílených testů ve 3 souborech**, desktopová kontrola typů, lint i kontrola závislostí. Jeden předchozí cílený pokus se ke spuštění testů nedostal kvůli timeoutu workeru. Časové limity ani test chráněného úložiště se nezměnily; přesná příčina přechodného selhání není potvrzená.

Úplná sada celého repozitáře ani nové balíčkování aplikace v tomto průchodu neběžely.

Bez nového úplného hodnocení Impeccable, měření kontrastu, fyzického projektoru, skutečné čtečky a packaged distribuce. Dlouhá upřesňující otázka zůstává v tomto průchodu ověřena jen z kódu a komponentových testů. Původní skóre ani produktové akceptace se automaticky neuzavírají.
