# R5 — offline příprava cenové kartičky, 26. 12. 2026

Autor vybral cenovou kartičku se slevou podle návrhu. Jedna karta, checkbox vypnutý při otevření, matematické zaokrouhlení na celé Kč včetně 105 → 95 jsou schválený příběh. [Fixture](../../tests/support/fixtures/r5-price-card/README.md) zmrazuje počátek a odděluje referenční řešení od úkolu pro model.

Skutečné offline ověření na Node 24.19.0 dne 26. 12. 2026 **PASS: 11/11 kontrol**. Počátek: typy, testy 2/2 a produkční build; reference: přesně čtyři povolené změny, typy, testy 8/8 a build; nezávislý externí oracle: 8/8 včetně skutečného vykreslení Reactu a kliknutí vypnuto/zapnuto/vypnuto pro 100, 0 a 105 Kč. Obnova počátečních otisků se zachováním ručně přidané poznámky i úklid vlastní kopie prošly. Žádná fáze nedosáhla 60s deadline. Následný úzký ESLint nového skriptu a všech fixture TS/TSX souborů prošel (exit 0).

[Finální safe report](r5-demo-preparation-2026-12-26.json) nenahrazuje dva zachované neúspěšné preflight pokusy: [pokus 1](r5-demo-preparation-2026-12-26-attempt1.json) skončil před kontrolami kvůli konfliktu kopírování do již vytvořeného adresáře; [pokus 2](r5-demo-preparation-2026-12-26-attempt2.json) zastavila TS6 deklarace CSS importu. Oprava kopíruje obsah do vlastního kořene a fixture používá existující vite/client typy; počáteční manifest byl před finálním během znovu zmrazen. Oba neúspěšné pokusy mají úklid PASS. Finální invokace i následný lint skončily a pod vlastním prefixem nezůstala žádná dočasná kopie. Timeout větev se zde neaktivovala; samostatnou nativní sondu sdílené brány tento report nedokládá.

Příkaz: `node scripts/verify-r5-demo-fixture.mjs` v tomto worktree, lokální PATH s Node 24.19.0. Použity instalované závislosti pracovního stromu; bez sítě a instalace. Samostatný fixture lockfile a čisté Windows npm ci zůstávají PENDING.

Výsledek tohoto skriptu může prokázat pouze sestavení, testy, typy, statické otisky, čtyři referenční změny a lokální obnovu v kontrolované kopii se zachováním ručního souboru. Není to skutečný průchod nástroji Codrynu, živý model, fake E2E, 10/10, API výpadek, čisté Windows, projektor, video ani generální zkouška. Žádné placené požadavky. Varianta A a celý PRD v1.1 nadále platí; R4/R5 nejsou přijaté.


Initial manifest SHA-256: `1999d4abacb0930f79dbe60dfe3b321b37bbdebe4cba70f997c74430186fd6c5`.

Verifier SHA-256: `2d4406775b58a43a541a04c994529f11aa7aa3245fbee28c0d32a38ffdc8a6bf`.

Final JSON SHA-256: `f5d433612b8d6c99299317554cd734400c5b86bc2d2d9ab6aeb51e195bd86350`.
