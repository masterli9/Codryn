# O1 — index aktuálních důkazů

## Nejnovější stav a úplnost

[Úplný kontrolní seznam 26 povinných kritérií](o1-mandatory-acceptance-checklist.md)
odděluje dílčí důkazy, neprovedené zkoušky a body k převzetí z R4.
[Uživatelská příručka](o1-user-guide.md) doplňuje povinné podklady PRD §17.1.
Tabulka níže je historický dílčí index, nikoli aktuální akceptační výsledek.

Nejnovější oprava `c486275` má [cílené zdrojové kontroly](../evals/r5-ui-preparation-offline-kit-2026-12-30.md),
ale nemá dokončený nový package. Poslední produkt `333853ce…` má
[celý UI průchod 1/1](../evals/r5-low-memory-return-2026-12-30.md) a
[nativní návraty 10/10 i distribuci](../evals/r5-return-repeat-installer-2026-12-30.md).
Nativní test není nová celá fake série. Příčina historického odmítnutí
`PriceCard.tsx` není prokázaná. R4/R5 nejsou přijaté; další instalačka až na konci.
Níže uvedené starší výroky „nový make neproběhl“ platí k okamžiku daného záznamu.

## Historický dílčí index

Aktualizace 30. prosince: [současná běžná série](../evals/r5-current-ten-failed-2026-12-30.md)
selhala **9/10** na čtvrtém návratu (`PriceCard.tsx`, skutečný konflikt).
Nový make neproběhl; opakovatelnost aktuálního produktu zůstává otevřená.
Historické 10/10 níže se na tento produkt nepřenáší.

Stav 29. prosince 2026. **R4/R5 nejsou přijaté.** Společná finalizační větev.
Tabulka níže eviduje starší produkt `35c79ed3…`. Jde o dílčí index demonstračních kritérií,
nikoli úplné přijetí všech povinných AC nebo bezpečnosti R4.

Novější zdroj `c9b92bf` má [cílenou opravu a vlastní balíček/důkazy](../evals/r5-project-inspection-2026-12-29.md).
Package `f00015fb…` a jediný běžný fake 1/1 prošly; související testy 19/19.
Níže uvedené 10/10, HTTP 503, galerie a distribuce zůstávají důkazy starého
produktu `35c79ed3…`. Nová oprava nemá automaticky jejich pokrytí.

| Kritérium PRD v1.1 | Doložený rozsah | Otevřený důkaz |
| --- | --- | --- |
| AC-O1-01 | Přebalený kandidát, shoda distribuovaných EXE/ASAR [4/4](../evals/r5-repack-desktop-2026-12-29.md). | Spuštěná instalace a časované otevření do 2 min na čistém podporovaném účtu Windows 11. Reinstalace OS není nutná. |
| AC-O1-02 | [Fake kartička](../evals/r5-fake-ten-2026-12-29.md) skutečně čte, mění, spouští dvě kontroly a vrací změny. [Vizuální průchod](../evals/r5-visual-2026-12-29.md) přidává snímky. | Nový timeout fronty workspace v prvním vizuálním pokusu není vyřešený. |
| AC-O1-03 | Datovaná běžná série [10/10](../evals/r5-fake-ten-2026-12-29.md), bez ručního resetu mezi pokusy. | Pozdější neúspěch zůstává samostatný otevřený stabilizační nález; 10/10 není záruka bezchybnosti. |
| AC-O1-04 | Historický live výsledek R2 není nová série schválené kartičky. | Aktuální live protokol pěti pokusů, alespoň 4/5, pravdivé chybové stavy; konkrétní rozpočet a souhlas před spuštěním. |
| AC-O1-12 | Shodné zadání fake kartičky, [řízený HTTP 503 → Demo 1/1](../evals/r5-api-outage-2026-12-29.md), sedm lokálních snímků. | Spárovat každý skutečný live krok se zálohou po ověření live scénáře; krátké video živého běhu chybí. |
| AC-O1-15 | Sedm skutečných snímků 1280 × 720, bez vodorovného přetečení celé stránky. | Projektor a osobní checklist. Uvnitř diffu je vodorovný posun, dlouhý JSON testů se obtížně čte. Snímky nejsou přijetí čitelnosti. |
| AC-O1-25 | Datované rozhodnutí [0007](../decisions/0007-r2-provider-selection.md). | Aktuální měření celého úkolu: tool cally, oprava po chybě, latence, cena. Žádné nové head-to-head srovnání se netvrdí. |

## Závislosti a hranice důkazů

- [Přebalení a desktopové pokrytí](../evals/r5-repack-desktop-2026-12-29.md):
  37 úspěšných případů / 11 souborů z více reportů, ne jeden zelený gate.
  Instalační EXE nebyl spuštěn. Starší plná regrese 1063/0/4 má jiný zdrojový
  hash `28bf2d49…`; nepřenáší se na celý současný produkt.
- [Vizuální pokusy V1/V2](../evals/r5-visual-2026-12-29.md): V1 FAILED na
  `R3_WORKSPACE_QUEUE_TIMEOUT`, V2 PASS. Příčina čekání fronty není ověřená
  ani opravená. Před deklarací stabilní verze je nutná cílená diagnostika.
- Bezpečnostní varianta A a další R4 blokace zůstávají otevřené.
  [Oddělené předání R4](next-session-handoff.md) a
  [prompt pro další session](r4-new-session-prompt.md).
- [Postup prezentace](o1-rehearsal-runbook.md) je připravený; tři časované
  zkoušky autora na zařízení/projektoru, video, osobní přijetí a čistý účet
  se zatím neprovedly. Žádné nové placené modelové požadavky.
