# R5 — zrušení inicializace utility runtime, 27. prosince 2026

Stav: po čerstvém review, opravě P2 a opravě testového kontraktu úzká implementace a cílená mocked unit sada v3 prošly: **8 passed / 0 failed / 0 skipped ve 2 souborech**, Vitest 4.1.7 pod Node 24.19.0, duration 3,90 s (test bodies 310 ms), příkaz skončil exit 0. Čerstvý raw report: `r5-init-cancellation-unit-2026-12-27-v3.json`. V2 8/8 za 3,62 s zůstává archivované v `r5-init-cancellation-unit-2026-12-27-v2.json`. Původní 6/6 za 7,49 s zůstává archivované v `r5-init-cancellation-unit-2026-12-27.json`. Typecheck, lint ani nový build nejsou tímto výsledkem doložené. Výsledek není zelený důkaz R4/R5 ani důkaz odstranění původního 60s timeoutu.

## Rozsah a původ nálezu

Navazuje na `r5-git-return-diagnosis-2026-12-27.md`. Historická DB prokázala pět finished jobs/actions a úspěšný pátý change.revert za 1 946 ms. Příčina čekání UI zůstává nezměřená; přenos deadline do inicializace je samostatně prokázaná chyba. Produkční limity 60 s případ / 10 s IPC návrat / 5 s dílčí scan se nezvyšují.

R2 factory nyní přijímá volitelný `initializationSignal`. Již zrušený požadavek odmítne před vytvářením profilu/DB/pozorovatele; po asynchronních přípravách znovu ověří platnost. Úvodní observer.inspect obdrží tentýž původní AbortSignal. Snapshot po zrušení není publikován a nevrací se úspěšně vytvořený runtime. Selhání částečného startu zavře vlastní diskový observer i vlastní DB. Injektovaný observer a sdílená DB zůstávají ve vlastnictví volajícího. Start bez signálu zachovává dosavadní kompatibilitu.

R3 diff/revert utility předává již existující request signal. Nový sdílený scan kombinuje tento signál s původním 5s limitem a tvůrce dočká vlastní cleanup. Připojený další caller může přestat čekat ihned při vlastním abortu; jeho listener se odpojí, nerozbíjí scan původního vlastníka ani nemaže jeho záznam z mapy. Běžící scan s jiným vlastníkem zůstává řízen původním vlastníkem.

Pořadí reverzní mutace, auditu, `actions.finish`, následného refresh a odpovědi UI se nemění. Nepřidává se catch, který by skryl chybu po aplikaci mutace, ani nový result schema. Úspěšný audit mutace sám neprokazuje doručenou UI odpověď. Případný návrh změny postcommit refresh/result kontraktu vyžaduje samostatné produktové rozhodnutí.

## Korekce po review P2

První sada 6/6 používala scanner, který po abortu sám vyhodil původní signal.reason. Neprokazovala zachování reason při skutečném tvaru chyby: FileWorkspaceObserver i Git mohou vracet jinou normalizovanou cancellation chybu. Předchozí tvrzení o důkazu reason bylo proto příliš široké. Review nález je uchovaný a v1 výsledek se nepřeznačuje.

R2 nyní po odmítnutí inspect dočká vlastní práci, zavře vlastní zdroje a potom při aborted calleru vyhodí původní initializationSignal.reason. R3 nově vlastněný scan obdobně dočká odmítnutou promise a potom obnoví původní caller.reason. Bez caller abortu se původní chyba observeru zachová. Dvě nové varianty v2 nechají scanner po abortu a drain vyhodit jiný Error('R2_WORKSPACE_CANCELLED'); očekávají původní caller reason a zachovávají kontrolu cleanup/drain. Nový výsledek je R2 5/5 + R3 3/3.

## Korekce testového kontraktu v3

Globální kontroly v1 našly TS2353 v novém testu: injektovaný WorkspaceStore mock obsahoval nepřípustné pole open. Tento neúspěšný typecheck se nezakrývá dřívějším unit pass. Po dokončení zmrazeného běhu a ROOTCODEFIX bylo odstraněno pouze toto pole; skutečný WorkspaceStore vyžaduje observe/current a volitelně advance. Žádný cast, nový stav ani oslabení assertions nebyly přidány. Produkční R2/R3 SHA256 před/po opravě jsou stejné. Nový v3 unit běh 8/8 a cílený ESLint obou testů s explicitním exit 0 prošly. Globální typecheck v2 patří následnému oddělenému běhu; tento záznam jeho výsledek nepředjímá.

## Provedené cílené regrese

`backend/infrastructure/test/r2-initialization-cancellation.test.ts`:

- Pre-aborted request nevytvoří profile storage, nespustí observer ani Git.
- Původní signal identity a abort reason se zachovají ve dvou variantách: scanner vyhodí původní reason, nebo jinou normalizovanou cancellation chybu. Factory neohlásí settled před dočkáním simulované owned práce a potom zavře observer i DB.
- Observer vracející snapshot po zrušení nezpůsobí publikaci workspace snapshotu.
- Default bez signálu funguje; zrušení s injektovaným observerem/shared DB neuzavírá zdroje calleru.

`backend/infrastructure/test/r3-observer-cancellation.test.ts`:

- Bystander abort odmítne pouze vlastní čekání a odpojí listener, zatímco původní scanner pokračuje a uspěje.
- Creator abort doručí reason skutečnému scanneru, dočká drain/cleanup právě jednou a následný scan lze založit znovu; zvlášť je ověřena jiná normalizovaná cancellation chyba po drain.

Testy používají dočasné lokální adresáře, vestavěný SQLite a mocked observer/Git. Nespouštějí C# worker, skutečný Git subprocess, Electron ani model/API. Po kořenovém RUN_UNIT provedený příkaz: Node 24.19.0 `node_modules/vitest/vitest.mjs run --project parallel backend/infrastructure/test/r2-initialization-cancellation.test.ts backend/infrastructure/test/r3-observer-cancellation.test.ts`.

Red plán: na původním zdroji chybí pre-aborted odmítnutí, identický signal do inspect, guard před publikací snapshotu, cleanup disk observeru při failed startup i cancellation vlastního / připojeného R3 scan waitu. Red běh neproveden; tento zápis ho nevydává za provedený. Příkaz nové zelené sady je dokončený bez běžící session; finally větve dočkaly vlastní promises, provedly host shutdown/close a odstranily své dočasné adresáře. Sdílené/injektované zdroje testované factory zůstaly calleru.