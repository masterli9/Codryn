# Příprava prosincové konzultace — 17. 12. 2026

**Nahrazeno 18. 12. 2026:** tento balíček obsahoval starší UI z `main`.
Chyběly hotové změny z `codex/desktop-ui-refinement`, včetně barevných stavů
a opravených rozestupů. Rozměrové kontroly níže tuto chybu výběru zdrojů
neodhalily. Aktuální výsledek je v
[protokolu opravy](2026-12-18-consultation-ui-correction.md).

Podklad je prosincová část školního zadávacího listu. Příprava přidává scénář
konzultace a skript `scripts/prepare-december-consultation.mjs`; nemění
produkční rozhraní, jeho styly ani stav přijetí R3/R4.

## Výstup na tomto počítači

Finální místní sada: `.r3-artifacts/december-consultation-eLmo1M/`.
Obsahuje spouštěcí soubor, oddělený profil, záložní HTML galerii, šest snímků
hlavního scénáře, osm kontrolních snímků rozložení a `report.json`.
Demonstrační projekty jsou v samostatných dočasných složkách vypsaných
v reportu a `ZACNI-TADY.txt`. Původní běžný uživatelský profil se nepoužívá.
Do konzultace je nutné zachovat také tyto projekty a celou distribuční složku.

Historie vznikla přes UI skutečného Windows balíčku. Standardní offline model
provedl opravu součtu, vyžádal schválení příkazu a spustil skutečný test;
výsledek se zobrazil jako **Ověřeno**. Další projekt dokládá neúspěšný běh
po záměrném zamítnutí příkazu. Pouze stav „pracuje“ používá vestavěný testovací
model s pozastavenou odpovědí; následně byl zastaven přes UI. Závěrečný
restart bez testovacího scénáře znovu zobrazil hotovou konverzaci, diff
a ověřený výsledek. Nebylo použito placené API ani ruční zápis do databáze.

## Ověřený balíček

Zdrojový commit před přípravou: `611bc20` (`main`). Příprava je na samostatné
větvi `codex/december-consultation`.

| Část | SHA-256 |
| --- | --- |
| Zdroj | `087188751e6627f89f2f0cf8707cd30422b712464435f7f82b1c5e4f8056ab27` |
| ASAR | `cc54cb116171c15b343c0415b825a519b6b5d3aa83b7be4f6b6054737d67d76c` |
| EXE | `ad906f2ea8a0e05807e5f66774f0c88ae4f9f7d229225df74d0ca90afd410e19` |

První sestavení v sandboxu selhalo na `ENOTFOUND github.com`. Síťově povolené
sestavení dokončilo Forge packaging a vytvořilo `.r3-artifacts/build.json`,
ale jeho vnější pětiminutový časovač těsně před koncem oznámil timeout.
Tento příkaz tedy není evidován jako úspěšný. Následující příprava již samostatně
ověřila shodu zdrojového, ASAR a EXE otisku pomocí `verifyBuild()` a prošla
včetně skutečného spuštění a restartu výsledného balíčku.

## Oprava pozorovatele velikosti okna

Autor při první přípravě upozornil na zdánlivě rozbité přizpůsobování oknu.
Měření doložilo chybu přípravy: Playwright `page.setViewportSize(1440×900)`
v Electronu změnil emulovanou velikost obsahu, ale skutečné okno zůstalo
1368×768 a jeho obsah přibližně 1354×706. Obsah a viditelná plocha tak neměly
stejnou velikost. Nešlo o doloženou regresi produkčního CSS.

Skript nyní mění `BrowserWindow.setContentSize`, omezuje rozměr podle pracovní
plochy monitoru a čeká na odpovídající rozměr obsahu. Nevynucuje virtuální
viewport. Ověření na tomto Windows monitoru s měřítkem 125 %:

| Požadovaný obsah | Naměřený obsah ve světlém motivu | Tmavý motiv |
| --- | --- | --- |
| 900×640 | 902×642 | 900×642 |
| 1099×700 | 1102×702 | 1102×702 |
| 1280×720 | 1282×722 | 1282×722 |
| 1440×720 | 1442×722 | 1442×722 |

U všech osmi průchodů se nativní a DOM rozměry lišily nejvýše o dva pixely,
dokument nepřetékal v žádném směru a celé okno se vešlo do pracovní plochy
monitoru. Zavření a znovuotevření detailu fungovalo. Rozdíly proti požadované
velikosti vznikají při převodu rozměrů a škálování Windows; skutečné rozměry
jsou zachované v reportu. Snímek 900×640 a závěrečný široký snímek byly
vizuálně prohlédnuté. Vodorovné posouvání dlouhých řádků v diffu zůstává
běžným chováním komponenty.

Nejde o úplnou kontrolu všech obrazovek či fyzickou zkoušku projektoru.

## Kontroly

- Typecheck, lint a kontrola hranic závislostí prošly; 424 modulů / 1559 vazeb.
- Cílené testy workspace, run-detail, desktop-store, startup a subscriptions:
  mimo sandbox **25/25 prošlo**. První sandboxový pokus měl 23 úspěchů
  a dvě `EPERM` chyby při vytváření adresářových odkazů; výsledek je zachovaný.
- Po změnách přípravného skriptu prošel samostatný lint a `node --check`.
- Finální příprava s nativním oknem skončila kódem 0. Osm rozměrových
  kontrol i zachování historie po restartu má potvrzení v `report.json`.
- Úplná zdrojová či desktopová regrese R4 se v této přípravě nespouštěla.
  Dříve evidované otevřené body R4 zůstávají platné.

Protokoly jsou v `.r3-artifacts/december-checks.log`,
`december-ui-tests.log`, `december-build.log` a
`december-preparation-native-window.log`.
