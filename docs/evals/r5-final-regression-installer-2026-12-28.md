# Finální regrese v3, nový instalátor a první pilot kartičky

Zdroj `59b5678`, společná větev `codex/first-defense-finalization`, produkční
hash `0d20814d…`. [Strojové důkazy](r5-final-regression-installer-2026-12-28.json).

- Celé typy, lint a hranice vrstev prošly. Nová úplná sériová regrese prošla
  **1046/0/4**, 159 souborů passed / 3 skipped, za 1376,50 s. Zdroj se během
  běhu nezměnil. Čtyři skipy jsou tři výslovně zapínané packaged kontroly a
  Windows souborový symlink. Původní neúspěšné běhy zůstávají.
- Kontrola shody potvrdila stejný produktový hash jako u předchozích Git
  desktop 3/3 a základních packaged 4/4; tyto sady se znovu nespouštěly.
- `npm run make` vytvořil nové EXE a ZIP ze shodného ověřeného balíčku.
  Guard před i po make potvrdil větev, předky UI/R5, čistý zdroj a identity
  EXE/ASAR. Setup má SHA-256
  `0c62f1420700745bc3e3f886444b60eba436e8e7023188cec3e70258182724c7`;
  ZIP `a545bb8191c722ce3986a7b185731ee59d415903031d82e8c0deabca2f552e47`.
  Instalační EXE se nespouštělo. Jde o kandidáta, nikoli přijetí R4/R5.
- První skutečný desktopový pilot cenové kartičky **selhal před otázkou**.
  Offline instalace 87 balíčků prošla. Běh skončil na kroku 3 s
  `R1_MODEL_ADAPTER_FAILED`; dva `file.read` a `typescript.query` byly
  dokončené. Žádná otázka ani změna souborů nevznikla. Pilotní limit 240 s
  vypršel při čekání na otázku; vlastní dočasný projekt se uklidil.
- Samostatná sonda nad stejnou počáteční konfigurací vrátila
  `limited/configured/dependency_unavailable`, jednu definici a očekávaný
  hash `src/price.ts`. Pouze odstranění explicitních typů v dočasné kopii
  změnilo výsledek na `ok` při stejné definici. Guarded compiler nečte
  `node_modules`; globální typy `vitest/globals` a `vite/client` proto
  způsobují omezený výsledek. Sonda měří zdrojový engine, nikoli uložený
  plný payload původního GUI volání, který DB neuchovává.
  Měření se uložilo, ale test sondy skončil chybou úklidu kvůli chybějícímu
  importu `lstat`. Vlastní TEMP byl následně bezpečně uklizen a import
  opraven; sonda se neopakovala. Kód je archivovaný v `.r3-artifacts`.

Navazuje úzká oprava fake adaptéru: rozlišit doloženou platnou definici
s omezenými typy závislostí od chybějícího či neplatného výsledku. Skutečná
kontrola typů musí zůstat povinná. Tato nová změna potřebuje vlastní ověření
a novou distribuci; instalátor výše je důkazem svého původního zdroje.

Fake 10/10 ani živé demo tím nejsou doložené. Žádné placené API požadavky.
R4/R5 a jejich bezpečnostní a obhajobové brány zůstávají otevřené.
