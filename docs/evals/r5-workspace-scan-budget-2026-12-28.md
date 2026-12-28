# Oddělení fronty a kontroly workspace — desktop 3/3

Produkční zdroj: `e614638` na `codex/first-defense-finalization`, byte hash
`0d20814d…`. Obsahuje i UI opravu `f549a1a`.
[Strojová evidence](r5-workspace-scan-budget-2026-12-28.json).
R4 ani R5 nejsou přijaté.

## Oprava a její hranice

Původní pětisekundový časovač čtení běžel již při čekání za zápisem.
Řízený test se zadrženým zápisem reprodukoval ukončení stále aktivních
odběratelů po vypršení původního časovače i po získání rezervace.

Nyní má fronta samostatných 5 s a samotné čtení nových 5 s od získání zámku.
Maximum společné operace před úklidem se tedy **mění z 5 na 10 s**.
Vlastní limity volajících, desetisekundové IPC, příkazové limity a 60s
desktopový případ se nemění. Poslední odběratel dál ruší operaci a čeká na
úklid. Vypršení fronty čtení vůbec nespustí; vypršení čtení zůstává odlišné
od rušení uživatelem. Cílené testy prošly **10/10**.

## Skutečné výsledky

- Celé typy, lint a hranice vrstev prošly (449 modulů / 1 659 vazeb).
- Nový package a identity zdroje, ASAR a EXE prošly před i po GUI.
- Tři navazující Git desktopové případy prošly **3/3** při původním 60s limitu:
  **52,191 s / 44,519 s / 38,692 s**, včetně oprávnění, testu, diffu,
  návratu a auditu. DB má tři dokončené běhy a tři úspěšné `change.revert`.
  Nový záznam `unknown_failure` nevznikl. Dalších 17 případů bylo filtrováno.
  Nejde o celou desktopovou bránu ani cenovou kartičku 10/10.
- Základní packaged sada prošla **4/4**: skutečné R0, R2, R4 TypeScript
  a validátor R3 reportů. Validátor není nový osmifázový průchod R3.
- Finální úplná sériová regrese **selhala 1044/2/4**. Zdrojový hash se během
  ní nezměnil. Selhal `webpack-compiler-identity` na 15s timeoutu a
  `workspace` při čekání na uložení limitu 8 (hodnota zůstala 16).
  Zůstává také známé upozornění jsdom na `selectedcontent`.
- První samostatné opakování těchto dvou souborů skončilo **17/1**:
  kompilátor prošel, test nastavení znovu selhal. Oprava pouze testu nyní
  čeká na načtení výchozí hodnoty a potvrzené uložení; oba opakované požadavky
  musí stále obsahovat původních 16 kroků a být totožné. Po opravě prošlo
  **18/18**, následné typy desktopu a lint také. Produkční hash se nemění.
  Celá regrese se po opravě synchronizace znovu nespouštěla; failed výsledek
  se tím nepřeznačuje. Příčina timeoutu kompilátoru není prokázaná.

Přesný okamžik zařazení původního GUI čtení do fronty se neměřil;
řízený test prokazuje mechanismus, tři nové průchody jeho aktuální chování.
Původní občasnou chybu nelze označit za obecně odstraněnou jen ze tří případů.

Nový distribuční kandidát se nevytvořil kvůli neúspěšné finální regresi.
Starší instalační EXE tyto opravy **neobsahuje** a žádné EXE se neinstalovalo.
Původní PDF a ZIP mají shodné kontrolní součty. Žádné placené modelové běhy
ani nový síťový audit závislostí neproběhly.

Další krok: úspěšně zopakovat celou regresi po opravě testové synchronizace,
při další chybě změřit kompilátor místo zvýšení timeoutu; poté vytvořit nový
kandidát a ověřit cenovou kartičku přes skutečné desktopové nástroje.
Bezpečnost A, celá desktopová brána, fake 10/10, živé demo, čistý testovací
účet a obhajobové důkazy zůstávají otevřené.
