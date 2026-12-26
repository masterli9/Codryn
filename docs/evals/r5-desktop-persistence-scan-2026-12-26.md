# R5 — úprava načasování desktopového scanu perzistence, 26. prosince 2026

Cílený skutečný desktopový případ **prošel: 1 passed / 0 failed / 3 skipped filtrem**. Ostatní tři případy souboru se nespouštěly. Test trval 20 668 ms, celá invokace Vitest 26,31 s a obal s ověřením identity a úklidu 30,219 s (22:06:34.252–22:07:04.471 UTC). Jde o vývojový důkaz jediného případu, nikoli celý soubor, úplnou desktopovou bránu nebo přijetí R5.

## Příčina a rozsah změny

Původní první desktopový soubor v nezávislé bráně v1 skončil 3 passed / 1 failed. Selhalo čtení `Network/Cookies` chybou `EBUSY` během běžícího Electronu; devět následujících souborů se neprovedlo. Tento výsledek zůstává neúspěšný. Jeho závěrečný scan po zavření přečetl 52 souborů bez nálezu syntetického klíče a bez vynechání. Samotné `EBUSY` nedokládá únik produktu.

Změna pouze v `tests/desktop/r3-adverse.test.ts` čte během života aplikace přímo bajty `codryn.sqlite` a `codryn.sqlite-wal`, tedy i WAL (zápisový žurnál dosud nepřenesený do hlavního databázového souboru), v UTF-8 i UTF-16LE. Kontrola probíhá během streamu, po dokončení a po restartu. Živé kontroly IPC (komunikace mezi procesy), preloadu (omezeného mostu rendereru), UI, redakce, neprovedení HTML a zkrácení výstupu zůstaly zachované.

Úplný scan celého profilu probíhá po zavření před prvním restartem a po konečném zavření. Stávající `scanForMarker` se nezměnil; tyto uzavřené scany nepovolují vynechání zamčených souborů a každá chyba čtení případ shodí. Oba nově výslovně vyžadují nenulový počet souborů. Limit případu zůstává 60 000 ms, vnější limit 600 000 ms a samostatné ukončovací čekání 5 000 ms. Produkční soubory, závislosti ani balíček se neměnily.

Omezení důkazu: za běhu se nyní nekontroluje celý profil Chromium. Dočasný obsah ostatních profilových souborů, který by do zavření zmizel, tento scan nepokrývá. Živý důkaz tvoří databáze/WAL a původní hranice IPC/preload/UI; úplný důkaz uložených bajtů celého profilu je po zavření. Nejde o tvrzení, že byla provedena úplná živá kontrola všech souborů.

## Nový skutečný běh

Použitý přesný případ: `streams redacted data across real IPC/preload, persists no secret and exposes truncation after restart`.

```text
node node_modules/vitest/vitest.mjs run --project desktop-e2e tests/desktop/r3-adverse.test.ts -t "streams redacted data across real IPC/preload, persists no secret and exposes truncation after restart" --maxWorkers=1 --no-file-parallelism --reporter=default --reporter=json --outputFile=.r3-artifacts/r5-desktop-persistence-scan-2026-12-26-v1.vitest.json
```

Běh použil Node `v24.19.0`, skutečný balíček Electron 43.10.1, `CODRYN_DESKTOP_E2E=1`, ověřené `CODRYN_PACKAGED_EXE` a odstraněné `ELECTRON_RUN_AS_NODE`. Vnější `runGate` měl 600 s; požadavek Windows proti uspání byl po běhu uvolněný. Nový profil byl pouze vlastní `.r3-artifacts/actual-boundary-secret-P9zGFX`; před scany se nemaže.

| Kontrola | Skutečný výsledek |
| --- | --- |
| Živý stream | `codryn.sqlite` + `codryn.sqlite-wal`, UTF-8 a UTF-16LE, bez syntetického klíče |
| Celý profil po prvním zavření, před restartem | 52 souborů, UTF-8 a UTF-16LE, 0 vynechaných, bez syntetického klíče |
| Celý profil po restartu a konečném zavření | 54 souborů, UTF-8 a UTF-16LE, 0 vynechaných, bez syntetického klíče |
| Vlastní worker / příkaz podle DB | PID 47664 / 12948, `stopped=1`, oba po běhu neživé |
| Procesy konkrétního balíčku podle CIM | 0 přeživších |
| Identita buildu, testu a spouštěče před/po | shodná |

Kontrolou TypeScript přes compiler API byl zahrnut přímo změněný desktopový soubor s pravidly `tsconfig.base.json` a knihovnami DOM/Node; prošel. Cílený ESLint s nulou tolerovaných varování a `git diff --check` také prošly. Nové úplné statické kontroly se v této dílčí práci nespouštěly; dřívější výsledky je nutné číst s jejich původním rozsahem.

## Identita a důkazy

Bezpečný souhrn skutečných výsledků je v [JSON](r5-desktop-persistence-scan-2026-12-26.json). Obsahuje přesné časy, počty, procesní důkaz a otisky kopií nových artefaktů. Žádné původní neúspěšné artefakty nebyly přepsané. Zachycení nového případu má následující SHA-256:

| Položka | SHA-256 |
| --- | --- |
| Produkční zdroje, před i po | `ebd3f483f9ff9dee5c8a68891e296233b7400db820676367dacfe18bdbffb42d` |
| ASAR, před i po | `609cb7face4ee36c6c2e5454a7b225a1501a25a614db72bf2a34cc560fb52196` |
| EXE, před i po | `904cba03c94c7e107aee3d2ef11c3a1cf5f74cc37484c1cafb0c088a695591d0` |
| Změněný test, před i po běhu | `85dfa555d923984b9cbd83ff56b363022e387fc1b310f68557ced5a4ca9f7f25` |
| `r3-run-gate.mjs`, před i po | `4aeb527859e65c70fed3ec90dd888f74c4e028060aa49d0c69b4eef31f8fe377` |
| Nový raw Vitest JSON | `3fc579b67732e5d4594add85d73b9dcb9e1f51f2839e6e1660b50602fa0db3f1` |

Lokální raw artefakty mají prefix `.r3-artifacts/r5-desktop-persistence-scan-2026-12-26-v1`: `.vitest.json`, `.log`, `.secret-boundaries.json`, `.secret-before-restart-scan.json` a `.secret-final-close-scan.json`. Kopie evidence se přijaly pouze při shodě přesného nového profilu; starší soubor `secret-boundaries.json` z 20. prosince nebyl použitý jako nový důkaz. Nové screenshoty se nepřidávaly.

Úplná zdrojová regrese **965 passed / 6 failed / 4 skipped** nadále selhala. Celé osmifázové R3 packaged série v1 i v2 nadále selhaly. Původní úplná desktopová brána v1 nadále selhala a nový cílený průchod ji nenahrazuje. Tento záznam nedokládá plnou izolaci shellu, uzavření Git bezpečnostních podmínek ani přijetí R4/R5.
