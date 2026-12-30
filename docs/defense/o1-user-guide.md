# Codryn — uživatelská příručka pro první obhajobu

Příručka popisuje současné ovládání zdrojové verze pro O1. Není potvrzením
akceptace R4/R5 ani výsledkem instalační zkoušky. Poslední instalačka neobsahuje
opravu návratu `c486275`. Finální distribuce vznikne až po dokončení a integraci
R4 a ověření společného kandidáta. Aktuální důkazy jsou v [indexu](o1-evidence-index.md).

## Instalace a první projekt

Pro finální zkoušku použijte podporované Windows 11 a vyhrazený testovací účet
bez osobních projektů a klíčů. Čistý účet ověřuje první spuštění bez dosavadního
nastavení; neznamená přeinstalování Windows. Tento krok zatím není provedený.

1. Až bude schválen finální kandidát, použijte jeho `Codryn-0.0.0 Setup.exe`
   spolu s odpovídajícím záznamem původu a kontrolním součtem. Starou instalačku
   z jiné větve nepovažujte za finální. Při blokaci instalace zaznamenejte chybu;
   nevypínejte ochrany Windows kvůli demonstraci.
2. Spusťte Codryn a otevřete samostatnou kopii demonstračního projektu.
   Zkontrolujte cestu a Git stav. Nepoužívejte zdrojový repozitář Codrynu ani
   důležitá osobní data jako pokusný projekt.
3. Cenovou kartičku připravte z počáteční varianty podle
   [postupu přípravy projektu](../../tests/support/fixtures/r5-price-card/standalone/README.md).
   Závislosti a potřebný Node.js připravte před prezentací; přítomnost desktopové
   aplikace sama nezaručuje dostupnost nástrojů projektu. Hotová `reference/`
   není vstupní projekt pro agenta.
4. Pro první bezpečně oddělené vyzkoušení zvolte v **Nastavení → Režim**
   možnost **Demo · připravený scénář**. Modelové odpovědi jsou připravené,
   ale operace se soubory a schválené příkazy jsou skutečné.

## Vlastní API klíč a projektová data

BYOK znamená použití vlastního API klíče a účtu poskytovatele.

1. V **Nastavení** vyplňte **Nový klíč** a zvolte **Uložit klíč**.
   Ověřte stav „Klíč je uložen chráněně“. Pokud chráněné úložiště není dostupné,
   neukládejte klíč do souboru v projektu jako náhradní řešení.
2. Přečtěte upozornění v části **Přenos projektových dat**. Souhlas
   **Rozumím a povoluji odeslání projektových dat** potvrďte pouze pro projekt,
   jehož obsah smíte poskytovateli předat. Tajemství a nesouvisející osobní data
   do ukázky nevkládejte. Pravidla ignorování nejsou důvodem k použití citlivého
   projektu během dosud neuzavřené bezpečnostní akceptace.
3. Režim **OpenAI API · gpt-6-luna** používá placenou službu. I tlačítko
   **Otestovat připojení** odešle krátký skutečný požadavek; UI uvádí limit
   32 výstupních tokenů a 10 sekund. Test neobsahuje projekt, ale může stát peníze.
   Tento návod ani uložení klíče nepovolují agentovi placené testování.
4. Před živou sérií stanovte počet pokusů a rozpočet. **Limit kroků** omezuje
   průběh relace, není finančním stropem účtu poskytovatele.
5. Klíč lze odebrat tlačítkem **Odstranit klíč**. Nevkládejte jej do chatu,
   snímků obrazovky, repozitáře ani hlášení chyby.

## Zadání, otázky a oprávnění

Pro schválený příběh použijte přesně:

> Přidej možnost zapnout slevu 10 %, zobraz výslednou cenu a doplň deterministické testy.

Na upřesňující otázku zvolte „Na celé Kč“; 105 Kč se slevou má být 95 Kč.
Odpověď na otázku určuje zadání. Není schválením pozdějšího příkazu.

Před schválením oprávnění přečtěte konkrétní akci, pracovní složku a časový
limit. Neočekávanou nebo nevysvětlenou akci zamítněte. Kontrola typů a testy
mají vlastní schvalování. Výstup a výsledek najdete v **Aktivitě**.
Při čekání nebo chybě neodesílejte opakovaně stejný požadavek jako náhradu
za zjištění stavu běhu.

## Kontrola výsledku a návrat změn

V panelu **Změny** přečtěte diff, tedy rozdíl původního a nového obsahu.
U kartičky mají být změněné jen čtyři cesty ze
[schváleného kontraktu](o1-demo-contract-draft.md). Text modelu „hotovo“
sám neprokazuje úspěch: zkontrolujte skutečné výsledky typů a testů i aktuálnost
označení **Ověřeno**. Další relevantní úprava může předchozí ověření zneplatnit.

Pro návrat použijte **Vrátit celou sadu**, potvrďte záměr a načtěte aktuální
detail. Ověřte vrácené položky a Git stav. Návrat změn není nový úspěšný test.
Pokud jste soubor mezitím upravili ručně, konflikt má zachovat novější obsah.
Částečný návrat neznamená obnovení celého projektu: některé soubory už mohou
být vrácené. Uchovejte aktuální obsah, zaznamenejte stav jednotlivých položek
a neprovádějte hromadný Git reset ani mazání dat aplikace.

## Chyba API a záložní ukázka

Po selhání API nejprve zkontrolujte, zda běh skončil a zda vznikly změny.
Potom výslovně vyberte **Demo** a použijte stejné zadání. Při částečných změnách
nejdřív vyřešte jejich stav; případně otevřete jinou připravenou čistou kopii
a přiznejte přípravu nového pokusu. Není to úspěšný automatický návrat.

Při pádu aplikace lze otevřít [lokální galerii](assets/r5-fake-2026-12-29/index.html).
Jde o historické snímky skutečného fake průchodu, nikoli živý model či video.
Podrobný prezentační tok je v [postupu předvádějícího](o1-rehearsal-runbook.md).

## Diagnostika a hlášení problému

Po skončení aktivního běhu otevřete **Diagnostika → Spustit diagnostiku**.
Kontroluje databázi, procesy a místní Git test R0 na připravených souborech,
bez modelu. Během aktivního běhu ji backend odmítne. Zelená diagnostika není
bezpečnostní akceptace R4 ani ověření celého demonstračního scénáře.

Pro hlášení uveďte verzi/původ balíčku, čas, režim Demo nebo API, stručné kroky,
očekávaný a skutečný výsledek, viditelný kód chyby a stav změněných souborů.
Přiložte očištěný snímek Aktivity a případné technické důkazy diagnostiky.
Před sdílením zkontrolujte cesty, obsah souborů a osobní údaje. Neposílejte
API klíč ani celou databázi bez konkrétního bezpečného postupu.
