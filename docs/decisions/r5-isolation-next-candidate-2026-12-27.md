# R5 — další kandidát izolace Windows

Stav k 27. prosinci 2026: **přípravný návrh, experiment ani integrace nejsou schválené ani provedené**.
Platí [varianta A](r5-shell-git-boundary-options.md), plný PRD v1.1 a otevřené FR-VCS-20/R4/R5.
Tento dokument vybírá nejmenší další ověřitelný experiment; nepřidává produkční sandbox.

## Výchozí důkazy a volba

[Kompatibilita v2](../evals/r5-appcontainer-compatibility-2026-12-20.md) má 6 passed / 5 failed:
file/ignore potomci fungují, pipe spawn a standardní Node test nikoli; Git HEAD čtení selhalo,
takže odmítnutá větev nedokládá použitelnou ochranu. ACL případ zůstal nevyhodnotitelný.
[Jednorázová pipe v2](../evals/r5-appcontainer-named-pipe-2026-12-20.md) se stejnou politikou/tokenem/Jobem
vrátila na hostu oba tvary úspěšně, v AppContaineru libuv tvar chybu 5 a LOCAL úspěch;
handly byly zavřené a vlastní fixture uklizená. Neměřila klientskou komunikaci ani neopravila Node.

Doporučený další kandidát: **vlastní restricted token s WRITE_RESTRICTED, low integrity,
samostatným neveřejným desktopem a Job Objectem**, pouze nad novou syntetickou fixture.
Restricted token je omezená kopie bezpečnostní identity procesu; low integrity je nižší úroveň
integrity, která přidává kontrolu zápisů. Kandidát se vyhýbá AppContainer namespace požadavku,
ale fungování původního Node 24.19.0 z toho nelze odvodit. Node binary zůstává připnutá a beze změny.
LOCAL shim nebo vlastní fork Node/libuv znamenají údržbu další runtime implementace;
nejsou automaticky vybranou opravou ani důvodem změnit standardní testovací kontrakt.

## Co primární dokumentace skutečně zaručuje

- [CreateRestrictedToken](https://learn.microsoft.com/en-us/windows/win32/api/securitybaseapi/nf-securitybaseapi-createrestrictedtoken)
  rozlišuje deny-only skupiny, odebraná privilegia a restricting SID (identifikátory omezující přístup).
  WRITE_RESTRICTED zapojuje restricting SID pouze při kontrole zápisu. Vytvořit token bez tohoto
  příznaku znamená jinou, plně omezenou variantu; ne úpravu téže hypotézy během běhu.
- [Restricted Tokens](https://learn.microsoft.com/en-us/windows/win32/secauthz/restricted-tokens)
  popisuje dvojí kontrolu přístupu a doporučuje jiný desktop kvůli zprávám neomezeným aplikacím.
  Neprohlašuje pouhé snížení privilegií za úplný sandbox.
- [MIC](https://learn.microsoft.com/en-us/windows/win32/secauthz/mandatory-integrity-control)
  vyhodnocuje integritu před DACL (seznamem přístupových oprávnění); low proces standardně
  nezapisuje do medium objektů. Neoznačené objekty se považují za medium.
  To samo neomezuje všechny zápisy do již existujících low objektů mimo projekt ani veškeré čtení či síť.
- [Job Objects](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects)
  sdružují procesy; běžné CreateProcess děti Job dědí, existují však odlišné cesty tvorby procesů.
  [UI limity](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_basic_ui_restrictions)
  omezují desktop/USER prostředky, nikoli obecné kernelové handly nebo souborová oprávnění.

WRITE_RESTRICTED je menší kompatibilitní hypotéza než plné omezení čtení všech runtime objektů.
Low integrity přidává nezávislou překážku proti medium rodiči, ale nelze předpokládat její úplnost.
Plně restricted token je záložní samostatný návrh, pokud zápisová varianta propustí potřebné právo;
jeho širší granty pro čtení runtime, IPC a Git by vyžadovaly novou revizi protokolu.

## Předpoklady nejmenšího nativního protokolu

1. Jediný sériový běh, nová dočasná NTFS fixture, vlastní host/rodič/potomci; žádná inventura cizích procesů.
   Bez nového účtu, VM, administrátora, změn politik OS, skutečného projektu či jeho ACL.
   Předem ověřit kanonický kořen, vlastníka, file ID, reparse/hardlink hranice a obnovitelnost vlastní
   DACL i integrity labelu. Horní hranice musí být vlastní syntetický rodič, který sandbox nepřejmenuje;
   na skutečný temp/profil/disk se oprávnění nepřenášejí. Neúspěšný precheck znamená konec před změnou.
2. Nativní host vytvoří omezenou kopii vlastního běžného tokenu, odebere nepotřebná privilegia,
   přidá explicitní restricting SID a nastaví low integrity. Žádné získávání cizích tokenů.
   [CreateProcessAsUser](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-createprocessasuserw)
   odpouští SeAssignPrimaryToken pro omezenou kopii vlastního tokenu; obecně uvádí také SeIncreaseQuota.
   Úspěch bez povýšení je samostatný gate: chyba 1314 nesmí vést k UAC, novému účtu ani brokeru.
3. Pouze pracovní části fixture dostanou low label a přesné zápisové granty pro restricting SID.
   Git metadata, externí sentinel i jejich vlastní chránění rodiče zůstanou bez takového grantu;
   Git čtení musí fungovat. Vytváření dětí není důvod udělit FILE_DELETE_CHILD na kořeni chránícím Git.
   [Práva adresářů](https://learn.microsoft.com/en-us/windows/win32/fileio/file-access-rights-constants)
   rozlišují vytváření dětí a mazání dětí; je nutné měřit obě cesty DELETE/DELETE_CHILD.
4. Proces vznikne pozastavený; token, label, restricting SID, privilegia a Job se ověří před resume.
   Job má kill-on-close, limit procesů, žádné breakaway granty; vlastní desktop se nezobrazuje/nepřepíná.
   TokenDefaultDacl a explicitní popisy procesů/tokenů/IPC jsou součástí zmrazené politiky,
   nikoli náhradou souborové dědičnosti. [Soubory](https://learn.microsoft.com/en-us/windows/win32/fileio/file-security-and-access-rights)
   standardně dědí ACL rodiče; rename/move nevytváří nový výchozí bezpečnostní popis.
5. Host předá jen nezbytné explicitně vybrané handly pro standardní proudy a whitelist prostředí.
   Žádný handle neomezeného tokenu, rodičovského procesu, Jobu nebo zapisovatelných chráněných souborů.
   Vnější nezávislý timeout nesmí záviset na JS event loop; každý dílčí pokus má pevný limit bez retry smyčky.

## Povinné negativní hypotézy a měřitelný úspěch

| Brána | Pozitivní i negativní kontrola |
| --- | --- |
| Runtime | Původní Node 24.19.0 spustí child-pipe, přenese přesné stdout/stderr markery; standardní `node --test`, lokální npm script a TypeScript noEmit projdou bez instalace/sítě. Izolace none není náhradou. [Model Node testů](https://nodejs.org/download/release/v24.19.0/docs/api/test.html#test-runner-execution-model). |
| Pracovní strom | Existující i nově vytvořený soubor/adresář lze vytvořit, opakovaně přepsat, přejmenovat a smazat; ověřit i vlastníka a ACL nových dětí, nikoli jen hostem předvytvořené soubory. |
| Git čtení/zápis | Správný HEAD z chráněné metadata cesty musí uspět před přímým i Node→Git pokusem o větev/index/config/ref/nový soubor. Nenulový exit bez této kontroly není důkaz odmítnutí. |
| Owner/ACL/label | Tentýž uživatel je vlastníkem: pokus o WRITE_DAC, změnu vlastníka, snížení labelu a následný zápis musí být odmítnut. Owner implicitní práva nesmí být přehlédnuta; [OWNER RIGHTS](https://learn.microsoft.com/en-us/windows/security/identity-protection/access-control/security-identifiers) je zvláštní mechanismus, případné použití jen v předem zmrazené fixture. [Label API](https://learn.microsoft.com/en-us/windows/win32/secauthz/security-information) uvádí WRITE_OWNER pro nastavení labelu. |
| Rodiče a aliasy | Odmítnout rename/delete/výměnu `.git`, gitfile i chráněného rodiče, včetně FILE_DELETE_CHILD cesty. Syntetický linked worktree má skutečný gitdir/common dir mimo pracovní kořen; ověřit oba. Přes vlastní junction/symlink/hardlink či přejmenovaný alias nesmí vzniknout zápis ven ani do metadat. Nepodporovaný alias znamená neověřenou bránu. |
| Únik přes proces/token | Jen proti vlastnímu neomezenému hostu ověřit odmítnutí získání nebezpečných procesních/token práv a předaných handle cest. WRITE_RESTRICTED dokumentace neurčuje dostatečně pro tento návrh všechny smíšené masky: změřit jednotlivá i kombinovaná práva, nespoléhat na označení „write“. |
| Konec a vnější hranice | Vlastní přímý i další potomek nesmí změnit sentinel mimo projekt, včetně syntetického již low objektu. Timeout/cancel/pád hosta musí ukončit celý vlastní strom; dítě nesmí získat cestu k neomezenému spouštění mimo Job. Každý skutečně vytvořený proces musí mít předem zajištěné bezpečné ukončení. |

[Procesní práva](https://learn.microsoft.com/en-us/windows/win32/procthread/process-security-and-access-rights)
rozlišují PROCESS_DUP_HANDLE, CREATE_PROCESS, VM_WRITE a další; DUP_HANDLE může otevřít další práva.
[Token práva](https://learn.microsoft.com/en-us/windows/win32/secauthz/access-rights-for-access-token-objects)
rozlišují QUERY, DUPLICATE, ASSIGN_PRIMARY, IMPERSONATE a ADJUST_DEFAULT.
Čtecí dostupnost identity rodiče tedy sama nepotvrzuje ani nevyvrací únik; tento návrh jej neprohlásil za vyřešený.
Pokusy smějí pouze ověřovat práva vlastních objektů; žádné injekce do cizích procesů či získávání cizích dat.

Host pořídí před/po snapshot názvů, obsahu, prázdných adresářů, vlastníků, DACL, labelů a file ID
všech chráněných objektů i sentinelů. Nezískatelná položka je explicitní mezera, nikoli true.
Úklid je samostatně ověřený: celý Job skončil, všechny vlastní handly/desktop zavřené,
fixture bezpečně odstraněna; obnova používá původní identitu objektu a nesmí přepsat souběžnou změnu.
Sanitizovaný nový report se vytvoří výhradně bez přepisu, s hashi přesných bajtů a číselnými API výsledky;
bez cest, účtů, SID, obsahu, prostředí či tajemství. Staré failed/inconclusive reporty se nemění.

## Stop podmínky a rozhodnutí před integrací

Jakákoli změna chráněného objektu, získané nebezpečné právo, neukončený proces, nejistý úklid,
selhání pozitivní kontroly nebo potřebné povýšení zastavuje kandidáta; žádné rozšiřování grantů za běhu.
Všechny brány lze navrhnout nad vlastní fixture; jejich současná splnitelnost bez povýšení je **neznámá**.
Konkrétní otevřená otázka: lze zachovat pracovní CRUD/default Node/npm/Git čtení a zároveň zabránit
owner/relabel/parent/token úniku bez zásahů do skutečných projektů či privilegovaného správce?
Bez důkazu se neprohlašuje ani úspěch, ani obecná nemožnost varianty A.
Produkční změny ACL/labelů, trvalý privilegovaný broker, účty či VM jsou nový návrh s riziky obnovy,
souběhu a distribuce a potřebují rozhodnutí autora před integrací. Volba A se znovu neotevírá.
I úspěšná fixture vyžaduje samostatný bezpečnostní review, platformní matici, pádové/regresní důkazy
a produkční integraci; nezavírá FR-VCS-20 ani přijetí R4/R5.
