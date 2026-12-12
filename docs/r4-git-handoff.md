# R4 Git operace — předání rozpracovaného stavu

Stav k 12. prosinci 2026. Práce je na větvi `codex/r4-git-crash-recovery`. Nejde o dokončené ani přijaté R4. Hlavní větev nebyla touto prací měněna; další vývoj může pokračovat samostatně z hlavní větve. Před pozdějším navázáním stáhni aktuální větev, ověř stav pracovního stromu, historii a tyto podklady spolu s `r4-acceptance.md` a plánem `superpowers/plans/2026-12-06-r4-git-crash-recovery.md`.

## Doložený dílčí výsledek

- Stage a unstage používají sdílenou rezervaci, chráněný Git proces a evidenci pomocného indexu. Platí také pro první index v repozitáři SHA-1 i SHA-256. Nejistý konec zůstává blokující.
- Commit používá sdílenou rezervaci a chráněné procesy. Pomocná metadata reference se evidují a po prokázaném konci bezpečně uklízejí; při cizí výměně zůstanou zachovaná. Obnova je možná i z propojené pracovní kopie.
- Zdrojový test skutečně zveřejnil commit, ukončil jeho hosta před úklidem a v druhém profilu uklidil metadata. Původní profil po restartu zaznamenal jediný stav `indeterminate` a jednu změnu revize; commit se neopakoval. Nejde o zabalenou aplikaci ani pád během běžícího Gitu.
- Kontrola typu disku se provádí znovu při každém požadavku pomocí sdíleného čtecího procesu; chyba, neplatná odpověď nebo časový limit vedou k odmítnutí. Cílené testy kontroly prošly 5/5; skutečný stage/unstage, souběžný zápis a ignorované přejmenování společně 3/3.

## Co zůstává otevřené

1. Git může při commitu pomocný index nahradit a jeho nový fyzický původ dosud není bezpečně doložený. Přímé zapojení stávající evidence způsobilo chybu po úspěšném commitu, proto bylo vráceno. Podržení zámku nepomáhá: Git pak `write-tree` odmítne.
2. Mezi ověřením pomocných metadat a jejich otevřením Gitem zůstává okno pro cizí výměnu. Existuje pouze oddělený neintegrovaný prototyp držení ověřených úchytů zděděných Git procesem. Není součástí tohoto commitu ani balíčku a potřebuje integrační a pádové testy.
3. Po pádu hosta nelze vždy prokázat konec všech procesů agenta; nejistá registrace proto zůstává blokující. Obecný schválený shell může Git spustit nepřímo mimo společnou bránu; plné pokrytí vyžaduje vymahatelnou hranici nebo produktové rozhodnutí.
4. Úplná zdrojová regrese na `ba26050` selhala: 879 testů prošlo, 25 selhalo, 4 byly přeskočeny a dva pracovní procesy Vitestu se nespustily. Většina Git selhání měla časové limity; samostatný test ignorovaného přejmenování a pozdější cílený test souběhu prošly. Další selhání včetně ACL úložiště klíčů a TypeScriptového průchodu nemají potvrzenou příčinu. Podrobnosti jsou v `r4-acceptance.md`.
5. Poslední změny nebyly znovu sestaveny a ověřeny v zabalené aplikaci. Starší packaged důkazy patří staršímu zdrojovému stavu; neúspěšná desktopová brána nebyla nahrazena úspěšným během.

Při dalším pokračování nejprve ověř aktuální změny na obou větvích a rozhodni, zda tyto dílčí změny začlenit společně nebo po samostatně ověřených commitech. Nepředpokládej, že přenos celé větve do hlavní větve je bezpečný jen proto, že cílené testy prošly.

