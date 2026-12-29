# R4 — ověření návaznosti chatu

Nově: [desktopové pokrytí a aktuální distribuce](evals/r5-repack-desktop-2026-12-29.md)
pro `35c79ed3…`: 37 úspěšných případů v 11 souborech z ověřených reportů;
nejde o jeden nepřerušený zelený běh brány. Původní failed výsledky zůstávají.
Bezpečnostní dokončení R4 má samostatný worktree a pouze zdrojový audit,
bez nových runtime důkazů. R4 není přijaté.

Nově: [oprava načítání a fake 10/10](evals/r5-fake-ten-2026-12-29.md)
na produktu `35c79ed3…`. Cílené testy 12/12, skutečné návraty 3/3,
typy/lint/hranice závislostí prošly. Úplná regrese se neopakovala.
R4 není přijaté; bezpečnostní podmínky a celá desktopová brána zůstávají
otevřené. Následující distribuční checkpoint je před touto opravou.

Nejnovější [kandidát z 29. prosince](evals/r5-final-candidate-2026-12-29.md)
má úplnou regresi **1063/0/4**, typy/lint/hranice vrstev, základní packaged
**4/4** a nový EXE/ZIP ze společné větve. Fake série selhala
(1 passed / 1 failed / 8 NOT RUN) při načtení přehledu po návratu.
R4 není přijaté: bezpečnost A, celá desktopová brána a povinné důkazy
zůstávají otevřené. Níže jsou historické checkpointy.

Aktuální společný zdroj má [nové ověření z 28. prosince](evals/r5-workspace-scan-budget-2026-12-28.md):
desktop Git 3/3 a základní packaged sada 4/4, ale finální zdrojová regrese
1044/2/4 failed. Následná oprava testu má cílených 18/18, bez nového úplného
běhu. R4 není přijaté; bezpečnostní podmínky a celá desktopová brána zůstávají
otevřené. Starší úplné úspěchy níže patří historickým identitám.

## Navazující stabilizace — 20. prosince 2026

[Novější diagnostika](evals/r4-stabilization-followup-2026-12-20.md) doplňuje
úplný neúspěšný výsledek 959/10/4 a cílené opravy `e2c08d3`. Běh v3 byl
přerušen bez reportu; v4 skončil 969/2/4 a zasáhl jej úsporný režim Windows.
Samostatný V5 prošel **971 passed / 0 failed / 4 skipped za 1 238,63 s**,
včetně Git 47/47. Skipy a otisky zdrojů jsou výslovně v novějším záznamu.
Nepřijaté bezpečnostní podmínky tento zdrojový úspěch neuzavírá.
Níže uvedené tvrzení, že
nová úplná regrese neběžela, patří předchozímu checkpointu. Aktuální
produkční zdroje mají nový packaged důkaz: R0/R2/R4 TypeScript a validace
reportů 4/4, všech osm R3 fází v jediném příkazu. První celá desktopová
invokace selhala na společném 600sekundovém limitu; nový spouštěč ověřuje
všechny R3/R4 soubory odděleně (600 s na soubor / 25 min celkem),
nezměněnými limity scénářů a výslovnou kontrolou úplnosti. Výsledek je
samostatný, původní failed se nepřeznačuje. Další dva pokusy odhalily
chybné rozdělení testovacího času: nyní všechny kroky workflow sdílejí
původní 60s limit celého případu, bez přidaného 45s mezilimitu. Produkční
kód a per-case limit se při těchto opravách neměnily. Konečný desktop v4
**prošel 36/36 ve všech deseti souborech, bez skipů**; jde o nové oddělené
souborové invokace pod úplnou bránou se shodou buildu. Starší failed
výsledky zůstávají. Nová TypeScript evaluace má **19/20 při minimu 18**;
neshoda `refs-alias` a očekávaná data jsou zachované v novém reportu.

Autor zachoval plnou záruku shellu (varianta A). Tři experimentální politiky
celkově neuspěly a nebyly zapojené do aplikace. Nový bezpečnostní audit
závislostí hlásí 76 položek včetně 6 critical; nejde o zelenou kontrolu.
Ostatní bezpečnostní mezery, M/O1 požadavky i osobní přijetí zůstávají otevřené.

## Bezpečnostní diagnostika a příprava R5 — 20. prosince 2026

Navázání z mainu `611bc20` nepřijímá R4 ani neuzavírá závislost R5.
[Nový diagnostický záznam](evals/r4-security-diagnostics-2026-12-20.md)
zachovává neúspěšné reprodukce ACL, potvrzené timeouty, cílenou opravu a
testy odmítnutí cizích oprávnění. Obsahuje i současné selhání Git TypeScript
průchodu při čekání na první oprávnění; non-Git varianta prošla. Samostatná
Git bezpečnostní sada prošla 27/27. Cílené výsledky nenahrazují úplnou
zdrojovou ani desktopovou regresi. Neuzavřené bezpečnostní položky a
osobní přijetí zůstávají otevřené. [Příprava R5](r5-readiness.md) je pracovní
protokol pro další důkazy, nikoli zpráva o již provedené generální zkoušce.

Finální sada úložiště a diagnostiky prošla 35/35; nový balíček prošel pěti
fázemi klíče a cíleným desktopovým testem klíče (1 passed / 1 skipped filtrem).
Celá packaged invokace selhala na Git `permission_answer` s timeoutem,
non-Git a cancel se v ní neprovedly. Přesná identita buildu, selhání i rozsah
ověření jsou v odkazovaném záznamu. Úplná zdrojová regrese znovu neběžela.

## Integrační review vývojového základu — 12. prosince 2026

**R4 zůstává rozpracované a nepřijaté.** Autor výslovně schválil začlenění dosavadní práce do `main` jako použitelného vývojového základu. Krátké review historie a kritických Git/agentních cest neodhalilo novou zásadní překážku takové integrace; nejde o úplný bezpečnostní audit ani uzavření dokončovací brány.

Po fetchi zůstává lokální `main` (`281b6b7`) tři commity nad `origin/main` (`6136601`). `faf2579` ze starší R4 větve je předkem `c32cd2a` z navazující větve, která obsahuje dalších 38 commitů i celý lokální `main`. Integrační větev `codex/r4-integration-review` vychází z `c32cd2a`. Pracovní strom byl čistý; ancestry kontroly i shoda zadávacích DOCX/PDF s lokálním `main` prošly. Historie se nepřepisuje.

Aktuálně provedené kontroly nad tímto zdrojovým stavem, Node 24.19.0 / npm 11.3.0 na Windows:

- `npm.cmd run typecheck`, `npm.cmd run lint` a `npm.cmd run check:deps` prošly (424 modulů / 1 559 vazeb).
- Sada `windows-fixed-volume-probe`, `sqlite-git-operation-audit`, `git-agent-run-coordinator`, `local-git-command`, `git-lock-evidence` a core `tool-execution-harness` prošla **27/27 za 26,11 s**. Spuštěna přes `node node_modules/vitest/vitest.mjs run` s uvedenými testovacími soubory, `--maxWorkers=1 --no-file-parallelism`.
- `git-workflow.test.ts`, projekt `host-integration`, filtr `stages and unstages through the protected Git path with audit|commits the reviewed index through the protected Git path with audit|blocks stage, unstage and commit when an earlier Git action needs recovery|recovers published commit metadata from a linked worktree after host death`, `--maxWorkers=1 --no-file-parallelism`: **4 passed / 43 skipped filtrem, 206,64 s**. Skutečné dočasné Git repozitáře, audit stage/unstage a commitu, odmítnutí neobnovené akce, ukončení hosta po publikaci a následná obnova auditu bez replay. Nejde o pád během běžícího Gitu ani o zabalený Electron.
- Testy běžely mimo omezený sandbox, bez placeného API. `git diff --check` prošlo. Produkční kód se při tomto review neměnil.

Úplná zdrojová regrese **879 passed / 25 failed / 4 skipped se dvěma nespouštěnými pracovními procesy zůstává neúspěšná**. Cílené úspěchy nepotvrzují příčinu původních selhání, zejména ACL úložiště klíčů, TypeScriptového průchodu a timeoutů. Úplná sada, nové balení ani dlouhá desktopová brána se zde neopakovaly; starší neúspěšná desktopová brána není nahrazena úspěchem a starší balíčky nejsou důkazem pro aktuální zdroje.

Povinné dokončení je evidované v [roadmapě](product/ROADMAP.md#r4-integration-followup), [Git předání](r4-git-handoff.md) a [matici požadavků](r4-requirement-matrix.md). Patří sem vlastnictví náhradního indexu commitu, okno výměny metadat, bezpečná obnova registrace agenta a hranice nepřímého Gitu ze shellu. Nejisté vlastnictví dál blokuje zápisy; cizí zámky se automaticky nemažou. `FR-VCS-20`, ostatní otevřené M/O1 položky a osobní přijetí se sloučením neuzavírají.

## Dílčí pokračování Git obnovy — 11. prosince 2026

Kontrola typu disku nyní používá sdílený čtecí proces, ale každý požadavek znovu zjišťuje aktuální stav. Pět cílených testů pokrylo čerstvost, souběh, shodu s Windows API a bezpečné odmítnutí při chybném výstupu, ukončení a timeoutu (5/5). Následně společně prošly skutečný stage/unstage, souběžná mutace a ignorované přejmenování (3/3, 144 s). Typy, lint a hranice závislostí prošly (424 modulů / 1 559 vazeb). Úplná zdrojová ani desktopová regrese po této úpravě neběžela; předchozí selhání tím nejsou plošně vyřešena.

Úplná zdrojová regrese na `ba26050` skončila neúspěchem: 136 souborů prošlo, 7 selhalo, 3 byly přeskočeny; 879 testů prošlo, 25 selhalo, 4 byly přeskočeny a dva pracovní procesy Vitestu se nespustily. Běh trval 7 284 s. Git integrační soubor měl deset selhání, většinou časové limity a následné chyby úklidu; jedno selhání ignorovaného přejmenování následně izolovaně prošlo 1/1 a příčina původního výsledku není potvrzena. Současný souběžný Git zápis neměl očekávaný úspěšný výsledek. TypeScriptový průchod selhal pro Git na časovém limitu a pro non-Git skončil neověřený. Další selhání zahrnují devět `R3_SECRET_UNAVAILABLE:ACL_VERIFY`, limity vyhledávání a TypeScript dotazu a timeout persistované permission; poslední test trval 4 735 s navzdory deklarovanému limitu 15 s. Příčiny zatím nebyly plošně určeny; toto není úspěšná regrese.

Rozšířené opakování téhož scénáře se skutečnou databází původního profilu prošlo 1/1: po zveřejnění commitu a ukončení hosta druhá propojená kopie uklidila metadata, po restartu původního profilu měl audit přesně `queued`, `started`, `indeterminate` a vznikla jediná změna revize. Původní commit se neopakoval. Nadále nejde o zabalený Electron ani pád během běžícího Git procesu.

Skutečný zdrojový Git commit byl zveřejněn, poté byl jeho testovací host tvrdě ukončen před úklidem a druhý profil v propojené pracovní kopii bezpečně uklidil evidovaná metadata (1/1). Původní HEAD zůstal na zveřejněném commitu, HEAD druhé větve se nezměnil a její další zápis byl testem záměrně zastaven. Test nepoužívá zabalený Electron ani trvalý audit původního profilu a nezahrnuje pád během běžícího Git procesu.

Společná metadata lze obnovit také z druhé propojené pracovní kopie po získání sdílené rezervace; cílený test prošel 1/1 a zachoval cizí `HEAD.lock` i evidenci zámku původní pracovní kopie. Test předal uloženou evidenci mezi profily, nepředstavuje nový tvrdý pád zabalené aplikace.

Po skutečném ukončení samostatného testovacího hosta po zaznamenání metadat je další profil bezpečně uklidil a HEAD zůstal nezměněný (1/1). Host byl ukončen před spuštěním zápisu reference, nejde o test zabalené aplikace ani pádu během běžícího Gitu.

Commit nyní ukládá identitu pomocných metadat před zveřejněním reference a po prokázaném konci je uklidí; při další operaci obnoví dříve evidovaná metadata. Běžný skutečný commit prošel 1/1 a tři cílené scénáře obnovy, cizí náhrady a nejistého konce prošly 3/3. Nejde o nový důkaz tvrdého pádu hosta; pomocný index při commitu a obnova běhu agenta po pádu zůstávají otevřené.

Identitu pomocných metadat lze nově zapsat do sdílené evidence a obnovit pod další rezervací; cílený test ověřil i souběh s indexem a Git zámkem a odmítnutí záměny záznamů (1/1). Skutečný commit ji zatím nepoužívá.

Nativní základ úklidu metadat commitu nyní ověřuje fyzickou identitu nadřazeného adresáře, samotného adresáře a obou jeho souborů; test zachoval podvržený adresář i podvržený HEAD (1/1). Tento pomocník zatím není napojen na skutečný commit ani na trvalou evidenci, takže automatická obnova metadat zůstává otevřená.

Koordinační sada po změnách evidence prošla 21/21. Přímý `update-ref` nad aktuální větví se současně drženým `HEAD.lock` byl samostatně odmítnut Gitem a zámek i původní HEAD zůstaly zachované (1/1); pomocná metadata nelze odstranit pouhým přepnutím na přímou referenci.

Pokus zapojit stejnou evidenci do commitu odhalil, že Git při `write-tree` pomocný index nahradí: po úspěšném commitu následně úklid správně odmítl neprokázanou identitu, ale operace tím skončila chybou obnovy. Zapojení bylo vráceno, aby se tato regrese nedostala do větve. Samostatný test 1/1 ukázal, že podržení zámku pomocného indexu nestačí: Git pak `write-tree` odmítne spustit. Bezpečné vlastnictví náhradního indexu i úklid metadat commitu zůstávají otevřené.

Stage v novém repozitáři nyní také vytváří a eviduje pomocný index před spuštěním Gitu. Simulované přerušení zachovalo tři záznamy (1/1) a první stage se skutečným Gitem prošel pro formáty SHA-1 i SHA-256 (2/2). Nejde o důkaz tvrdého pádu během těchto operací.

Stage a unstage při existujícím Git indexu nyní předem evidují identitu pomocného souboru a naplní jej přes ověřený nativní úchyt po kontrole SHA-256 zdroje. Dvě simulované varianty nepotvrzeného konce zachovaly evidenci všech tří souborů (2/2); běžný stage a unstage se skutečným Gitem prošly 1/1. Samostatný test nativní kopie prokázal odmítnutí chybného otisku i cizí náhrady (1/1). Běžný průchod dvou operací trval 87 sekund na aktuálním stroji; požadavek plánu na omezení opakované kompilace zůstává otevřený. Commit používá předchozí cestu a po výměně indexu Gitem není prokázána bezpečná identita výsledného souboru.

Nativní pomocník nyní umí připravit pomocný index s fyzickou identitou a odstranit jej jen při její shodě; náhradu a pevný odkaz zachová. Identitu lze trvale uložit do sdílené evidence a před dalším Git zápisem obnovit. Testy adaptéru a koordinátoru prošly společně 15/15; integrační testy obnovy vlastního a nahrazeného souboru prošly 2/2. Skutečné ukončení testovacího hosta s uloženou identitou a následný stage z jiného profilu prošly 1/1; nejde o zabalenou aplikaci ani o pád během běžícího Gitu. Běžné vytváření pracovního indexu zatím tuto evidenci nepoužívá a Git jej může nahradit, takže automatický úklid po běžné operaci ani celá obnova nejsou dokončené. Zdroj se po balíčku `caec53d` změnil, starší výsledky balíčku se na nové změny nevztahují.

Po opravě zastaralých očekávání verze databáze prošel `git-agent-run-coordinator.test.ts` 3/3 s Node 24.19.0; migrační testy nově ověřují také tabulku evidence zámků. Dříve selhaný desktopový test mapy projektu prošel samostatně 1/1 na témže balíčku a verzi Node. Příčina původního selhání tím není prokázána a celá desktopová brána zůstává neúspěšná.

Cílená sada `git-resource-coordinator.test.ts` následně prošla 21/21 s Node 24.19.0. Tento běh neopravuje ani nenahrazuje neúspěšnou desktopovou bránu.

Nový balíček `caec53d` se sestavil a ověřený otisk přibaleného pomocníka zámků odpovídá zdroji. `test:r3-packaged` prošel 8/8 (`.r3-artifacts/packaged-yvJzHt/r3-report.json`); zdrojový SHA-256 `858fffdf2f40e62cd496c8c7cb043393f28cde1e197750d4e53d7d6237fa3024`, ASAR `428c5a9b9f100be7326c4ec47b624044a614a7837e15dfef9a1e4b6ad6e1b610`, EXE `a8e25250eab4bb7a235b166eacb2c87472a71e528ada48397fff2eff3808926c`. Desktopová sada hlásila selhání scénářů obnovy, streamu, mapy, Git a klíče a po desetiminutovém limitu brány skončila `R3_GATE_TIMEOUT`, bez konečného souhrnu. Běžela s výchozím Node 24.20.0 namísto požadovaného 24.19.0; příčinu ostatních selhání to samo nevysvětluje.

Samostatný desktopový Git scénář s Node 24.19.0 nejprve selhal po desetisekundovém čekání na stage, který měl v auditu stále `started`. Po dočasném prodloužení čekání audit zaznamenal stage `applied`, zastaralý commit `rejected` a nový commit `applied`, ale test po 180 sekundách vypršel bez dokončení; změna limitů testu byla odstraněna. Oba testovací procesy Electronu po vypršení zůstaly osiřelé a byly ukončeny až po ověření konkrétního profilu a identity procesu. Následně izolovaný Git scénář prošel 1/1 s Node 24.19.0, když test po odeslání posledního potvrzení obnovil dříve pozastavené hodiny prohlížeče a čekání na stage odpovídalo limitu chráněné operace. Úspěch tohoto izolovaného opakování nenahrazuje neúspěšnou celou desktopovou bránu.

Agentní `git branch` má schválení svázané s konkrétním voláním a otiskem stavu, společnou rezervaci, chráněný proces a audit. Cílená regrese ověřila zamítnutí, jednorázový souhlas, cizího vlastníka, změněný snapshot, následný úspěch a zákaz rozpoznaného přímého Gitu v obecném runneru. Samostatný process-runner prošel 29/29; společné opakování agentní regrese a evidence zámků prošlo 2/2. Shell, skript nebo libovolně přejmenovaný program mohou Git spustit nepřímo; jednotná vymahatelná hranice pro ně není doložena.

Sdílená evidence nyní ukládá identitu a účel pevných zámků před zveřejněním a nativní pomocník uklízí pouze ověřený soubor přes jeho handle. Deset izolovaných testů adaptéru prošlo, včetně kolize s cizím souborem, výměny, pevného odkazu a nejistého konce pomocníka. Regrese uložené evidence a nejistého zveřejnění prošly; běžný stage/unstage i commit prošly po doplnění evidence identity po přejmenování. Předchozí commit odmítal úklid, protože Windows při přejmenování změnil čas vzniku souboru; aktualizace nyní pochází z téhož otevřeného handle a přijímá pouze stejnou fyzickou identitu. Nepotvrzený konec ponechává zámky a evidenci blokující. Pomocný index, který nebyl publikován, a pomocná metadata commitu se zatím ponechávají v Git adresáři, protože jejich fyzické vlastnictví ještě není trvale doložené; bezpečný automatický úklid těchto souborů není úplný; po pádu agenta není doložena bezpečná obnova sdílené registrace běhu. Úplná sada ani nový packaged průchod po těchto změnách neproběhly. `FR-VCS-20` a celý plán zůstávají otevřené.

## Dílčí pokračování Git obnovy — 10. prosince 2026

Navazující převod commitu vede `write-tree`, `commit-tree` a `update-ref` chráněným procesem pod sdílenou rezervací. Před změnou commit prošel navzdory vlastníku z jiného profilu; poté jej regrese odmítla. Samostatný skutečný Git test ověřil commit připravené verze, zachování pozdější pracovní změny a audit. Řízená nejistota při zveřejnění reference zachovala HEAD, pomocná metadata, zámky a otevřený audit. Každý ze tří testů prošel 1/1; nejistota je simulovaná, nikoli nový důkaz tvrdého pádu hosta. Typecheck, lint a kontrola závislostí prošly (416 modulů / 1 505 vazeb). Úplná sada po změně neběžela. Agentní zápisy, bezpečný úklid a packaged důkaz zůstávají otevřené.

Obnova původního profilu nyní pod sdílenou rezervací uzavírá doložené `queued` jako `rejected` a `started` jako `indeterminate`, bez opakování požadavku. Staré záznamy bez potřebného původu i neověřitelný zdroj zůstávají blokující. Integrační test po opětovném otevření prošel 1/1; před zapojením oba záznamy zůstávaly otevřené. Původní třísekundová sonda typu svazku opakovaně skončila `ETIMEDOUT`; limit je nyní deset sekund a při chybě zůstává uzavřená.

Stage a unstage jsou nově vedeny sdílenou rezervací a chráněným procesem nad pomocným indexem, s auditem. Společný cílený běh odmítnutí při cizím vlastníkovi, skutečného stage/unstage a zachování souborů při nepotvrzeném konci prošel 3/3; dvě varianty nejistoty procesu prošly následně 2/2. Testy používají skutečný Git, varianta nejistého konce nahrazuje výsledek spouštěče řízenou poruchou. Výsledek bez poruchy nebyl dosud ověřen zabalenou aplikací. Pokud konec nelze doložit, pomocný index i zámky zůstávají na místě. Výjimka spouštěče se rovněž považuje za nejistou.

Nativní spouštěč nyní předává omezený binární vstup trubkou, potvrzuje celé doručení a omezuje index na rezervovanou pracovní kopii. Nativní testy plného i záměrně nedoručeného vstupu a dvě varianty pádu hosta prošly 4/4; integrační sada adaptéru prošla 4/4. Samostatný test smrti pomocného procesu po opravě jeho diagnostiky a úklidu prošel 1/1; předtím selhal při čekání a jednou byl ukončen časovým limitem, příčina původního selhání není potvrzena. Test s prodlouženým limitem pro pokračování po otázce prošel 1/1, dříve ale opakovaně selhal v různých fázích. Celá sada po těchto změnách neprošla a nebyla dokončena.

Zůstává nevyřešená bezpečná identifikace vlastních souborů při úklidu a okno mezi poslední kontrolou pomocného indexu a jeho otevřením Gitem. V době tohoto dílčího výsledku nebyly commit ani agentní zápisy převedené na společnou ochranu; opakovatelný packaged důkaz chyběl. `FR-VCS-20` i celý plán zůstávají otevřené.

## Průběžná ochrana starších Git akcí — 10. prosince 2026

Stage, unstage a commit v původním profilu nově odmítají další mutaci, pokud má projekt starší akci ve stavu `queued` nebo `started`. Integrační regrese se skutečným Gitem ověřuje případ `started`, odmítnutí všech tří akcí a zachování HEAD, indexu i pracovního souboru. Před opravou se stage v tomto scénáři skutečně provedl; po opravě cílený test prošel. Tato změna sama nezajišťuje ochranu mezi profily, vlastnictví podprocesů, obnovu ani bezpečný úklid zámků; plán i FR-VCS-20 zůstávají otevřené.

Typecheck, lint a kontrola závislostí prošly (416 modulů / 1 503 vazeb). Cílená sada Git workflow skončila 23/25; dva testy přepnutí odmítly svazek s `R4_GIT_RESOURCE_UNSUPPORTED`. Jejich samostatné opakování bez ostatních kontrol prošlo 2/2; příčina původního selhání nebyla prokázána. Úplná sada byla po více než deseti minutách přerušena po hlášených selháních v `r4-ts-workflow`, `r2-model-injection`, `git-resource-coordinator`, `question-runtime`, `builtin-workflows` a `git-workflow`; závěrečný součet ani podrobnosti nedoběhly. Nejde o úspěšnou úplnou regresi.

## Průběžný stav koordinace Git — 7. prosince 2026

Nový `GitResourceCoordinator` a `WindowsGitMutationExecutor` jsou zatím izolované prototypy; nejsou zapojené do `LocalGitService` ani do produkčních Git mutací. Procesní testy v `host-integration` prošly 30/30. Pokrývají skutečné procesy, ověřený Git a pracovní kopie včetně odmítnutého verifieru a chyby startu workeru. Tento dílčí výsledek neuzavírá implementační úkol 2.

Koordinátor zůstává fail-closed: rezervace `reserved` bez identity procesu se při obnově automaticky neuvolní. Uvolnění bez identity vyžaduje explicitní `recordNotStarted` při živém lease a důkaz, že worker vůbec nevznikl; u identifikovaného pozastaveného dítěte se vyžaduje potvrzený konec dítěte přes jeho procesní handle i ukončení workeru. Registrace agentních běhů podle fyzické identity worktree (`registerAgentRun`) zatím není implementována, takže sdílená ochrana proti souběhu aktivního agenta a Git mutace není doložena. `FR-VCS-20` zůstává otevřené.

## Průběžná regrese — 5. prosince 2026

Úplná sada mimo sandbox prošla: 814 testů, 4 přeskočené, 133 souborů prošlo a 3 byly přeskočeny. Typecheck, lint a kontrola hranic závislostí prošly (405 modulů / 1 386 vazeb). První běh v sandboxu skončil před testy chybou přejmenování dočasných souborů. Další běh se změněným TEMP byl po více než deseti minutách a několika selháních přerušen. Samostatný test guarded writer v sandboxu selhal 5/13, mimo sandbox prošel 13/13; sandbox odmítl mimo jiné pevný odkaz a junction. Tyto výsledky nenahrazují vyhodnocení ostatních přerušených případů.

Na ověřeném existujícím balíčku (zdroj `2d119a4616c7caa351c5e78531d616b0cf11ac1558e295c06772d10d55bdc89e`, ASAR `4b1cc5a1301a4bc462223b648a14946acc28139d6adf55c5e91a2815b1672ba9`, EXE `b0691c3ee235c1077ae43ea82923ca3ad3f5ec9b41ff80a9915b419170f91113`) prošel desktopový test referencí 1/1. Nově ověřuje i smazání vybraného souboru před odesláním: zobrazí se důvod, koncept a reference zůstanou a nový běh nevznikne. Dva sandboxové pokusy skončily před průchodem scénářem: chybou dočasné cache a následně ukončením Electronu při startu. Nejde o nové osobní ani živé modelové přijetí.

Položka AC-O1-19 v matici byla opravena podle již evidovaných testů Git stavů a diffů z 21. listopadu; nejde o nový samostatný packaged průchod všech stavů.

Po úplné sadě byl rozšířen test auditu kontextu. Spolu s komponentovým testem auditu prošel 3/3: ověřuje obsah odeslaného výřezu, hranici 16 KiB, důvod zkrácení a odmítnutí dříve vybrané reference po změně `.codrynignore` bez dalšího volání modelu. Použit je produkční desktopový backend a testovací model; renderer je pokryt samostatně komponentovým testem. Úplná sada po tomto doplnění samotného testu znovu neběžela.

Společná bezpečnostní fixture nyní zkouší výchozí vyloučení a `.codrynignore` v crawlu, hledání, TypeScript dotazu, rychlé i hluboké mapě a auditovaném kontextu. Ověřuje změnu `.codrynignore`, zneplatnění mapy a jednorázové povolení konkrétního souboru bez přenosu na sourozence či další požadavek. Cílená sada osmi souborů prošla 42/42 včetně samostatného komponentového varování před tajemstvím. Následná oprava typové chyby v testu výslovně odmítá chybějící seznam cest; upravený soubor prošel 3/3. Společný test používá produkční implementace TS dotazu a mapového skenu přímo, nikoli jejich worker transport, a simulovaný model. Změnu pevné výchozí politiky za běhu neověřuje; FR-CTX-17 zůstává otevřené. Úplná sada po tomto testovém přírůstku znovu neběžela.

Desktopový Git test na novém balíčku prokázal návrh pouze ze staged diffu, úpravu zprávy, odmítnutí potvrzení po externí změně indexu a nový commit po kontrole. Ověřil nezměněný HEAD při odmítnutí, obsah obou potvrzených souborů, zachování unstaged změny a oddělené auditní stavy `rejected` a `applied`. Odpověď návrhu je pevná a dostupná pouze v izolovaném testovacím profilu, nejde o živý model. Testovací Git prostředí odstraňuje zděděné `GIT_*`; záměrné přesměrování na druhý syntetický repozitář nepozměnilo jeho konfiguraci, index ani referenci. Po doplnění izolace prošla úplná sada 815 testů, 4 byly přeskočeny; 133 souborů prošlo a 3 byly přeskočeny. Po následné stylistické opravě testovacího pomocníka prošly desktopové Git/otázky/reference znovu 3/3; úplná sada po ní znovu neběžela. Identita balíčku: zdroj `783e67e9c58a11c4b007e0e6445f0ff6caf482f9b40f206c80fd3d8ce0b3d5e1`, ASAR `4517aa076b5867bb1594a9c4c5836a27a9bffb27358490fd2f12040f5c711b7b`, EXE `9cf2f68e02b1c87d7d3532226d63fef48fcca6d6415a91ada629dbc74769c2b1`.

Časovaný desktopový test mapy na stejném balíčku prošel 1/1 nad syntetickým projektem se 768 malými TS soubory a samostatným `Focus.ts`. Od kliknutí na otevření projektu byl před editací zadání i po ní stav backendu `quick/indexing` (735 a 758 ms); zveřejněnou rychlou mapu s 774 položkami a `Focus.ts` test pozoroval v UI za 2 616 ms. Samostatně spuštěná hluboká mapa s jednou instrukcí byla pozorována za 4 173 ms. Po úpravě souboru audit konkrétního běhu vynechal starou položku jako `changed`; nová generace měla nový symbol a správný hash. Časy jsou pozorované od kliknutí na tomto stroji, zahrnují kroky UI a periodické čtení stavu; nejsou samostatným měřením výkonu workeru. Test ověřuje jednu přímo změněnou položku a používá testovací model. Úplná sada po přidání tohoto desktopového testu znovu neběžela.

Na stejném ověřeném balíčku následně prošlo všech osm fází `test:r3-packaged`, včetně Git, non-Git a zrušení. Report je `.r3-artifacts/packaged-AoNfGe/r3-report.json` (SHA-256 `b53c70fd912a32d14221507d0f69e3007651bb1417a71d869fbbb264b5ee5785`).

Doplněné testy simulují starší verzi výchozí kontextové politiky při nezměněných souborech a `.codrynignore`. Po opětovném otevření databáze nesmějí staré odvozené položky mapy, vnořené instrukce, reference a TypeScript výsledek proniknout do nového kontextu; po obnově je mapa dostupná s aktuální revizí. Cílená sada obou souborů prošla 12/12. Jde o simulaci rozdílného otisku, nikoli upgrade mezi skutečnými buildy. Změna výchozích pravidel vyžaduje ruční zvýšení konstanty verze; FR-CTX-17 proto zůstává otevřené. Prošly kontrola typů infrastruktury, lint a závislosti; úplná sada po doplnění těchto testů znovu neběžela.

Cílené Git testy a test panelu prošly 10/10. Nad skutečným lokálním repozitářem ověřily asymetrický stav vůči upstreamu, zachování indexu a referencí při čtení, přejmenování a jeho diff a odmítnutí stage/unstage běžného souboru po externí změně při zachování novějšího indexu. Test panelu doplňuje zobrazení upstreamu, počtů a obou cest přejmenování. V této době přejmenované položky nepovolovaly stage/unstage; pozdější opravu popisuje další odstavec. FR-VCS-04/05 a 13 jsou v matici upřesněny podle dřívějších důkazů; u zákazu prázdného commitu jde o kontrolu implementace, nikoli o novou samostatnou aserci.

Následná oprava doplnila unstage staged přejmenování obou cest v dočasném indexu a stage následné změny samotného cíle. Cílené regrese ověřily zachování ostatních staged a pracovních souborů, odmítnutí zastaralého stavu, překročení projektu, `.codrynignore` a kolize s potomkem původní cesty. Neobvyklé kombinace dvojic cest zůstávají jen pro čtení; starý zdrojový adresář a nadměrný výstup kontroly kolizí mohou vést k bezpečnému odmítnutí. FR-VCS-11 zůstává otevřené. Integrační Git běh nově porovnává uložený výchozí HEAD, branch a neprázdný status s hodnotami před spuštěním. Úplná sada po změně prošla 825 testů, 4 byly přeskočeny (133 souborů prošlo, 3 byly přeskočeny).

Nově sestavený a ověřený balíček prošel R3 packaged 8/8 (`.r3-artifacts/packaged-Xl87OG/r3-report.json`) a samostatnými desktopovými scénáři Git, otázky, reference a mapa 4/4. Jeho zdroj má SHA-256 `679aee9c89f7fff4d94dfae827efa07e43ef1b80e178f53acd7bb4bf3a02c9d6`, ASAR `5959c6b5ddfab8d812b3ca66324783720d0edc54b99c8fee5ab4fa375eceb29b` a EXE `e09f8fd0c9d57fdbfea4ab64496225ff0f533f276536e588fbe8fb952093a0cd`. Identita byla ověřena před desktopovými kontrolami i po nich.

Git panel nyní vysvětluje, proč nelze přepnout větev; důvod je viditelný a propojený s volbou větve i tlačítkem. Komponentový test pokrývá necommitnuté změny, aktivní běh, podadresář, chybějící první commit a důvod backendu. Úplná sada po úpravě prošla 830 testů, 4 byly přeskočeny; desktopový Git průchod prošel 1/1. Ověřený nový balíček má zdroj `5330a545c8b60dfdbab865d198500e476fb48e00fb62ac0442fff51d0e751e2f`, ASAR `7f3635fad28f6aa929e02d0ada53b29d3282bb4b7dc922d90fe93934a48c03ce` a EXE `cd14fd362f07318494d16dce87e0f0bf57fa02e1d2340de1b94fcdae94c774a7`.

## Git historie — 6. prosince 2026

Detail commitu zobrazuje víceřádkovou zprávu a seznam změněných souborů; merge se porovnává s prvním rodičem. Přístup je omezen na hash z aktuálně vypočtené stránky projektové historie a kontrolovaný snapshot. Cesty se filtrují podle stejné kontextové politiky; volnou zprávu zpracuje existující redakce známých klíčů a rozpoznaných přiřazení před zkrácením na 16 KiB UTF-8. Seznam cest má samostatný limit 250; extrémní výstup nad procesní limit může být odmítnut. Git log výslovně zakazuje follow a zobrazuje relevantní merge i pro otevřený podadresář; rodiče se načítají ze skutečných commitů.

Cílená sada historie, panelu a kontraktů prošla 29/29 před doplněním omezení Git logu. Po něm prošly tři dotčené integrační scénáře a samostatná regrese podadresáře. Desktopový test na čerstvém balíčku prošel 1/1 se skutečným merge, oběma rodiči, zprávou a souborem. Balíček má zdroj `400318c5fde8528cea3cbea47d6fc19b0146e0d71fe6daa318588384cb806a64`, ASAR `c88d18cab2b0a5485e0a06da960cac79b6dd1f5acd604648e9b761b44a9e4250` a EXE `82332c0ea4fcaf2b2cbb604118908bbaa091a8107aa23ad01b241095dcc133b8`. Prázdný detail a překročení limitu se rozlišují; toto není živý modelový ani autorský průchod.

Po dokončení úprav historie prošla úplná sada 835 testů, čtyři byly přeskočeny; ze 136 souborů prošlo 133 a tři byly přeskočeny. Dřívější úplný běh se při přerušení relace nedochoval, proto nebyl započítán.

Samostatný komponentový test následně ověřil automatické obnovení Git panelu po externí změně: staré potvrzení zmizí a nové používá nový snapshot. Test používá řízené hodiny a náhradu IPC; prošel 1/1, ostatní případy byly odfiltrovány. Backendové odmítnutí zastaralého indexu je doloženo samostatným desktopovým Git průchodem. Úplná sada po doplnění tohoto samotného testu znovu neběžela.

Detail běhu má nový komponentový důkaz oddělení výchozích uživatelských změn a agentního diffu nad stejným souborem. Samostatné integrační testy ověřily bezpečně omezený detached HEAD a nedostupný Git; panel při chybějícím programu výslovně vysvětluje, že Git operace nelze provést. Cílené testy prošly: detail 1/1, Git stavy 2/2 a zobrazení nedostupnosti 1/1; ostatní testy v těchto příkazech byly odfiltrovány.

Rozšířený skutečný Git běh ověřuje, že po dokončení úkolu zůstal stejný HEAD, branch i seznam lokálních větví. Cílený běh mimo sandbox prošel 1/1, sedm testů bylo odfiltrováno. Dva předchozí pokusy skončily již při čekání na schválení příkazu; nejde o další úspěchy. Samostatný důkaz schváleného či zamítnutého vytvoření větve zůstává otevřený.

Společná regrese po doplnění omezených Git stavů a vysvětlení nedostupného programu prošla 840 testů, čtyři byly přeskočeny. Následně typová kontrola našla chybný parametr v testu detailu; po opravě tohoto samotného testu prošel cílený průchod znovu 1/1, úplná sada se neopakovala. Nový balíček prošel desktopovými Git a Git historie scénáři 2/2; jeho zdroj má SHA-256 `60338d28d26fcf70d6760b5b586b6746d36f50c281ab0c50b05c1171e5d4f070`, ASAR `08490aa712b5354f69979831399e0cc8eb46b7e6a46ba199e33f5c8ea2284d26` a EXE `7c8876ceccb69c17b6e35b4f2084dbcc6d6739eb9c24a3aaf0c881ec3328a8e5`.

## Konvence commit zprávy a schválení větve — 6. prosince 2026

Návrh commit zprávy používá redigovaný staged diff a případné povolené konvence z indexové verze kořenového `AGENTS.md` otevřeného projektu, nikoli jeho nepřipravené změny. Konvence jsou omezené na 4 KiB a předané jako nedůvěryhodná data pro formát. Režim poskytovatele, souhlas a redaktor se načítají uvnitř společného lease. Diff a konvence pocházejí z ověřené kopie indexu a pevného HEAD, případně prázdného stromu před prvním commitem; submoduly jsou omezené na identitu reference. Cílené testy pokrývají změny indexu, redakci, ignorovanou cestu, první commit, přepnutí režimu a konfiguraci submodulu.

Kopie indexu v systémovém TEMP je při běžném dokončení, chybě či zrušení odstraněna a její hash se kontroluje před a po každém čtení. Po tvrdém pádu může zůstat v TEMP. Kontroly nedokládají ochranu proti úmyslnému přepsání a obnovení kopie procesem se stejnými právy mezi kontrolami; práva TEMP a případná zbylá kopie jsou provozní hranicí. Konkrétní Git větev se v samostatném testu vytvoří až po jednorázovém schválení; zamítnutý příkaz nemá záznam spuštěného procesu. Společný cílený běh obou integračních souborů prošel 23/23.

Po sestavení prošla úplná sada 844 testů, čtyři byly přeskočeny; desktopový Git a historie prošly 2/2. Po následné opravě nepoužitého parametru v testovacím poskytovateli prošel dotčený test znovu 1/1; úplná sada se po této samotné úpravě testu neopakovala. Ověřená identita sestavení: zdroj `cdb68d24e92cf390b76dde22f93a4189dec3f09e07eca48f46e0ceeac47f8147`, ASAR `01d3f3b69ba83633a20fd81fd8d932e8a4cf83aa1863bb16d95399280c6fa48b`, EXE `f5c2b89997ebacb2390bb20df2c09bda16956f9dd400d47426c65a17b7452c54`.

## Git režim při otevření — 6. prosince 2026

Explicitní otevření uloží poslední zjištěný Git režim k projektu; seznam a načtení projektu dál vracejí čerstvě zjištěný stav. Migrace 17 u starších záznamů ponechává původní režim neznámý až do úspěšného otevření. Neúspěšné či zrušené otevření uloženou hodnotu nepřepisuje. Cílená sada projektové služby, perzistence a migrací prošla 38/38. Tento záznam představuje poslední otevření, nikoli samostatnou historii všech otevření.

Rozpracovaný audit FR-VCS-20 nebyl zařazen do sestavení: lokální kopie patche je v `.r3-artifacts/r4-git-audit-wip-2026-12-06.patch` (SHA-256 `281221bbf470d6241018e2192c573e2b24f02051034488e661425641fb635478`). Nezávislé review zjistilo, že po tvrdém pádu hosta může jeho Git proces ještě zapisovat, zatímco zámek profilu už je uvolněn. Dokončení vyžaduje bezpečné vlastnictví a ověření ukončení procesu napříč propojenými worktrees i profily; existující Git locky nelze bez důkazu vlastnictví automaticky mazat. Patch není dokončené řešení a FR-VCS-20 zůstává otevřené.

Následně zrekonstruovaný audit a koordinace agentních běhů jsou zatím nezapojené prototypy. Společný cílený běh koordinátoru, agent-run a auditu prošel 27/27, po starším běhu 39/39. Staré auditní akce zůstávají blokované a nejistá registrace agenta selhává uzavřeně; produkční zapojení stále chybí a FR-VCS-20 zůstává otevřené.

Po této změně prošla úplná sada 844 testů, čtyři byly přeskočeny; 134 souborů prošlo a tři byly přeskočeny. Nový balíček prošel desktopovými Git a Git historie scénáři 2/2. Ověřená identita: zdroj `cdb68d24e92cf390b76dde22f93a4189dec3f09e07eca48f46e0ceeac47f8147`, ASAR `01d3f3b69ba83633a20fd81fd8d932e8a4cf83aa1863bb16d95399280c6fa48b` a EXE `f5c2b89997ebacb2390bb20df2c09bda16956f9dd400d47426c65a17b7452c54`.

## Proveditelnost obnovy Git procesu — 7. prosince 2026

Runner byl ověřen na Windows 11 Pro proti dvěma dostupným instalacím: Git for Windows 2.55.0.windows.5 s přímým `mingw64` executable a 2.56.0.windows.4 s `ucrt64` executable. U každé odpovídal wrapper verzi přímého Gitu. Sedm scénářů ukončení procesu prošlo; jedenáct příkazů add, restore --staged, rm --cached, write-tree, UTF-8 commit-tree na stdin, update-ref, checkout a branch skončilo pod omezeným Job Objectem úspěšně a repo zůstalo čisté. Skutečný přímý Git proces se v obou bodech před GO ukončil po uzavření vlastníka; nezávislé wait handles signalizovaly konec a HEAD, větev, hash indexu, soubory i status zůstaly shodné. Pětisekundový limit nepřekročilo žádné měřené volání. Maximum celkového chráněného volání včetně startu workeru, přípravného zápisu a ověření ukončení bylo 1 041 ms pro 2.55 a 1 166 ms pro 2.56; samotný příkaz Git dosáhl maxima 38 ms a 82 ms. Podrobné oddělené [evidence 2.55](evals/r4-git-ownership-probe-git-2.55.json) a [evidence 2.56](evals/r4-git-ownership-probe-git-2.56.json) neobsahují lokální cesty ani PID. Znovuspustitelný [runner](../scripts/spikes/r4-git-ownership-probe.mjs) přijímá explicitní wrapper, přímý executable a cestu výstupu.

Pád hosta a workeru po GO je prokázán na řízeném PowerShell procesu; přímý Git je při kontrole nezměněného stavu ukončen ještě před GO, nikoli uprostřed mutace. Záznam přípravy je fsyncovaný JSON fixture, což neprokazuje SQLite `synchronous=FULL`, trvalost položky adresáře při výpadku napájení ani produkční obnovu napříč profily. Ověření pokrývá dvě dostupné instalace, nikoli dosud výslovně určenou úplnou matici podporovaných verzí. Tyto hranice brání uzavření produkčního FR-VCS-20; výsledky se nesmí vydávat za ověření koordinátoru Codrynu ani fáze 2–5 plánu.

## Průběžné připojení přepnutí větve — 7. prosince 2026

Sdílená registrace agentního běhu a chráněné přepnutí větve jsou rozpracovaně připojené. Zdrojový dvouprofilový test ověřil odmítnutí přepnutí při aktivním agentovi, nezměněný HEAD/index/pracovní soubor a úspěch po dokončení a novém načtení. Samostatná regrese odmítla ruční změnu i těsně před povolením startu procesu. Nový balíček prošel třemi desktopovými scénáři: přepnutí větve, dosavadní Git a otázky. Jeho zdroj má SHA-256 `8ba1a36219968de3769d5ed6898edb15e8c89413163e3be8e86423b61c9702dd`, ASAR `28f8541cee1e550b13846fa81904637fb802a3a9a1af0fbddaf5ad86aacadfba` a EXE `2a4b50585dd8d2689fe1fc94f159145fb2e1e2cfbf1ea8222c229ee59d7e78b3`. Typy, lint a kontrola závislostí prošly (416 modulů / 1 503 vazeb).

Úplná sada po předchozích změnách neprošla: 872 testů prošlo, 9 selhalo, 4 byly přeskočeny a dva pracovní procesy nenastartovaly v limitu. Git scénář opakovaně hlásil zastaralé ověření kvůli interní koordinační databázi; po úzké opravě pozorovatele a regresním testu prošel samostatně. Secret probe prošel samostatně 2/2 a devět dalších dotčených souborů při opakování s jedním workerem prošlo 114 testů, jeden byl přeskočen. Tato samostatná opakování nejsou novým úspěšným během celé sady.

Ochrana stage, unstage a commit ani agentní vytvoření větve zatím nejsou připojené. Obnova záznamu agenta po pádu a úklid vlastněných Git locků nejsou dokončené; nejistý záznam zůstává blokující. Podporovaný rozsah přímých instalací Gitu je omezený a předchozí klienti vyžadují bezpečný přechod. FR-VCS-20 a celé R4 zůstávají otevřené. Zápisy přes obecný schválený shell nejsou zahrnuté do záruky sdílené brány.

## Opakovaná živá série v3 — 22. listopadu 2026

Předem zmrazené měření dosáhlo 5/6: ukládání s otázkou 1/2, Git oprava po neúspěšných testech 2/2 a navazující chat s novým zdrojem 2/2. První slot zastavil pevný strop konzervativní rezervace před testy; zůstává ve výsledku a nemá náhradní pokus. Všech 43 placených požadavků má známou spotřebu, všech 36 návrhů bylo platných a obsloužených backendem. [Report a limity](r4-eval-report.md) · [Souhrn všech šesti slotů](evals/r4-live-reliability-v3-summary-2026-11-22.json)

Po cenové korekci prošly host offline 3/3, cílená sada 38 passed / 1 skipped a typy/lint/závislosti (405 modulů / 1 383 vazeb). Úplná sada po dřívější opravě jednoho testu znovu neběžela. Měření není nové packaged GUI ověření ani osobní přijetí a neuzavírá obecnou spolehlivost, FR-LLM-12, AC-O1-25 či celé R4.

## Aktuální balíček — 22. listopadu 2026

Po změnách modelové historie, předávání kroku a bezpečného návodu pro patch byl desktop znovu sestaven. Zabalená aplikace prošla R3 kontrolou 8/8 (`.r3-artifacts/packaged-GFZcjA/r3-report.json`); ověřený zdroj `2d119a4616c7caa351c5e78531d616b0cf11ac1558e295c06772d10d55bdc89e`, ASAR `4b1cc5a1301a4bc462223b648a14946acc28139d6adf55c5e91a2815b1672ba9`, EXE `b0691c3ee235c1077ae43ea82923ca3ad3f5ec9b41ff80a9915b419170f91113`. Kontrola typů, lint a závislostí prošly (405 modulů / 1 383 hran). Úplná sada 798/4 skipped níže předcházela pozdějším úpravám; ty pokrývají cílené regrese a nejde o nové úplné R4 přijetí. Stav živého modelu a omezení měření jsou v [eval reportu](r4-eval-report.md).

## Doplnění instrukce modelu — 21. listopadu 2026

OpenAI adapter dostal obecný pokyn pro zvolený postup, relevantní kontroly, oprávnění, pravdivé ukončení a redigovaná historická volání. Backendová oprávnění a pravidla ověření zůstávají rozhodující. Provider kontrakt a navazující modelový tok prošly 31/31; typecheck, lint a hranice závislostí prošly (405 modulů / 1 383 hran). Nezávislé review ověřilo pořadí instrukcí, hranice nástrojů u planning/verification a párování stale volání. Omezený živý průchod a jeho hranice jsou v [eval reportu](r4-eval-report.md).

Nový finální balíček prošel R3 8/8 v `.r3-artifacts/packaged-7sNfSl/r3-report.json`; ověřený zdroj `dd8d066b3be66f42e4e74660856676df8009db5f74d4f166ebaf756e50a6e7fe`, ASAR `0c52a3e90546719293de19333d21c119c3423f12d17b883f1c43309556f2f86f`, EXE `f79a656f79bb8ebf674b02beaf94e4c016335733e85dfa76bf0e7d4f2b456973`. Úplná sada 798/4 skipped uvedená níže předcházela této jedné změně adaptéru; pro aktuální verzi platí cílená regrese výše.

## Oprava modelové historie — 21. listopadu 2026

Při invalidaci zdrojů se trvale chrání tehdejší historické tahy a invalidované výsledky. Novější čerstvá čtení zachovávají své argumenty a výsledky; staré argumenty patchů zůstávají redigované. Změny politiky, souběžné úpravy, návrat politiky i obnova po otázce mají cílené regrese. Bezpečnostní review vyžádalo doplnění trvalé invalidace výsledků příkazů a zachování markerů po obnovení. Hranice historie předpokládá současný model postupného přidávání tahů, nikoli přeuspořádání nebo zkracování.

Testy freshness, navazujícího modelového toku a otázek prošly 17/17; kontrola typů, lint a hranice závislostí prošly (405 modulů / 1 383 hran). Úplná sada skončila 798 passed / 4 skipped ve 136 souborech (469,65 s). Offline eval po opravě prošel 9/9. Omezený živý eval prošel prvními dvěma úlohami v Git a non-Git režimu; sedm dalších zastavil rozpočet před prvním požadavkem. Podrobnosti a limity jsou v [reportu](r4-eval-report.md).

Nově sestavený balíček prošel R3 8/8 (`.r3-artifacts/packaged-n4FsXb/r3-report.json`) a TS workerem (`.r3-artifacts/r4-ts-worker-rv41Ae/r4-typescript-worker-smoke.json`). Ověřená identita: zdroj `09f09211dda5b397e57efa762a3c06c25589825a17477dc38454766fc5efe546`, ASAR `e4018c0a1301ee01210f55fcd139c155a6123a963c3ce21d2878513f87a35285`, EXE `3d37a2cdfe213883e59024cb82b84707de4930ccd9e27c2020122e3f9b2c8328`. Celé R4 a osobní přijetí zůstávají otevřené.

## Doplnění evidence — 21. listopadu 2026

Byly doplněny integrační test Git stavů a diffů, samostatná kontrola jejich projekce v panelu a regrese změny politiky při TS dotazu a obnově repo mapy. Cílené testy Git workflow prošly 6/6, panel 2/2 a TS runtime/mapa 10/10. Test eval fixture potvrzuje úplný pozorovaný rozsah běžného případu a jeho záměrnou neúplnost u ignorované cesty.

Po úpravách prošly kontrola typů, lint a hranice závislostí (405 modulů / 1 383 hran). Úplná Vitest sada skončila 792 passed / 4 skipped v 136 souborech (467,85 s). Hláška `R0 smoke startup failed.` pocházela z očekávaného odmítnutí neplatné junction v testu startu, nikoli z neúspěšného testu sady. Přeskočené packaged kontroly byly doplněny samostatně na existujícím balíčku: R0 11/11 v `.r0-artifacts/packaged-NzOBtl/r0-report.json`, R2 prošel v `.r2-artifacts/packaged-5g9tbg/r2-report.json`. Identita balíčku se shoduje se zdrojem `d2bde68019763b4056ae4a33553bffbb89d481c4e7ae6d2455e10604d8c752b7` a ASAR `6418032f00a2f56e9e20a170a111ea2e1118325c099eda119bca5383fa2d19ad`; produkční zdroj se tímto přírůstkem neměnil.

Node testy eval brány, omezené oracle a bezpečného výstupu prošly 9/9 s jedním přeskočeným testem symlinku: Windows odmítl jeho vytvoření. Kontrola hardlinku a cesty mimo cílový adresář prošla. [Vizuální protokol](evidence/r3-r4-visual-pass-2026-11-21-v1.md) zaznamenává omezený průchod stejného balíčku. [Eval report](r4-eval-report.md) zachovává oba živé neúspěšné pokusy a výsledek offline regrese. R4 ani osobní přijetí tím nejsou uzavřené.

Implementace dodává `FR-CHAT-06` dříve a pokrývá výběr historie z `FR-CTX-01/02`.

- Jednotkové testy ověřují pořadí zpráv a rolí, strop osmi dvojic, 32 KiB UTF-8 a důvod při vynechání nadlimitní poslední dvojice.
- Testy nad skutečnou SQLite ověřují izolaci chatu, aktuální zprávu jako hranici výběru, přerušenou odpověď, neúspěšný běh, nový úspěšný pokus a chybějící koncovou odpověď.
- Dva integrační průchody s testovacím modelem v projektu s Gitem i bez něj ověřují druhý požadavek ve stejném chatu. Model dostane dokončenou výměnu se zredigovanou chráněnou hodnotou a při novém čtení získá změněný obsah souboru. Aktivita ukáže dvě použité zprávy.
- Test adaptéru zachytí požadavek pro OpenAI a ověří pořadí položek, role, poučení o starém obsahu, zachování vazby na nástroje aktuálního běhu a `store:false`.

Živý průchod s OpenAI zůstává samostatným důkazem. TypeScript ověřování a zbývající akceptační kroky repo mapy a Gitu se posuzují podle jejich plánů.

## Ověřování změn v TypeScriptu

Offline scénář pro `FR-TERM-04/05/06` a část rozpoznání z `FR-TS-01` proběhl přes desktopový backend v projektu s Gitem i bez něj. Testovací model dostal přesné návrhy a požádal jednotlivě o povolení všech pěti kontrol. Po chybném testu opravil zdroj. Změna dalšího zdrojového souboru mezi kontrolami zneplatnila předchozí kontrolu a nový běh kontroly obnovil stav ověření. Úprava poznámky mimo rozsah stav zachovala. Vrácení změny obnovilo původní hash měněného souboru.

Strukturní dotazy `FR-TS-02..08` a jejich eval `AC-O1-13` mají vlastní plán. Pozdější doplnění invalidace pracovního prostoru podle `AC-O1-24` jsou uvedena níže; oddělený placený průchod zůstává otevřený.

## Strukturní dotazy TypeScriptu

Úlohy `FR-TS-02..08` pokrývají jednotkové a integrační testy nástroje, omezeného hostu a běhu agenta. Testy ověřily dostupnost běžného čtení a hledání po selhání pracovního vlákna, stav `stale` po souběžné úpravě, syntaktický režim po rozbité konfiguraci a odmítnutí ignorovaných cest.

Pro `AC-O1-13` vznikla pevná sada 20 dotazů v commitu `185337d`, před měřením. Ze sady se přesně shodlo 19 výsledků z 20. U `refs-alias` vrátil TypeScript navíc skutečný alias reexportu `doubled` na `src/index.ts:1:23`, který ruční očekávání vynechalo. Očekávání bylo pro vyhodnocení zachováno. Úplné hodnoty, všechna porovnání a identitu měření obsahuje [protokol](evals/r4-ts-queries-report.json).

Samostatně evidovaný průchod během souběžných kontrol skončil 17/20. Dva dotazy na definici překročily pětisekundový limit pracovního vlákna a vrátily omezený výsledek. Třetí neshodou byl stejný reexport. Limit zůstal zachován. [Protokol souběžného průchodu](evals/r4-ts-queries-report-concurrent.json)

Cílená sada kontraktů, hostu, workeru a runtime prošla 19/19. Dva testy vyhodnocovače prošly 2/2. Úplná sada před opravou čtení archivu pouze v ověřovacím režimu prošla se 754 úspěšnými a dvěma přeskočenými testy. Obsahovala ověření zabalených R0 a R2.

Po opravě čtení archivu prošly kontrola typů, lint i kontrola hranic závislostí. Na stejném finálním balíčku prošel přímý ověřovací scénář strukturního workeru, všech osm fází R3 a oba cílené testy zabaleného R2 a R4. Worker v zabalené aplikaci našel deklaraci funkce `duplicate` na `src/math.ts:1:17`. Lokální protokoly jsou v `.r3-artifacts/r4-ts-worker-GnALeD/r4-typescript-worker-smoke.json` a `.r3-artifacts/packaged-iKpzMc/r3-report.json`. Binární balíček zůstal lokální.

Otisky SHA-256 finálního balíčku

- Zdroj `91e5ed6999e80804cdc3bf7566c921a38b1739bdde0c02cb7fea3cf6f95b8e69`
- Archiv ASAR `58b599a1251bc4bd09397e9021a2287f70e407e4aea8851302c275da4d5d2279`
- Worker `9830cdd07335b07f314f311bc946990e17834fc68f981beec6ffa4ca0a810d19`

## Revize pracovního prostoru a lokální Git

Implementace je v commitech `2d8c168` a `e5782eb`. Cílené kontroly proběhly offline nad dočasnými projekty.

- `npx.cmd vitest run --project host-integration backend/infrastructure/test/git-workflow.test.ts` prošel 4/4. Testy ověřily hranice projektu v podadresáři většího pracovního stromu, rozlišení změn v indexu a na disku, přidání a odebrání souboru z indexu, zobrazení historie a přepnutí čisté lokální větve. Desktopový backend s testovacím modelem dostal jen změny z indexu. Test doložil zachování původního commitu po externí změně indexu, samostatné potvrzení upravené zprávy a odmítnutí repozitáře s externím Git filtrem.
- Testy revize pracovního prostoru a zámku prošly 2/2. Ověřily původ změny, odmítnutí staré revize, opakování stejné mutace po novém otevření úložiště, souběh různých klíčů a uvolnění fronty po zrušení nebo chybě. Testy klasifikace a aktuálnosti ověření prošly 5/5. Změna nebo doplnění souboru s testovacími daty v pozorovaném rozsahu zneplatní dřívější výsledek bez ohledu na příponu.
- Samostatný test panelu prošel 1/1. Test zabalené aplikace `tests/desktop/r4-git.test.ts` prošel 1/1 na finálním balíčku. Ověřil přidání do indexu, náhled změn a místní commit až po výslovném potvrzení.

V původním balíčku opakovaně selhal chráněný zápis ve scénáři R3 s Gitem. Zápis skončil chybou `R2_GUARD_OPERATION_FAILED` ještě před vytvořením záznamu o připravované změně a scénář nedošel ke schválení příkazu. Oprava `5ef7d18` vrátila sdílenou koordinaci zápisu a pozorování disku. Po ní znovu platí, že desktop provádí chráněné zápisy v témže projektu postupně. Test výchozího Git stavu v `94ac652` ověřuje rozpoznání nadřazeného pracovního stromu i omezení zobrazených změn na otevřený podadresář.

Finální kontrola typů, lint a kontrola hranic závislostí prošly. Graf závislostí měl 379 modulů a 1 263 hran. Úplná sada měla 760 úspěšných a dva přeskočené testy, včetně scénářů R0 a R2 s čerstvě sestavenou aplikací. Na témže balíčku prošlo všech osm ověřovacích scénářů R3 a ověření strukturního dotazu TypeScriptu. Lokální záznamy jsou v `.r3-artifacts/packaged-EQClVN/r3-report.json` a `.r3-artifacts/r4-ts-worker-Lf7gFs/r4-typescript-worker-smoke.json`.

Otisky SHA-256 ověřeného balíčku

- Zdroj `ee457ff6c52a3d481b472991435ebd431212f1a69b2c1bc65d7a7ac1fdc8a401`
- Archiv ASAR `25fe75bfb9ba8d0d9318062578da05934e2f547f8bbb4fc1e51cd08f960eb0d8`

Přepnutí větve používá ochrany Gitu při zápisu do pracovního stromu. Vyžaduje znovu potvrzený čistý stav celého stromu a existující podporovanou lokální větev. Souběžný externí proces přesto může posunout referenci nebo upravit pracovní strom mezi poslední kontrolou a příkazem. Commit používá zámek indexu a porovnání očekávaného hashe reference přímo při zápisu. [Kontrakt lokálního Gitu](superpowers/specs/r4-local-git.md)

Tento původní průchod serializoval zápisy v témže projektu a ještě neměl samostatný migrační a balíčkovací důkaz. Pozdější doplnění níže tyto mezery řeší. Obecný test může číst i vstupy mimo pozorované cesty; důkaz platnosti se vztahuje k pozorovaným vstupům. Desktop při aktivním běhu nadále blokuje lokální Git mutace globálně.

## Trvalé otázky a vestavěné postupy

Přírůstek z 18. listopadu 2026 ukládá otázku a čekající krok atomicky, uvolňuje runtime během čekání a po odpovědi pokračuje se stejným runId, počtem kroků a sadou změn. Restart v nejistém bodě po přijetí odpovědi vyžaduje bezpečnou obnovu. Před pokračováním se sestaví aktuální kontext a dřívější data nástrojů označí jako zastaralá. [Rozhodnutí o checkpointu](decisions/0008-r4-question-checkpoints.md)

- `backend/infrastructure/test/question-runtime.test.ts` prošel 5/5. Pokrývá opakovanou odpověď, restart desktopu, dřívější patch bez replay, odmítnutí otázky, následné samostatné oprávnění příkazu, zrušení a uvolnění projektu po přerušení v nejistém bodě.
- Testy schema/persistence prošly 2/2 a test otázkové karty 1/1. Kontrakt adaptéru má regresi obnovení původních identit již dokončených function callů do nového adaptéru.
- Registry manifestů a katalog prošly dvěma kontraktními testy. `builtin-workflows.test.ts` prošel 4/4 v Git i non-Git projektu. Plánování má čtecí nástroje, ověřování používá skutečný příkaz až po samostatném schválení.
- `tests/desktop/r4-questions.test.ts` prošel 1/1 v sestavené aplikaci. Ověřil obnovu rendereru i desktopu při čekající otázce a nové samostatné povolení příkazu po odpovědi.

Na finálním balíčku prošlo osm scénářů R3 a strukturní dotaz TypeScriptu. Místní protokoly jsou v `.r3-artifacts/packaged-V7v7KO/r3-report.json` a `.r3-artifacts/r4-ts-worker-1hV4gL/r4-typescript-worker-smoke.json`. Závěrečná kontrola typů, lint a hranice závislostí prošly pro 394 modulů a 1 320 hran.

Otisky SHA-256 tohoto balíčku

- Zdroj `a41de13fc3d40ba74175b3f0198ccde9f9c636438e010f1e33d39eb470fe0014`
- Archiv ASAR `8e58fd6cd51bc9d0c20c4a9ee72944d46ca9609cf59d733eecfbdd3f2cce63e1`

První úplná regrese měla 772 úspěšných, dva přeskočené a tři neúspěšné testy. Dvě selhání byla v testových kontrolách po přidání ovládacích prvků a projekce čekajícího příkazu. Jejich úzká oprava prošla 9/9. Třetí případ narazil na obsazený dočasný adresář při úklidu procesního testu. Izolované opakování souboru prošlo 4/4. Závěrečná úplná regrese na aktuálním balíčku měla 775 úspěšných a dva přeskočené testy.

Zafixovaný offline eval prošel 9/9 a má vlastní [protokol](r4-eval-report.md). Rozšířený živý eval a skutečný uživatelský průchod čekají schválený rozpočet. [Úplná matice 108 M/O1 požadavků a 31 AC](r4-requirement-matrix.md) zachovává otevřené brány včetně dřívějších mezer R3. Celé R4 zůstává otevřené.

## Kontext dalších modelových tahů

Doplnění z 18. listopadu 2026 nově sestavuje omezený kontext před každým dalším tahem produkčního R2/desktopového běhu. Změněná nebo znovu zakázaná reference se vynechá s důvodem. Jednorázová výjimka se při dalším sestavení znovu nespotřebuje. Dřívější souborové výřezy, hledání a TS výsledky projdou kontrolou aktuálního pozorovaného obsahu a politiky. Při chybějícím důkazu se odesílá pouze označení zastaralého výsledku. Role a call ID zůstávají spárované a hotové nástroje se neopakují.

Testy `model-turn-context.test.ts` a `model-turn-freshness.test.ts` prošly 5/5. Ověřily čtyři navazující tahy po změně pravidel bez znovuobjevení starého obsahu, změnu po vlastním patchi, ruční změnu a původní i následné použití jednorázově povoleného výřezu. Sedm cílených regresí otázky a skutečného Git/non-Git cyklu schválení, kontroly a návratu prošlo. Audit zachycuje skutečný kontext každého tahu a projekce ukazuje nejnovější sestavení.

Kontrola typů všech workspace prošla. Nová konsolidovaná regrese a identita balíčku po doplnění koordinace a ověřovacího rozsahu jsou uvedeny níže. Ochrana posuzuje stav před odesláním požadavku. Externí změna během již probíhajícího vzdáleného požadavku zůstává samostatnou hranicí.

## Koordinace skutečných prostředků

Sdílená mutační fáze dovoluje různé soubory v témže projektu zapisovat souběžně. Kanonický zámek konkrétního souboru trvá po celou životnost guardu a vztahuje se i na návrat změn. Úplné pozorování drží výhradní fázi a čekající pozorovatel zabrání předbíhání novými mutacemi. Indexová kontrola konfliktu používá doslovný pathspec bez úplného čtení pracovního stromu.

- `resource-barrier.test.ts` prošel 2/2 pro férovost, omezené fronty, zrušení a chybu.
- `native-independent-writes.test.ts` prošel 2/2: skutečné souběžné guardy sourozeneckých souborů a dva R2 aktéři, jejichž zápisy oddálí úplný observer. Původní `guarded-writer.test.ts` prošel 13/13 včetně ochran rodičovského přejmenování, junction a oplock.
- `database-coordination.test.ts` prošel 1/1: dva procesy migrují starší schéma a dva openy v jednom procesu koordinují zálohu podle kanonické DB cesty. Jediná záloha napříč procesy se neprohlašuje.
- `scripts/native-resource-lock.test.mjs` prošel 1/1 pro dva balíčkovací procesy a uvolnění po chybě. Zámek omezený časem chrání skutečný package-r3 vstup až po finální metadata. Pomocník předpokládá jeden běh CLI na proces.

Po změně koordinace prošly oba původní skutečné R3 Git/non-Git průchody (2/2, ostatních devět testů příkazu bylo vynecháno filtrem).

Tato evidence používá místní Windows fixtures. Konsolidovaný nový balíček a úplná sada jsou doloženy níže; celý obecný koordinační a víceagentní produkt tím není uzavřený.

## Přesný pozorovaný rozsah kontrol

Nový důkaz vyžaduje přesný marker `bounded-project-inputs-v3` v aktuálním i uloženém rozsahu. Starší záznam neztrácí původní běh ani výsledek, ale je označen jako zastaralý. Uživatelsky ignorovaný běžný vstup, kolize názvu souboru s metadaty, alias, binární či nadlimitní vstup neumožní úplnou klasifikaci. Úspěšná zpráva uvádí stejné pozorované vstupy projektu.

Scope/classifier/store regrese prošly 9/9. Skutečný `r4-ts-workflow.test.ts` non-Git scénář prošel 1/1 (druhá varianta vynechána filtrem), včetně schválení skutečných příkazů, původního selhání, opravy, invalidace při změně a doplnění dat bez zdrojové přípony a návratu. Vnější změna zachová důkaz jen pro nezměněné pozorované vstupy po novém posouzení hashů. Pevně chráněné adresáře, tajné soubory, libovolné externí vstupy a závislosti obecného shell příkazu se tím neprokazují. `AC-O1-24` posuzuje deklarovaný rozsah recordu; obecné sledování běhového I/O není implementováno ani tímto výsledkem prohlašováno.

První nové packaged pokusy `.r3-artifacts/packaged-gO4gpk` a `packaged-y0GxDU` zůstávají neúspěšné. Druhý bezpečný protokol určil `workflow-git / revert / TimeoutError`: sdílených 25 sekund vypršelo po dokončeném a ověřeném pětikrokovém běhu, před auditním voláním samotného návratu. Fixture vznikla v 14:47:31 UTC, běh skončil v 14:47:49.605 a timeout v 14:47:56. Skutečný zdrojový TS cyklus včetně návratu prošel za 35,85 s. Po přidání opakované validace kontextu má pouze testovací workflow limit 60 s a nadřazený proces 70 s; ostatní fáze mají původních 25/30 s. Příkazová oprávnění, produktové a worker limity se nemění. Bezpečný trace dalších pevných kroků zůstává dostupný. Finální balíček níže následně prošel včetně návratu změn.

Nová úplná sada měla 785 úspěšných, dva přeskočené a dva neúspěšné testy. Konfliktový test ještě mockoval původní úplné Git inspect místo indexové kontroly; nyní vytváří skutečný unmerged index ve fixture. Druhá regrese zbytečně nahrazovala bezpečný prázdný důvod pádu TS workeru stavem stale. Oprava zachová jen validovaný omezený diagnostický výsledek bez položek, obsahu a hashů. Výsledek s cílovým hashem se dál odstraní. Cílené regrese prošly 4/4 (18 vynecháno filtrem), včetně původního runtime po pádu workeru a změny politiky bez návratu starého obsahu. Poté následovalo finální ověření.

## Finální důkaz doplnění — 19. listopadu 2026

- Úplná regrese prošla: 788 úspěšných, dva přeskočené testy, 135 úspěšných a jeden přeskočený soubor, 522,25 s. Novější test dvou souběžných Git požadavků v `git-workflow.test.ts` prošel samostatně 1/1 (čtyři vynechány filtrem) a není připočten k této jediné úplné sadě. Přesně jeden požadavek provedl stage, druhý byl bezpečně odmítnut a nativní index zůstal koherentní.
- Finální typy všech workspace, lint a kontrola závislostí prošly: 404 modulů / 1 378 hran. Node testy nativního resource zámku a eval bran prošly 5/5.
- Stejný finální balíček prošel R3 8/8 v `.r3-artifacts/packaged-Z6GTyT/r3-report.json`, strukturní TS worker v `.r3-artifacts/r4-ts-worker-zDBZ4y/r4-typescript-worker-smoke.json` a desktopové otázky/reference/Git 3/3 za 54,07 s.

Otisky SHA-256 finálního balíčku

- Zdroj `d2bde68019763b4056ae4a33553bffbb89d481c4e7ae6d2455e10604d8c752b7`
- Archiv ASAR `6418032f00a2f56e9e20a170a111ea2e1118325c099eda119bca5383fa2d19ad`
- TS worker `043c2ac6c915b4c827a2f343421e7be1aa74ca5f70cce6da30bdba1115da04e4`

Přírůstek uzavírá konkrétní mezery čerstvosti před modelovým tahem, koordinace skutečných prostředků a invalidace deklarovaných ověřovacích vstupů. [Matice](r4-requirement-matrix.md) tomu přizpůsobuje FR-CTX-05, FR-COORD-09/10/14 a AC-O1-22/23/24. Zachovává limity změn po odeslání požadavku, nepozorovaných runtime závislostí, jednoho balíčkovacího CLI na proces a samostatných záloh mezi procesy. Živý eval bez schváleného rozpočtu ani osobní přijetí nebyly provedeny. Celé R4 zůstává otevřené; sestavené binární soubory se necommitují.
