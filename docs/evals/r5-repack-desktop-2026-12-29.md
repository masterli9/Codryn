# Aktuální instalačka a desktopové pokrytí — 29. prosince 2026

Nový `npm run make` prošel nad ověřeným balíčkem `35c79ed3…`, bez další
kompilace. Zdroj distribuce je společná větev `codex/first-defense-finalization`,
commit `9f0264d`; produkt obsahuje UI `96cc68e` i runtime opravu `08c1a82`.
[Identity, otisky a jednotlivé výsledky](r5-repack-desktop-2026-12-29.json).

| Artefakt | Bajty | SHA-256 |
| --- | ---: | --- |
| `Codryn-0.0.0 Setup.exe` | 155282432 | `b75a845ab7a28bec8fe0b75e358882c122f6c5dd326e587647af193f1fc28b57` |
| `Codryn-win32-x64-0.0.0.zip` | 160264500 | `89f7566675333295b109502e6063ad057caa3a1e8e9f61021347299851562dd9` |

EXE a ASAR uvnitř ZIPu i instalačního NuGet balíčku se shodují s ověřenou
aplikací (4/4 porovnání). Make ověřil větev, společné předky, čisté zdroje
a aktuální balíček před i po distribuci. **Instalátor se nespouštěl**;
tento výsledek neprokazuje čistou instalaci Windows.

## Desktop: úplné pokrytí jednotlivými reporty

Souhrn ověřil **37 úspěšných případů v 11 souborech**, bez selhání nebo skipů
ve vybraných úspěšných reportech. Všechny patří stejnému EXE/ASAR a produktu
`35c79ed39e7ff2da9828b3f0b2900de33a32745a932bd8e9f895ee1f124df22f`.
Jde o výslovně složené pokrytí, **nikoli jeden nepřerušený zelený běh brány**.

- R3: adverse 4/4, životní cyklus 4/4, klíče 2/2 a základní workflow 20/20.
  Workflow zahrnuje 10 Git a 10 non-Git průchodů při původním 60s limitu.
- R4: historie, přepnutí větve, Git operace, otázky, reference a mapa —
  každý soubor 1/1, celkem 6/6.
- R5: převzatý aktuální report simulace API 1/1 zahrnuje kompletní fake
  průchod; předchozí samostatná [fake série 10/10](r5-fake-ten-2026-12-29.md)
  je navíc platná pro shodný produkt. Oba hotové R5 důkazy se neopakovaly.

Původní celá brána selhala v testu klíčů na zamčeném souboru Chromium
Cookies. Oprava testu ponechává úplný scan profilu po zavření aplikace;
za běhu ověřuje SQLite a WAL v UTF-8 i UTF-16. Cílené ověření 2/2 prošlo.
Pokračování později selhalo na čekání na skrytou mapu: test neotevřel její
sbalený panel. Po doplnění jediného kliknutí prošel 1/1 včetně ověření
zastaralých údajů po editaci souboru. Produkční kód se neměnil.

Oba failed reporty zůstávají failed a jsou uvedené ve strojovém záznamu.
Souhrn kontroluje pokrytí všech současných desktopových souborů, skutečné
stavy jednotlivých testů, shodu identity a hashe přebíraných reportů.
Úspěšné sady se znovu nespouštěly. Plánovač nyní výslovně zahrnuje známý
test R5, odmítá neznámé skupiny a brána se zastaví po prvním selhání.
Pět cílených testů plánovače, syntaxe skriptu, lint a cílené typy obou
opravených desktopových testů prošly; kontrola hranic závislostí 451/1670 také.

Úplná zdrojová regrese se neopakovala. Starší 1063/0/4 patří produktu
`28bf2d49…`; nejde o nový úplný source důkaz produktu `35c79ed3…`.
Žádné placené modelové požadavky ani nový síťový audit neproběhly.

## R4 a pokračování

Vznikl samostatný worktree `C:/Users/andre/.codex/worktrees/r4-final-security/Codryn`,
větev `codex/r4-final-security`, základ `9f0264d`, lokální audit commit `ac91e5c`.
Práce zatím zahrnuje pouze čtení aktuálního bezpečnostního kódu; závislosti
se neinstalovaly a runtime testy v tomto worktree neběžely. Závěry se nesloučily
do společného produktu. Staré worktree zůstaly nedotčené.

R4/R5 nejsou přijaté. Zbývají záruky vlastnictví pomocného indexu a metadat,
obnova registrace a vymahatelná shell hranice varianty A, živá série,
čistý testovací účet a obhajobové důkazy. Nejbližší bezpečnostní krok je
řízený test záměny pomocného indexu. [Předání další session](../defense/next-session-handoff.md).
