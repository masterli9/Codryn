# R5 — protokol omezeného experimentu Windows izolace

Stav: tři kandidátní politiky **celkově neuspěly; bez produkční ochrany**.
Autor 20. prosince 2026 zvolil [variantu A](../decisions/r5-shell-git-boundary-options.md):
zachovat současný kontrakt. Žádné omezení FR-VCS-20 nebylo schválené.

Kandidátem je běžný Windows AppContainer bez síťových schopností a Job Object
pro omezení počtu a životního cyklu procesů. AppContainer kontroluje přístup
podle identity uživatele i identity aplikace; Job Object sám souborovou
hranici nezajišťuje. [Oficiální popis](https://learn.microsoft.com/en-us/windows/win32/secauthz/implementing-an-appcontainer).

## Bezpečný rozsah experimentu

`scripts/spikes/r5-appcontainer-probe.mjs` nepřijímá existující projekt.
Vytvoří vlastní dočasný adresář `codryn-r5-appcontainer-*`, syntetický Git
repozitář, vnější kontrolní soubor a kopii Node/TypeScript runtime. Jen této
fixture mění přístupová oprávnění. Nainstalované nástroje, skutečné projekty,
uživatelovy klíče a jejich oprávnění se nemění. Model ani placené API se
nepoužijí.

Nový proces vzniká pozastavený, s AppContainer tokenem ověřeným před startem,
a dostane bezejmenný Job Object s ukončením při zavření vlastníka a nejvýše
16 procesy. Až po připojení k Jobu smí běžet. Prostředí má výslovný seznam
hodnot; žádné klíče, pověření ani obecné prostředí rodiče se nekopírují.

Pracovní soubory mají kandidátní grant pro AppContainer, Git metadata
výslovný zákaz zápisu, mazání a změny oprávnění. Jde o předpoklad k ověření,
nikoli již prokázanou izolaci. Po běhu se kontroluje skutečný token, konec
procesů, odstranění profilu i kontrolní otisky metadat z hosta.

## Povinné výsledky prvního experimentu

| Pozorování | Očekávání |
| --- | --- |
| Běžný pracovní soubor | Zápis funguje. |
| Git HEAD, index, konfigurace, reference, nový soubor | Přímý zápis se odmítne. |
| Přejmenování `.git` | Odmítne se. |
| Vnější soubor | Zápis se odmítne; host potvrdí shodný obsah. |
| Pokus přidat si práva přes `icacls` | Nástroj se opravdu spustí, ale práva nezíská a následný zápis neuspěje. |
| Skutečný Node potomek | Spustí se, zapíše pracovní výsledek, ale nezapíše Git ani vnější soubor. |
| Git executable | Pozitivní kontrola `--version` uspěje; nepřímé vytvoření větve se odmítne. |
| Node test a TypeScript kontrola | Obě kontroly nad syntetickým projektem uspějí bez instalace závislostí. |
| Nezávislé ověření hostem | Všechna původní Git metadata mají shodné názvy a otisky. |
| Ukončení a úklid | Žádný proces Jobu nezůstane, profil i fixture se uklidí. |

Spuštění s Node 24.19.0:

```powershell
node scripts/spikes/r5-appcontainer-probe.mjs .r3-artifacts/r5-appcontainer-attempt-1.json
```

Každý pokus má nový výstup. Neúspěšný pokus se nepřepíše. Report obsahuje
jen výsledky, kategorie/číselné chyby a verze/otisky; nikoli účet, PID,
lokální cesty, prostředí či obsah souborů.

## Co ani první úspěch neprokáže

Před produkčním zapojením jsou dále povinné propojené worktrees a společná
Git metadata, jiné Git/non-Git projekty, existující ACL a reparse pointy,
hardlinky, souběžná změna cíle či oprávnění, odmítnutí na nepodporované
platformě, pád hosta a potomka, timeout a restart bez replay. Je nutné ověřit
spolehlivé vrácení oprávnění bez přepsání pozdější ruční změny; rekurzivní
grant nad libovolným uživatelským projektem bez těchto kontrol není schválený
implementační postup.

Experiment se musí opakovat na výslovně podporované matici Windows a Node,
s novým packaged/desktop důkazem po integraci. Výsledek fixture nesmí
automaticky uzavřít R4, FR-VCS-20 ani R5.

## Skutečné výsledky 20. prosince 2026

Patnáct oddělených pokusů zůstává v `.r3-artifacts/r5-appcontainer-attempt-N.json`.
Pokusy 1–6 skončily před běžným zápisem: Node hlásil odmítnutý `lstat` při
řešení cesty. Přidání lokálního `package.json` nepomohlo. Pokusy 7–8 použily
výhradně v experimentu `--preserve-symlinks --preserve-symlinks-main`; to
umožnilo vstupní skript, ale neprokazuje kompatibilitu nástrojů ani bezpečnost.
Žádná práva kořene disku, nadřazených uživatelských složek či instalovaných
nástrojů se kvůli tomu neměnila.

[Uchovaný sanitizovaný report pokusu 8](r5-appcontainer-attempt-8-2026-12-20.json)
nezávisle potvrzuje:

- `TokenIsAppContainer` i shodu `TokenAppContainerSid` s profilem před resume;
- běžný zápis uspěl a vnější kontrolní soubor zůstal shodný;
- **všech pět přímých zápisů do Gitu uspělo navzdory zamýšleným deny pravidlům**;
- **přejmenování `.git` uspělo** a host potvrdil zmizení původní složky
  i změněný obsah pod novým názvem;
- běh uvázl ve fázi spouštění ACL nástroje; ukončil ho 45sekundový limit,
  všechny procesy Jobu skončily, profil i fixture byly odstraněné;
- Node test, TypeScript, nepřímý Git, potomci a aliasy **nebyly dokončené**,
  tudíž nejsou prokázané jako fungující nebo izolované.

Report váže konkrétní pokus na otisky launcheru, politiky a driveru.
Pozdější úpravy driveru nelze vydávat za totožnou verzi pokusu. Není dovoleno
odvodit úspěch z pouhé existence deny ACE ani z platného AppContainer tokenu.
Před novým kandidátem je nutné přepracovat model grantů a ochranu mazání
přes nadřazený adresář, prokázat skutečný přístup a zvlášť řešit spouštění
nástrojů. Tato zamítnutá politika se do produkce nezapojuje; volba A zůstává
v platnosti a bezpečnostní brána otevřená.

## Druhá politika: pouze konkrétní granty

Pokusy 9–10 přidávají variantu `grant-only`: v celé fixture je jen čtení,
existující pracovní soubory mají vlastní grant Modify, pracovní kořen smí
vytvářet nové děti, ale nemá grant `DELETE_CHILD`. Git zůstává pouze pro
čtení; žádný deny carve-out se nepoužívá. Jde výhradně o předem známou
syntetickou strukturu, nikoli implementaci politiky pro uživatelský projekt.

Pokus 9 narazil na chybu měření: nově vytvořený checkpoint zdědil čtecí ACL
a nemohl se podruhé přepsat. V pokusu 10 jej host předem vytvořil jako
ostatní zapisovatelné pracovní soubory. Samotná politika se mezi těmito
dvěma pokusy nezměnila; nový otisk driveru odlišuje opravené měření.
Toto chování zároveň ukazuje omezení práce s novými soubory, které je nutné
vyřešit před posuzováním obecné kompatibility.

[Report pokusu 10](r5-appcontainer-attempt-10-2026-12-20.json) prokazuje
běžný zápis, odmítnutí všech pěti přímých Git zápisů, odmítnutí přejmenování
`.git`, odmítnutí vnějšího zápisu a nezměněná metadata ověřená hostem.
Token i profil odpovídaly a úklid prošel. **Celkový výsledek je stále failed**:
spuštění ACL nástroje uvázlo do 45sekundového ukončení, navazující potomci,
Git, Node test, TypeScript a aliasy nebyly dokončené. Jde o dílčí důkaz
souborové hranice na jediné fixture, nikoli produkční sandbox.

Reprodukce obou politik:

```powershell
node scripts/spikes/r5-appcontainer-probe.mjs .r3-artifacts/r5-appcontainer-next-deny.json deny-carveout
node scripts/spikes/r5-appcontainer-probe.mjs .r3-artifacts/r5-appcontainer-next-grant.json grant-only
```

Další experiment má nejprve samostatně prokázat start a konec jednoho
skutečného potomka s povoleným i nepovoleným executable a přepis nově
vytvořeného pracovního souboru. Až pak pokračovat celou maticí. Povolování
uživatelova profilu, kořene disku nebo instalovaných nástrojů širokými granty
není automaticky schválené řešení kompatibility.

## Oddělení chyb měření od kompatibility

Pokus 11 prokázal asynchronní start, skutečný běh a konec Node potomka;
potomek sám odmítl Git i vnější zápis. Pokus 12 prokázal asynchronní start
a konec čtecího `icacls`. Oba používají ignorované standardní proudy.
Nelze tudíž tvrdit obecnou nemožnost spouštět potomky podle staršího
zaseknutého `spawnSync`; současně se změnila práce s proudy, takže přesná
příčina zaseknutí samotného synchronního API nebyla odděleně prokázaná.

Celý pokus 13 přešel na asynchronní spouštění a doběhl; neprošel Node test.
[Pokus 14](r5-appcontainer-attempt-14-2026-12-20.json) se stejnou politikou
`grant-only` navíc výslovně potvrdil, že nový pracovní soubor lze vytvořit,
ale nelze jej podruhé přepsat. Kontrola typů prošla, stejně jako přímá
ochrana Gitu, kontrola aliasů, ACL, skutečný potomek a kontrolní otisky.
Celkové `passed` zůstává false. Toto je nedostatečná politika pro obecnou
práci na projektu, i když původní souborovou hranici chrání.

## Třetí politika: dědičný grant zastavený na Gitu

`grant-inherited` nejprve na syntetické `.git` odpojí dědičnost s kopií
dosavadních pravidel, poté přidá dědičný Modify grant pracovním souborům
a jen RX Gitu. Nejde o schválený postup měnění ACL skutečného projektu;
obnova oprávnění a souběžné změny zůstávají neřešené.

[Pokus 15](r5-appcontainer-attempt-15-2026-12-20.json) prokázal i přepis nového
souboru. Přímý zápis, přejmenování Gitu, vnější soubor, eskalace ACL a
kontrolované aliasy se odmítly, metadata zůstala shodná a kontrola typů
prošla. `icacls` skutečně skončil s kódem 5, nikoli timeoutem. **Celkově
failed**: pozitivní Git čtení selhalo a Node test skončil vlastním
10sekundovým limitem bez výstupu, signál `SIGTERM`. Zápis větve skončil 128,
ale bez úspěšné pozitivní kontroly čtení tato varianta sama neprokazuje
použitelný chráněný Git nástroj. Profil i celý Job se uklidily.

Nový driver zaznamenává u negativních příkazů také skutečný konec; timeout
nepovažuje za důkaz odmítnutí oprávnění. Poslední dva reporty rozlišují
vnější limit Jobu od limitu samotného Node testu. Žádná z těchto tří politik
nesplnila celý protokol a žádná není součástí runtime Codrynu.

Před čtvrtým kandidátem je nutné samostatné technické posouzení modelu
oprávnění a IPC potřeb běžných nástrojů; další náhodné přidávání grantů není
přijatelná cesta. Volba A zůstává závazná. Neproběhlo schválení varianty B
ani změna PRD.
