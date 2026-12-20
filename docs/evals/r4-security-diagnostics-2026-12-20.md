# R4 — bezpečnostní diagnostika a příprava R5, 20. prosince 2026

**Dílčí pokračování, nikoli přijetí R4 nebo R5.** Výchozí stav po `git fetch
origin`: lokální i vzdálený main `611bc20edc70fafe99c4323bf2d17e1d5979fd76`.
Výchozí pracovní strom byl čistý. Práce vzniká v oddělené větvi
`codex/r5-security-diagnostics`; souběžná UI větev ani její změny nebyly
použity. Žádné placené požadavky na model se neprováděly.
Produkční oprava úložiště je v commitu `046bae3`.

## Prostředí a hranice

Windows `10.0.26300`, x64; pro instalaci a kontroly Node 24.19.0 / npm
11.17.0, Git `2.55.0.windows.5`, závislost Electron 43.4.0. Výchozí systémový
Node 24.20.0 neodpovídal kontraktu; PATH byl upraven pouze v jednotlivých
pracovních procesech. `npm ci --no-audit` dokončilo instalaci 903 balíčků,
lockfile zůstal nezměněný. Testy s Windows procesy běžely mimo omezený sandbox
nad vlastními dočasnými syntetickými profily.

## Reprodukce úložiště klíčů a oprava

- První úplná cílená sada úložiště: **14 passed / 5 failed**. Zpráva
  `ACL_VERIFY` dosud nerozlišovala chybu bezpečnostního descriptoru od timeoutu.
  V této první fázi souběžně dobíhala instalace; výsledek není příčinný důkaz.
- Samostatné původní ACL ověření uspělo za 3 564 ms při limitu 5 000 ms.
  Izolovaný opakovaný základní test prošel 1/1; původní selhání tím nezmizelo.
- Po doplnění bezpečných kategorií, bez změny ověřování a bez souběžné
  instalace, společná sada skončila **25 passed / 5 failed**: všech pět
  selhání bylo `ACL_VERIFY:TIMEOUT`. To dokládá příčinu těchto nových pěti
  selhání, nikoli všech 25 selhání historické úplné regrese.
- Na téže syntetické složce ve střídavém pořadí byla původní kontrola
  `Get-Acl` změřena za 1 196 a 1 259 ms, přímá .NET kontrola za 508 a 656 ms.
  Jde o dvě lokální porovnání, nikoli obecný výkonnostní benchmark.
- Produkční kontrola nově používá `Directory.GetAccessControl`, vlastníka
  a pravidla jako číselné SID. Vynechává načítání cmdletu a převody jmen účtů.
  Zachovává kontrolu vlastníka, všech povolených přístupů, zakázané dědičnosti
  a stejný pěti­sekundový limit. Chyba nadále zastaví zápis.
- Diagnostika vrací jen pevné kategorie `TIMEOUT`, `OUTPUT_LIMIT`, `OWNER`,
  `FOREIGN_ALLOW`, `INHERITANCE`, `SPAWN_FAILED`, `PROCESS_FAILED` nebo
  `UNKNOWN`. Nepřenáší stdout/stderr, účet, cestu, příkaz ani původní chybu.
  Testy rozlišují i ukončení kvůli limitu výstupu od timeoutu.
- Dvě skutečné cizí allow ACE (Everyone a Users) vedly k odmítnutí; předchozí
  ciphertext zůstal shodný a nový dočasný soubor nevznikl. Celý testový soubor
  úložiště je nově zařazený mezi postupně spouštěné Windows integrační testy,
  stejně jako dosavadní Electron sonda. Produkční limity se nezvyšují.

První rozšířený pokus po opravě dosáhl **33 passed / 1 failed**. Závislost
Electron při prvním použití stáhla chybějící binárku a vypsala `Downloading
Electron binary...` do stdout, takže ovladač sondy nedokázal načíst JSON.
Nejde o prokázanou chybu DPAPI ani o úspěšný výsledek. Po dokončené přípravě
závislosti samostatné opakování prošlo **34/34 v 39,83 s**, včetně skutečných
procesů Electronu, opětovného načtení, odmítnutí poškozeného ciphertextu,
odmítnutí plaintext fallbacku a odstranění. Později přibyl dvanáctý
diagnostický test pro limit výstupu; jeho red/green průchod je zachovaný.

Finální cílený běh po všech změnách této opravy prošel **35/35 v 25,95 s**:
21 testů úložiště, 12 testů bezpečné diagnostiky a 2 testy Electron sondy.
Report `.r3-artifacts/r4-secrets-final-2026-12-20.json` je oddělený od všech
předchozích pokusů. Příkaz:

```powershell
node node_modules/vitest/vitest.mjs run backend/infrastructure/test/r3-secret-store.test.ts backend/infrastructure/test/secret-file-failure.test.ts apps/desktop/test/r3-secret-probe.test.ts --maxWorkers=1 --no-file-parallelism --reporter=default --reporter=json --outputFile=.r3-artifacts/r4-secrets-final-2026-12-20.json
```

## Současný TypeScript a Git

Současná sada TypeScript workflow, bezpečnostních dotazů a diagnostických
kategorií: **14 passed / 1 failed**, 87,56 s. Non-Git workflow prošlo včetně
opravy po neúspěšné kontrole, invalidace a návratu (52,71 s). Git workflow
selhalo na timeoutu po 19,22 s. Bezpečnostní dotaz a 12 diagnostických testů
prošly. Report `.r3-artifacts/r4-typescript-diagnostics-2026-12-20.json`
zůstává neúspěšný.

Po přidání označení fáze izolované opakování Git workflow opět selhalo:
**0 passed / 1 failed / 1 skipped filtrem**, 24,05 s celkem, test 17,09 s.
Chyba je `R4_TS_WORKFLOW_PHASE:wait-permission-0` s původním `TimeoutError`
jako příčinou. Timeout tedy nastává při získávání snapshotu/čekání na první
oprávnění, nikoli až při provádění pěti kontrol. Konkrétní původ vnitřního
signálu zatím není prokázaný; nesmí se označit za opravený ani obejít zvýšením
testového limitu. Report je oddělený v
`.r3-artifacts/r4-typescript-git-phase-2026-12-20.json`. Diagnostika přidává
jen fázi a původní příčinu, nevypisuje runtime snapshot ani prostředí.

Další konkrétní diagnostický bod je `snapshot → refresh → projects.get /
observer.inspect` v `create-r3-infrastructure.ts`: aktualizace sdílejí
rozpracovaný Promise a periodická aktualizace má vlastní signál 6 s,
pozorovatel 5 s. Zatím jde o vymezení míst k měření, nikoli potvrzenou
příčinu či oprávnění prodloužit limity. Je nutné rozlišit čekání na rezervaci
pracovního stromu od samotného čtení Gitu a ověřit, který signál vypršel.

Vybraná současná bezpečnostní sada Gitu prošla **27/27 za 27,94 s**:
`windows-fixed-volume-probe`, `sqlite-git-operation-audit`,
`git-agent-run-coordinator`, `local-git-command`, `git-lock-evidence` a core
`tool-execution-harness`, s `--maxWorkers=1 --no-file-parallelism`.
Strojový report: `.r3-artifacts/r4-git-security-2026-12-20.json`.
Tato sada nepokrývá celé Git workflow ani všechny pádové mezery FR-VCS-20.

## Nový lokální balíček

`npm.cmd run package` nad upravenými zdroji prošlo. Identita:

- Source: `a6227efc5a3d81fed9cead96187e6f735f5b630ff48c13ad938ee45b337e2164`
- ASAR: `b5fb0abdde7d24c17e1f0b151bbc80bbafb5642c0866ee6c2944f552d42242bc`
- EXE: `e5a29580015eb51fc90bd2edaaad129754206a3a2bba5c9ca9988f1c6c32f056`

Jde o vývojový balíček mainu s touto opravou, nikoli instalační artefakt
release kandidáta ani balíček souběžné UI větve. Samotné sestavení není
důkaz desktopového chování, čisté instalace nebo uzavření R4.

Celá invokace `node scripts/verify-packaged-r3.mjs` **neprošla**. V profilu
`.r3-artifacts/packaged-xceSPI` prošlo všech pět fází `store`, `reopen`,
`replace`, `remove`, `removed`, každá s `passed` a `noPlaintextPassed`.
Následující `workflow-git` selhalo s `R3_SMOKE_INTERNAL`; diagnostika uvádí
`TimeoutError`, fázi `permission_answer`, celkem 33 250 ms. Non-Git workflow
a cancel se v této invokaci vůbec nespustily. Výsledek je tedy pět úspěšných,
jedna neúspěšná a dvě neprovedené fáze, nikoli nová úspěšná packaged brána.
Žádné izolované opakování tohoto workflow se za výsledek celé brány nevydává.

Po ověření shody zdrojů/ASAR/EXE prošel skutečný desktopový test
`tests/desktop/r3-secrets.test.ts` s filtrem `protects a saved/replaced key`:
**1 passed / 1 skipped filtrem**, 21,71 s celkem, samotný test 9,30 s.
Přes GUI ověřil uložení syntetického klíče, restart, nahrazení, další restart,
odstranění i následnou nedostupnost a scan profilu na plaintext marker.
Report: `.r3-artifacts/r4-desktop-secrets-2026-12-20.json`. Jde o úzký důkaz
této opravy, nikoli novou úplnou desktopovou sadu nebo vizuální QA.

## Co tento celek neuzavírá

Kontrola typů všech workspaces prošla při samostatném opakování s obvyklým
limitem projektové brány. První souběžný pokus ukončil pomocný limit 180 s
bez vypsané typové chyby; nejde o úspěšný pokus. Lint prošel, stejně jako
`check:deps` (418 modulů / 1 531 vazeb). Audit zranitelností `npm audit`
nemá platný výsledek: první požadavek nevracel odpověď a byl ukončen;
opakování s `--fetch-timeout=10000 --fetch-retries=0 --json` skončilo
`read ECONNRESET` na auditním endpointu registru. Nelze tvrdit nulový počet
zranitelností. Závislosti se automaticky neaktualizovaly.
Po poslední úpravě formátování testu znovu prošel lint všech šesti dotčených
TypeScript/config souborů. `git diff --check` a ověření shody zdrojů s
novým ASAR/EXE prošly i po desktopovém testu.

Úplná zdrojová regrese 879/25/4, další hledací/TypeScript limity, persistované
oprávnění a dva nespouštěné pracovní procesy nejsou cílenými úspěchy plošně
vyřešené. Bezpečné vlastnictví pomocného indexu commitu, okno výměny metadat,
obnova registrace agenta a nepřímý Git ze shellu zůstávají otevřené podle
[předání](../r4-git-handoff.md). Nedošlo k osobnímu přijetí, čisté instalaci,
živému měření ani generální zkoušce. Přípravu dalších důkazů popisuje
[R5 readiness](../r5-readiness.md).

Lokální `.r3-artifacts` jsou ignorované pracovní výstupy; tento souhrn je
přenosný záznam výsledků i neúspěchů, nikoli příslib dostupnosti lokálních
artefaktů na jiném počítači.
