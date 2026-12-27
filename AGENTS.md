# Codryn — pokyny pro agenty

Tento soubor je stručný provozní návod pro AI agenty pracující v tomto
repozitáři. Při každém novém úkolu nejdřív přečti tento soubor a
`PROJECT_CONTEXT.md`; u produktových změn potom také aktuální
`PRD_v1.1.md`.

## Co je autorita

- `PROJECT_CONTEXT.md` je živý kontext projektu a popisuje dlouhodobá pravidla.
- `PRD_v1.1.md` je aktuální produktový rozsah a schválený produktový kontrakt;
  `PRD_v1.0.md` je neměnný historický snapshot.
- `REGISTR_ROZHODNUTI_v1.1.md` je aktuální produktový registr; v1.0 zůstává
  historickým záznamem rozhodnutí.
- `docs/product/` obsahuje doprovodné dokumenty v1.0 a historické PRD,
  roadmapy, etapizace, registry rozhodnutí a brainstorming. Samy o sobě
  nepřebíjejí aktuální PRD a PROJECT_CONTEXT.
- Technická rozhodnutí k implementaci jsou v `docs/decisions/` a architektura
  v `docs/architecture/`.

## Jak pracovat

- Komunikuj s autorem česky a používej srozumitelný jazyk. Technický termín
  vždy při prvním použití krátce vysvětli.
- Před změnou zkontroluj aktuální stav branche, diff a existující testy.
- Zachovej hranice `apps/desktop`, `backend/core`,
  `backend/infrastructure`, `shared` a `tests/support`.
- Backend je zdroj pravdy; Electron renderer nesmí dostat přímý přístup k Node
  API. Vstupy na hranicích validuj a citlivá data nezapisuj do logu.
- Příkazy spouštěj s omezeným pracovním adresářem, timeoutem a kontrolou
  oprávnění. Nikdy neukládej API klíče do repozitáře.
- Po změně spusť přiměřené testy, typecheck, lint a kontrolu závislostí.
  Úspěch oznamuj až podle skutečného výstupu kontrol.
- Neprováděj destruktivní operace bez výslovného zadání. Nezasahuj do
  `Dokumentace příklady/`, pokud k tomu autor výslovně neřekne jinak.

## Git

- Pracuj na samostatné feature branchi; změny commituj po smysluplných celcích.
- Před commitem ověř, že staging obsahuje jen změny tohoto úkolu.
- Push a PR dělej pouze na výslovnou žádost autora.

## Dokončení první obhajoby

- Jediný společný základ je `codex/first-defense-finalization`; postup a role starých větví jsou v `docs/first-defense-source.md`. Pro nové dokončovací úkoly vycházej z této linie, ne ze starého mainu nebo dílčí UI/R5 větve.
- Hlavní pracovní složka projektu má být na této větvi; ostatní worktree nepovažuj za zdroj finální verze. Nezasahuj do jejich rozpracovaných změn.
- Finální distribuci vytvářej přes `npm run make` s kontrolou společného původu a aktuálního balíčku. Starší instalačka z jiné větve není finální verze pro obhajobu.
