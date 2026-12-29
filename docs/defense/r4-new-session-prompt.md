# Prompt pro samostatnou R4 session

Zkopíruj následující zadání do nové session otevřené v uvedeném worktree.
Jeho stav nejdřív ověř; uvedené commity popisují předání, ne budoucí HEAD.

```text
Pokračuj česky v dokončení bezpečnostních závislostí R4 projektu Codryn.
Pracuj pouze ve worktree:
C:/Users/andre/.codex/worktrees/r4-final-security/Codryn
na větvi codex/r4-final-security. Základ předání je 9f0264d, lokální audit
ac91e5c. Ověř skutečný aktuální stav větve, diff a testy před změnami.

Nejdřív přečti místní AGENTS.md, PROJECT_CONTEXT.md, PRD_v1.1.md,
relevantní roadmapu a akceptaci R4, lokální audit
docs/evals/r4-final-security-current-review-2026-12-29.md a aktuální
docs/defense/next-session-handoff.md ve společné pracovní složce:
C:/Users/andre/Desktop/folders/kodovani/Codryn
Porovnej rozdíly proti codex/first-defense-finalization. Starší handoffy
a výsledky nepovažuj bez ověření za aktuální důkazy.

V hlavní pracovní složce souběžně pokračuje R5. Nezasahuj do ní, jejích
změn, běžících aplikací ani jiných worktree. Jediný distribuční základ je
codex/first-defense-finalization; R4 worktree není zdroj finální instalačky.

Začni úzkým řízeným testem náhrady pomocného Git indexu poté, co kód
zaznamenal jeho fyzickou identitu. Ověř odmítnutí podvrženého souboru,
zachování jeho bajtů a také nepodvržený průchod. Nejdřív reprodukuj
skutečný stav, pak proveď cílenou opravu a odpovídající kontroly.
Při předání tu nebyly instalované závislosti ani ověřené procesní testy;
ověř současný stav a připrav jen potřebné prostředí s timeouty.

Další otevřené závislosti: výměna Git metadat před otevřením Gitem,
ukončení agentních potomků a obnova registrace po pádu, nepřímý Git
ze schváleného shellu. Platí autorova volba A: zachovat plnou záruku
a ověřit izolaci. Nezužuj kontrakt na variantu B. Dílčí AppContainer
sondy nejsou hotová produkční izolace. Novou rizikovou architekturu
nejdřív konkretizuj a prober s autorem.

Pracuj úsporně: cílené testy, typecheck, lint a kontrola hranic závislostí;
neopakuj už hotové velké sady bez nové příčiny. Žádné placené modelové
požadavky. Zachovej hranice vrstev, citlivá data a Dokumentace příklady/.

Commituj smysluplné celky po kontrole přesného stagingu. Nedělej push,
PR, merge ani novou distribuci z této větve. R4 ani R5 neoznačuj za
dokončené bez důkazů. Průběžně stručně sděluj nálezy. Na závěr uveď
commity, skutečné výsledky kontrol, omezení a zbývající bezpečnostní brány
pro pozdější kontrolovanou integraci do společné finalizační větve.
Nezastavuj se u plánu; dokonči smysluplný ověřený celek.
```
