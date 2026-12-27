# Oprava konzultačního buildu — 18. 12. 2026

Původní příprava chybně vycházela z `main` (`611bc20`), přestože dokončené
UI z předchozího chatu bylo na `codex/desktop-ui-refinement` (`96cc68e`).
Chyběly proto barevné stavy agenta, novější rozložení detailu a opravené
rozestupy. Včerejší nález nesouladu emulovaného a skutečného okna tuto chybu
výběru zdrojů neřešil; rozměrové kontroly neprokazují aktuálnost UI.

Celá UI větev včetně backendových souhrnů chatů a ukládání konceptů byla
bez konfliktů začleněna do `codex/december-consultation` lokálním merge
commitem `94a989b` (rodiče `c5c69e3`, `96cc68e`). Produkční zdroje, sdílené
kontrakty i přejaté testy se shodují s UI větví. `main`, vzdálené větve
a původní UI worktree nebyly změněny; push ani PR neproběhly.

## Aktuální výstup

Finální sada: `.r3-artifacts/december-consultation-P8wM0A/`.
Obsahuje aktuální spouštěcí soubor, nový samostatný profil, osm snímků ukázky,
osm kontrolních snímků rozložení, HTML galerii a strojový `report.json`.
Soubory `Spustit-konzultaci.cmd` a `Zalozni-ukazka.html` ve dříve předané sadě
`december-consultation-eLmo1M` nyní odkazují na tuto opravenou sadu. Jejich
původní obsah je zachovaný s příponou `.before-ui-correction`; původní profil
a snímky nebyly smazané.

Nový příkaz `npm run package` skončil kódem 0. `verifyBuild()` následně
ověřil totožnost zdrojů a balíčku:

| Část | SHA-256 |
| --- | --- |
| Zdroj | `d62ac9df7ec6aed9f1e60d88f74ba3ea3f48cb2281d776c06063863f14294fd2` |
| ASAR | `4aece506a09cf4a8e17efea0024fa1f651c958c72761419107d48666baa3ffcd` |
| EXE | `7c97b7f1fc2d48a77c6105e25d1cb7301b06079593500a3ac13ae8ed3744fc09` |

## Ověření v novém Windows balíčku

Příprava proběhla přes skutečné UI s odděleným profilem, bez placeného API
a bez ručních zápisů do databáze. Prošla kódem 0. Nově vyžaduje současně
stavový štítek v záhlaví, odpovídající kompaktní ikonu vybraného chatu,
záložky **Změny / Aktivita / Kontext** a naměřenou mezeru 8 px v projektové
navigaci. Starý build tyto kontroly nesplní.

Ověřené stavy:

- **Čeká:** skutečné čekání na povolení testovacího příkazu.
- **Skončil:** oprava souboru, skutečný úspěšný test a samostatné **Ověřeno**.
- **Chyba:** záměrné zamítnutí příkazu v samostatném projektu.
- **Pracuje:** skutečně běžící příkaz s průběžným výstupem ve vestavěném
  offline scénáři `stream`; modrý stav měl detail „Ověřování výsledku“.
- **Zastaven:** následné backendem potvrzené zastavení tohoto příkazu.
- **Skončil po restartu:** dokončený chat, jeho diff a ověření zůstaly dostupné.

Všechny tři záložky detailu byly skutečně přepnuté a pořízené. Prošly také
kontroly skutečného nativního okna při požadovaných 900×640, 1099×700,
1280×720 a 1440×720, vždy ve světlém i tmavém motivu. Okno se vešlo na monitor,
dokument nepřetékal a rozměr obsahu odpovídal nativnímu oknu s tolerancí
dvou pixelů. Podrobné rozměry včetně zaokrouhlení Windows při 125% měřítku
jsou v reportu. Široký dokončený stav ve světlém motivu a úzký stav
v tmavém motivu byly také vizuálně prohlédnuté.

## Automatické kontroly

- Typecheck všech workspace balíčků, lint a kontrola hranic závislostí prošly;
  429 modulů / 1560 vazeb.
- Sériová cílená regrese prošla **185/185 testů v 39 souborech**:
  `apps/desktop/test`, `shared/test`, `r3-chat-persistence`,
  `r3-projection-store` a `chat-draft-store`. Zaznamenaný výpis
  `R0 smoke startup failed.` pochází ze zeleného startup testu.
- Samostatně prošla kontrola syntaxe a lint přípravného skriptu.
- Ověřena existence nových spouštěcích souborů i všech tří demonstračních
  projektů a shoda reportu s aktuálním buildem.

Protokoly: `.r3-artifacts/december-ui-correction-build.log`,
`december-ui-correction-checks.log` a `december-ui-correction-preparation.log`.
Jde o opravu přípravy konzultace a ověření přejatého UI, nikoli o přijetí
celého R4, úplnou regresi repozitáře, zkoušku fyzického projektoru nebo
živého placeného modelu.
