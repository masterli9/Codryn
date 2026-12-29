# R5 — fronta workspace a sdílení kontroly Gitu

## Co je prokázané

Diagnostický průchod starého produktu `35c79ed3…` prošel **1/1** za
119,23 s celkem (případ 92,212 s). Sonda zaznamenala 216 požadavků pro
jeden pracovní adresář. Nezapisovala cesty, obsah projektu ani volné chyby;
jen čísla požadavků, časy, režim a souřadnice volání v konkrétním balíčku.
Jde o instrumentovaný běh; jeho výkon nelze vydávat za běžné měření aplikace.

Nejdelší čekání skenu: **4580,162 ms**. Rezervace před ním byly:

| ID | Operace | Držení rezervace |
| --- | --- | --- |
| 108 | Kontrola Gitu při čtení projektu | 599,207 ms |
| 109 | Cílený patch | 2999,678 ms |
| 110 | Další kontrola Gitu při čtení projektu | 492,016 ms |
| 111 | Další kontrola Gitu při čtení projektu | 534,684 ms |
| 112 | Čekající sken workspace | Po získání rezervace pracoval dalších 571,187 ms |

ID 112 čekalo od času 42854,548 do 47434,710 ms. Nejde o deadlock ani
ztracené uvolnění: všechny uvedené operace skončily. Původní queue signál
ID 112 vypršel až **po získání** rezervace; není to selhání skenu, který již
používal vlastní oddělený limit. Poslední záznam 216 se ukládal za běžící
periodické kontroly těsně před zavřením aplikace; nemá zaznamenané dokončení
a není důkazem úniku rezervace. Celý původní běh se bezpečně ukončil.

Historický neúspěšný vizuální V1 [zůstává FAILED](r5-visual-2026-12-29.md).
Sonda neprokazuje, že jej způsobila přesně stejná posloupnost.

[Úplná sanitizovaná stopa](r5-workspace-queue-trace-2026-12-29.json) zachovává
113 projektových Git kontrol, 72 skenů, 26 diffů, 4 patche a 1 návrat;
kořen je označen pouze číslem 1. Sousední report uvádí otisky a konkrétní
posloupnost 108–112. Žádné tvrzení o zrychlení z porovnání různých běhů.

## Řízená reprodukce a oprava `c9b92bf`

Nové tři řízené testy před opravou selhaly ze správného důvodu:
souběžná čtení stejného projektu založila dvě rezervace místo jedné;
poslední zrušený požadavek zůstal čekat za drženou rezervací. Původní
`inspectGit` nepředával signál volajícího při čekání do `filesystemEffect`.
Jde o samostatně prokázanou chybu rušení, nikoli domnělou příčinu vizuálního V1.

Oprava sdílí pouze rozpracovanou kontrolu stejného kanonického kořene.
Dokončený Git výsledek se necachuje. Každý odběratel má vlastní rušení;
odchod posledního ruší i čekání a aktivní práce nejdřív bezpečně doběhne.
Zrušení se již nevydává za nedostupnou složku. Zůstává dosavadní 30s limit
Git kontroly i oba oddělené 5s limity observeru; žádné jejich navyšování.

Po opravě nové testy **3/3**, následně související sada **19/19 v 5 souborech**:
projektová služba, sdílené Git kontroly, observer, refresh a perzistence
projektu. Celé typy, cílené typy testů, lint a hranice závislostí prošly
(453 modulů / 1679 vazeb). První kontrola lint selhala na zápisu typového
importu v testu; opravený lint a typy mají vlastní úspěšný záznam.

První návrh testovacího prostředí selhal na nemožnosti spy nad nativním ESM
exportem; další oprava synchronizace měla rekurzivní spy. Tyto neúspěšné
reporty zůstávají diagnostikou testu. Platný výchozí red report je až
`r5-project-inspection-red-v4.json`, ne předchozí chyby prostředí.

## Nový balíček a hranice přijetí

Přesné identity nového aplikačního balíčku z `c9b92bf` a výsledek jediného
běžného fake průchodu bez sondy jsou v [sousedním reportu](r5-project-inspection-2026-12-29.json).
Nový produkt má hash `f00015fb98277e7ef5a20f241c9ea497e26b28ae501e5ff094e2089a500f0411`.
Package **PASS**, běžný fake **1/1**, bez sondy, skipů nebo opakování;
celkem 120,04 s, případ 88,057 s. Profil `r5-price-pilot-MK6vOA` potvrdil
obě kontroly, čtyři změny a přesné obnovení původních souborů, indexu, HEAD,
statusu a vlastní poznámky. Identita produktu před/po případu souhlasí.
Předchozí 10/10, HTTP 503, desktopových 37 případů a galerie patří starému
produktu `35c79ed3…`; automaticky se na novou opravu nepřenášejí.

Instalační EXE/ZIP se znovu nevytvářely a opravu `c9b92bf` **neobsahují**.
Úplná regrese ani celá desktopová brána se neopakovaly. Žádné placené modelové
požadavky. Do R4 worktree, chráněných příkladů a uživatelského PDF/ZIP se
nezasahovalo. **R4/R5 nejsou přijaté.** Bezpečnost A, nová opakovatelnost,
živý scénář, čistý testovací účet a obhajobové zkoušky zůstávají otevřené.
