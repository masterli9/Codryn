# Předání pro další dokončení obhajoby

## Nejnovější hranice práce od autora

Pokračovat jen v R5 nezávislém na R4; do R4 ani jejího worktree nezasahovat.
Další instalačku nechat až na konec po integraci a ověření společného kandidáta.
Staré dočasné orchestrátory s automatickým make proto nespouštět beze změny.
Uvolnění paměti autor oznámí později; do té doby žádné další buildy.
Hotové kontroly neopakovat. Žádné placené požadavky bez konkrétního souhlasu.

Připraveno nezávisle: [uživatelská příručka](o1-user-guide.md) a
[kontrolní seznam všech 26 povinných kritérií](o1-mandatory-acceptance-checklist.md).
Nejde o přijetí R4/R5. Offline ZIP je starší datovaná kopie a tyto nové dokumenty
neobsahuje; nebyl znovu generován.

Aktualizováno 29. prosince 2026. Nejdřív přečíst místní `AGENTS.md`,
`PROJECT_CONTEXT.md` a aktuální `PRD_v1.1.md`. **R4/R5 nejsou přijaté.**

Nejnovější zdroj: `c486275`, jedna pomocná instance místo dvou při UI návratu
a pravdivá hláška částečného výsledku. [Zelené cílené kontroly a offline ZIP](../evals/r5-ui-preparation-offline-kit-2026-12-30.md).
Nový package není dokončený; celý UI10/10 ani make nezačaly. Autor zatím
nemůže uvolnit paměť a sám napíše, až bude připraveno. Do té doby další buildy
nespouštět. Po potvrzení ověřit aktuální OS paměť a navázat sestavením,
ověřením zbývajícího UI toku; make až na konci podle novějšího pokynu výše.
Hotové zdrojové kontroly neopakovat.
Offline kit se vytvoří `node scripts/prepare-o1-offline.mjs` do nové složky.

Nejnovější distribuce: [cílené nativní návraty 10/10 + make](../evals/r5-return-repeat-installer-2026-12-30.md),
commit `d1a49e4`, produkt `333853ce…` včetně diagnostiky `c579afe`, payload 4/4.
Nový test připravuje změny a opakuje jen backendový návrat; nezahrnuje UI ani
R3 diff/refresh/IPC. Historických 9/10 nepřeznačovat. Instalace se nespouštěla.
Další práci zaměřit na zbývající celý UI tok a R4, ne na opakování těchto sad.

Paměťová překážka package byla překonána [dočasným omezením minifikačních pracovníků](../evals/r5-low-memory-return-2026-12-30.md).
Aktuální package `333853ce…` z `3322849` obsahuje `c579afe`; jeden běžný
PriceCard průchod prošel 1/1 včetně úplného návratu a Git indexu. Hotové
kontroly neopakovat. Historická série 9/10 zůstává failed; nový make nebyl.
Při případném dalším odmítnutí již číst bezpečný kód z nového SQLite auditu.

Novější zdroj `c579afe`: [bezpečná diagnostika návratu a drain stdout workeru](../evals/r5-revert-diagnostics-2026-12-30.md).
Cílené testy a dotčené statické kontroly prošly. Dva skutečné pokusy o nový
package skončily na nedostatku paměti (PowerShell, následně V8 exit 134).
Žádný nový desktopový případ nezačal. Staré package/installer opravu neobsahují.
Po vyřešení paměťové překážky navázat pouze sestavením a jedním cíleným návratem;
hotové testy ani sérii 10/10 neopakovat bez nové příčiny.

Nejnovější R5 důkaz 30. prosince: [série `f00015fb…` FAILED 9/10](../evals/r5-current-ten-failed-2026-12-30.md).
Desátý návrat skutečně skončil `conflicted` po třech vrácených souborech;
blokovaný `src/PriceCard.tsx`. Audit nemá konkrétní kód odmítnutí. Make se
nespustil. Nezaměnit za staré chyby načítání přehledu ani přepsat na 10/10.
Neopakovat sérii bez nové diagnostiky/opravy; do R4 session se nezasahovalo.

Novější společný zdroj `c9b92bf` opravuje sdílení a rušení Git kontrol.
[Cílené důkazy a nový aplikační balíček](../evals/r5-project-inspection-2026-12-29.md)
mají vlastní stav: package `f00015fb…` a běžný fake 1/1 PASS, cílené 19/19.
Starý installer `35c79ed3…` tuto opravu neobsahuje.
R4 session musí porovnat svůj strom s aktuální společnou linií, ne integrovat
naslepo. Historické důkazy níže zůstávají svázané se svými produkty.

Pozdější R5 práce: [vizuální V1 FAILED / V2 PASS](../evals/r5-visual-2026-12-29.md).
V1 nově dokládá `R3_WORKSPACE_QUEUE_TIMEOUT` po prvním patchi; příčina není
ověřená ani opravená. Neopakovat celé sady místo cílené diagnostiky.
Připravený [prompt pro R4 session](r4-new-session-prompt.md) popisuje oddělení
práce; jeho úvodní stav worktree je nutné znovu ověřit.

## Společná finalizace

- Jediná distribuční větev: `codex/first-defense-finalization` v
  `C:/Users/andre/Desktop/folders/kodovani/Codryn`. Před prací ověřit aktuální
  HEAD, diff a stav; nevycházet ze starého mainu ani dílčí UI/R5 větve.
- Aktuální ověřený produkt má hash `35c79ed39e7ff2da9828b3f0b2900de33a32745a932bd8e9f895ee1f124df22f`.
  Obsahuje UI `96cc68e` a runtime opravu `08c1a82`.
- Nová instalačka/ZIP vznikly přes `npm run make` z distribučního commitu
  `9f0264d`. [Identity a důkazy](../evals/r5-repack-desktop-2026-12-29.md).
  Pozdější změny jsou testy a dokumentace, nikoli nová aplikace.
- [Fake kartička 10/10](../evals/r5-fake-ten-2026-12-29.md),
  [řízený HTTP 503 → Demo 1/1](../evals/r5-api-outage-2026-12-29.md)
  a desktopové pokrytí 37 případů v 11 souborech jsou svázané se stejným
  produktem. Desktopové pokrytí vzniklo z více ověřených reportů;
  původní failed invokace se nepřeznačují. Neopakovat hotové sady bez nové příčiny.
- Poslední úplná regrese 1063/0/4 je historická pro `28bf2d49…`.
  Poslední změna produktu má cílené testy a nové desktopové důkazy.
  Instalační EXE se nespouštěl; čistý účet Windows 11 není ověřený.

## Oddělené dokončení R4

- Worktree: `C:/Users/andre/.codex/worktrees/r4-final-security/Codryn`.
  Větev `codex/r4-final-security`, základ `9f0264d`, audit `ac91e5c`.
  Zkontrolovat vlastní stav a rozdíly proti aktuální finalizační větvi.
- [Audit aktuálního kódu](<C:/Users/andre/.codex/worktrees/r4-final-security/Codryn/docs/evals/r4-final-security-current-review-2026-12-29.md>)
  je pouze čtení. V tomto worktree dosud nebyly instalované závislosti ani
  ověřené procesní testy. Nezaměnit jej za testovaný distribuční strom.
- Nejbližší úzký úkol: řízeně nahradit pomocný Git index po zaznamenání jeho
  fyzické identity; ověřit odmítnutí cizího souboru a zachování jeho bajtů,
  včetně nepodvrženého průchodu. Nejdřív prokázat skutečný stav kódu,
  teprve potom úzká oprava. Handoff z 12./20. prosince je částečně historický.
- Dále zbývá okno výměny metadat před otevřením Gitem, bezpečné ukončení
  agentních potomků a obnova registrace, nepřímý Git ze schváleného shellu.
  Autor zvolil **A — zachovat plnou záruku a ověřit izolaci**. Nepřepínat
  na zúženou variantu B ani neprohlašovat dílčí AppContainer pokusy za sandbox.
- Žádná nová riziková schopnost bez projednání. Žádné automatické sloučení,
  distribuce z vedlejšího worktree ani push této R4 větve. Finální změna musí
  projít kontrolou a integrací do společné linie před novou distribucí.

## Co vyžaduje autora nebo další důkaz

Živá modelová série potřebuje konkrétní rozpočet a nový souhlas. Aktuální
HTTP 503 důkaz nevolá službu a nenahrazuje živou akceptaci. Zbývá čistý
testovací účet (ne reinstalace OS), povinná matice důkazů, osobní přijetí,
projektor, video a generální zkoušky. Účet, cloudová synchronizace a lokální
model nejsou automatickou součástí tohoto úkolu.

Uživatelovy neversionované PDF v `docs/example/` a ZIP v `output/` zachovat.
Do `Dokumentace příklady/` a starých cizích worktree nezasahovat.
