# R5: cenová kartička, příprava v1

Autor zvolil příběh 26. 12. 2026. `initial/` je počáteční renderovatelný projekt bez slevy. `baseline-sha256.json` zmrazuje přesné UTF-8 obsahy. `scenario.json` obsahuje zadání, odpověď a povolené cesty. `reference/` obsahuje vzorové náhrady pouze čtyř povolených souborů; není součástí počátečního projektu ani důkazem práce modelu. `oracle/` je nezávislá akceptační kontrola mimo dosah editace agenta.

Offline příprava: `node scripts/verify-r5-demo-fixture.mjs`. Používá výhradně instalované závislosti pracovního stromu, vlastní kopii pod `.r3-artifacts/r5-demo-preparation-*`, bez instalací, sítě či symbolických odkazů. Nejde o samostatné čisté Windows `npm ci`; vlastní lockfile zatím není vytvořen. Root manifest a lockfile se nemění. Pro ruční náhled z vlastní pracovní kopie počátečního projektu: `npm run dev`, poté adresa vypsaná Vite; neotvírat službu mimo localhost.

Ověřovač zkontroluje otisky, build/test/typy počátku, aplikuje vzorové náhrady, build/test/typy a externí oracle, přesný seznam změn, pak obnoví pouze čtyři soubory a ověří otisky a zachování ručně přidaného souboru. Tento návrat provádí skript, nikoli nástroj Codrynu. Smazání celé vlastní dočasné kopie je pouze úklid experimentu. Skutečný návrat agentní sady, oprávnění, chatová otázka, TS nástroj, stejné live/fake průchody i důkaz výpadku zůstávají PENDING.
