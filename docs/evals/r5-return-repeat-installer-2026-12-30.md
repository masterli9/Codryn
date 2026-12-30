# R5 — opakované návraty a nová distribuce

30. prosince 2026. **Cílené nativní návraty 10/10 PASS; make PASS; obsah archivů 4/4 PASS.**
Distribuční commit `d1a49e4`, společná větev `codex/first-defense-finalization`.
Produkt `333853ce8e051d861c1fd89e70d82b5eea4745fd92235c906908a76aec187f9e`
obsahuje aktuální UI a diagnostickou opravu `c579afe`.

## Přesný rozsah zkoušky

Nový opt-in test `backend/infrastructure/test/r5-return-repeat.test.ts`
se spouští s `CODRYN_R5_RETURN_REPEAT=1`. Před každým případem připravuje
čtyři změněné soubory z referenční PriceCard fixture a odpovídající SQLite
žurnál přes produkční úložiště. To je **explicitní příprava testu**, nikoli
agentní editace nebo ručně obnovená úspěšnost celé fake ukázky.

Každý skutečný návrat volá `createR2Infrastructure().changes.revert.execute`
s 10s signálem a používá nemockovaný Windows guard, souborové blob úložiště,
žurnál a nový audit. Ověřuje čtyři úspěšné auditní záznamy bez `error_code`,
čtyři vrácená ID, původní bajty všech souborů, Git index, HEAD, status
a nedotčenou uživatelskou poznámku. Bez modelových požadavků, UI nebo
opakování typových/testovacích příkazů demonstrační aplikace.

Výsledek: **10 passed / 0 failed / 0 skipped**, čtyřicet skutečných návratů,
celý proces 45,62 s. Jednotlivé případy přibližně 3,2–4,4 s včetně přípravy.
Typy a lint byly spuštěné pouze pro nový testovací soubor. Produktový kód
se neměnil, ostatní hotové kontroly se neopakovaly. Identita balíčku před/po
souhlasí. [JSON s auditem, otisky a distribučními identitami](r5-return-repeat-installer-2026-12-30.json).

Zkouška běží proti backendovým zdrojům shodného produktového hashe; není to
deset průchodů zabaleným UI ani celý fake příběh. Její 10s rozpočet zahrnuje
samotný návrat, **nezahrnuje R3 diff/refresh/přípravu ani IPC**. Proto
neprokazuje příčinu historického selhání posledního návratu v celé sérii.
[Historických 9/10](r5-current-ten-failed-2026-12-30.md) zůstává FAILED.
Předchozí nový [packaged průchod 1/1](r5-low-memory-return-2026-12-30.md)
je samostatný důkaz celého UI toku stejného produktu.

## Nová instalačka

Po úspěšné cílené zkoušce vznikly přes `npm run make` z existujícího balíčku:

- `apps/desktop/out/make/squirrel.windows/x64/Codryn-0.0.0 Setup.exe`,
  SHA-256 `e4066512aba2cc8cd4f8b234395faa734eb65dcf5b5fdd8820acf026eee2e732`;
- `apps/desktop/out/make/zip/win32/x64/Codryn-win32-x64-0.0.0.zip`,
  SHA-256 `def40b43134b767cd26d69ed4710b45decbd014401798d0fa73c8fa6b5d9eaa1`.

Guard ověřil čistou společnou větev, předky UI/R5, aktuální source/package
a neměnnost identity. EXE/ASAR v ZIPu a NUPKG odpovídají package: **4/4**.
Žádný další package, celá regrese nebo plná fake série se nespouštěly.
Instalační EXE se **nespouštěl**. Lokální provenance a VERIFICATION-STATUS
uvádějí kandidáta s přiznanými omezeními.

Posun: samotný nativní návrat má krátký opakovatelný test s auditem a nová
distribuce již obsahuje diagnostickou opravu. R4/R5 nejsou přijaté: celá
opakovatelná UI ukázka, bezpečnost R4, aktuální live série, čistý testovací
účet Windows 11 a obhajobové zkoušky zůstávají otevřené. Žádné placené
požadavky ani zásah do R4 worktree nebo uživatelských souborů.
