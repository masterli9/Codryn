# Cílená Git desktop diagnostika

- Jediný běh, 1 prošel, 1 selhal po 60 s při čekání na povolení, 10 non-Git přeskočeno, 8 dalších neprovedeno kvůli bail. Celkem 135,07 s.
- Bezpečný záznam určil `prepare_model_turn`, `Error`, zabalený hlavní soubor řádek 12, sloupec 2815696. První zachycený rámec obsahuje `new Error("R2_GIT_CANCELLED")`. Úplný zásobník ani vlastník rušícího signálu nejsou potvrzeny.
- Druhý běh skončil ve `waiting_for_model` po třech nástrojích s `R1_INTERNAL_ERROR`. Časová osa, kontrolní součty a omezení jsou v [diagnostice](gui-git-diagnostic-20261228T094724218Z-b5e1dd11.json).
- Původní surový výstup je v `.r3-artifacts/gui-git-diagnostic-20261228T094221452Z-40b40474.log`. Balíček byl vytvořen jednou. Instalační soubory nevznikaly.

## Časování a závěrečná kontrola

- Druhý běh začal 09:43:42.093 UTC. Čtení skončilo 09:43:51.725, úprava 09:43:58.758, stav `waiting_for_model` nastal 09:43:58.765 a selhání 09:43:59.938. Ovladač vyčerpal 60 s při čekání na povolení. Časy jednotlivých nástrojů obsahuje JSON. Samostatné časy interních dotazů ovladače nebyly měřeny.
- Před GUI prošly kontrola zdroje a balíčku. Po GUI již souběžná práce R5 měnila zdrojové soubory, takže opakovaná kontrola aktuálního zdroje a sestavení neprošla. Hash ASAR a EXE odpovídá testovanému balíčku. PDF a ZIP odpovídají referenčním hashům. Počet vlastních procesů Codryn byl 0.
