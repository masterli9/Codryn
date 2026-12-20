# O1 — hranice schváleného shellu a Git koordinace

Stav: **autor zvolil variantu A; současný kontrakt zůstává v platnosti**.
Datum: 20. prosince 2026. Dosud platí PRD v1.1 a všechny jeho bezpečnostní
podmínky. Tento dokument žádnou bránu nezaškrtává.

## Konkrétní překážka

[PRD v1.1](../../PRD_v1.1.md) FR-VCS-20 a §11.4 požadují společnou cestu
stavových Git operací rendereru i agenta. [Roadmapa](../product/ROADMAP.md#r4-integration-followup)
výslovně ponechává otevřené nepřímé spuštění Gitu ze schváleného skriptu.

Aktuální `prepareCommandApproval` v
`backend/infrastructure/src/model/r3-runtime-factory.ts` přesměruje známé
přímé vytvoření větve na chráněnou Git službu. Pro jiný executable vrátí
`null`; následuje běžný `R2CommandRunner`. Schválený Node/PowerShell nebo
projektový test může sám spustit Git či změnit jeho soubory. Kontrola jména
programu ani textu příkazu nezajišťuje dědičnou ochranu jeho potomků.
Windows Job Object řeší životní cyklus procesu, nikoli tuto hranici přístupu
k souborům. Existující kód proto nedokládá plnou záruku FR-VCS-20 pro
libovolný schválený program.

## Varianta A — zachovat současný kontrakt

Před přijetím R4/R5 musí experiment ověřit vymahatelnou ochranu souborů Gitu
a všech potomků libovolného schváleného programu, poté musí vzniknout
produkční integrace s regresními a pádovými důkazy. Nelze slíbit, že stačí
omezit názvy spouštěných programů nebo seznam známých testovacích příkazů.
Při neúspěšném experimentu se požadavek neuzavře. Rozsah PRD se nemění.

## Varianta B — výslovně užší záruka O1

Autor může schválit změnu produktového a bezpečnostního kontraktu:

- společná koordinace a Git audit jsou garantované pro vyhrazené stavové
  operace aplikace a nástroje agenta, které používají Git službu Codrynu;
- libovolný ručně schválený shell/projektový skript je z hlediska Gitu externí
  aktér, stejně jako jiný uživatelův terminál; jeho obecné schválení není
  důkaz, že používá koordinátor nebo že nemůže poškodit Git metadata;
- všechny Git operace Codrynu nadále ověřují čerstvý index/HEAD/větev,
  očekávané hodnoty, cizí zámky a nejistý konec. Neznámý proces se nesmí
  automaticky prohlásit za ukončený a jeho evidence se nesmí smazat;
- UI schválení a bezpečnostní dokumentace musí tuto konkrétní hranici
  vysvětlit; původní obecná záruka se nesmí vydávat za splněnou.

Jde o změnu §11.4/FR-VCS-20 a návazné akceptace, nikoli o redakční výjimku.
Vyžaduje výslovné rozhodnutí autora, novou verzi PRD a příslušný registr.
Bez tohoto rozhodnutí se neimplementuje ani nezačne platit.

Ani tato varianta sama neřeší vlastnictví pomocného indexu, výměnu metadat,
obnovu agenta, regresi ani zkoušky R5. Ostatní brány zůstávají povinné.

Rozhodnutí autora (20. prosince 2026): **A — zachovat plnou záruku a ověřit
izolaci**. Varianta B není schválená. Následuje pouze omezený experiment
nad vlastními dočasnými projekty; produkční záruka se neprohlašuje za splněnou.
