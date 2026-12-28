# Sloučení načítání diffu a nová úplná regrese

Zdroj: společná větev `codex/first-defense-finalization`, commit `f549a1a`,
produkční byte hash `33ffe301…`. [Strojová evidence](r5-diff-coalescing-2026-12-28.json).
R4 ani R5 nejsou přijaté.

## Ověřená oprava

Deset změn kurzoru stavu spouštělo jedenáct samostatných požadavků na diff.
Odpovědi se v rendereru zahazovaly, backend je přesto zpracovával. Oprava drží
jednu rozpracovanou žádost a jedinou navazující pro nejnovější stav. Starší
výsledek nezpřístupní návrat; změna chatu nebo odmontování zahodí i čekající
čtení a chyby. Po návratu změn se vyžádá čerstvé čtení.

Před změnou selhaly tři cílené testy. Po změně prošlo 16/16 testů detailu a
kontextového auditu, včetně pěti nových regresních případů. Backendové kontroly
návratu se nemění.

## Výsledky nad touto identitou

- Celé typy, lint a hranice vrstev prošly (449 modulů / 1 659 vazeb).
- Jedna úplná sériová regrese prošla **1 044 passed / 0 failed / 4 skipped**
  za 1 448,35 s. 159 souborů passed, 3 skipped, žádné chyby startu workerů.
  Použity `--maxWorkers=1 --no-file-parallelism`, bez změny limitů případů.
  Zdrojový hash se během běhu nezměnil. Historická failed regrese zůstává.
- Skipy jsou tři výslovně zapínané packaged kontroly a souborový symlink
  závislý na oprávnění Windows. V testovacím prostředí zůstalo upozornění
  na nerozpoznaný HTML prvek `selectedcontent`; nejde o bezvýhradné vizuální přijetí.
- Nový package a identity zdroje, ASAR a EXE prošly. Následné základní
  packaged kontroly prošly **4/4**: skutečné R0, R2, R4 TypeScript a validátor
  R3 reportů. Validátor není nový osmifázový průchod R3.
- Cílený desktop skončil **2 passed / 1 failed**, 17 filtrováno. První dva
  kompletní návraty proběhly za 57,919 s a 45,548 s pod původním 60s limitem.
  První oprávnění/ověření se oproti předchozímu běhu zobrazilo přibližně o 10 s dříve.

Třetí desktopový běh skončil před oprávněním s `R1_INTERNAL_ERROR`, diagnosticky
`TimeoutError` při `prepare_model_turn`, krok 3. Zápis trval 4,574 s a chyba
nastala 0,493 s po něm. Pětisekundový limit sdíleného čtení začíná před čekáním
na výhradní přístup; časování odpovídá spotřebování jeho rozpočtu za zápisem.
Přesný okamžik zařazení konkrétního požadavku do fronty se v GUI neměřil.
Navazuje řízený test oddělení čekání na rezervaci od samotného čtení.

Nová instalačka nevznikla. Žádné nové placené modelové požadavky ani nové
síťové bezpečnostní audity. Celý desktop, cenová kartička 10/10, živé demo,
bezpečnost A, čistý testovací účet a obhajobové důkazy zůstávají otevřené.
