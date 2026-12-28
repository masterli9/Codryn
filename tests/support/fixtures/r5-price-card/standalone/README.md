# Samostatné závislosti cenové kartičky

Tento lockfile patří k nezměněnému `../initial/package.json`. Obsahuje přesné
verze z původního manifestu a integritu stažených balíčků. Vznikl z místního
kořenového lockfile odstraněním pracovních balíčků a odkazů a následným
ořezáním pomocí npm v režimu offline. Nepoužívá odkazy na závislosti Codrynu.
Otisky a verze nástrojů jsou v `metadata.json`.

Pro přípravu ukázky zkopírujte obsah `../initial/` do nové samostatné složky
mimo pracovní strom a přidejte do ní tento `package-lock.json`. S Node 24.19.0
spusťte `npm ci --offline --ignore-scripts --no-audit --no-fund --workspaces=false`.
Offline instalace vyžaduje předem naplněnou místní npm cache. Při chybějícím
balíčku instalaci zastavte. Během ukázky se závislosti neinstalují.

Typy, testy a sestavení ověří místní příkazy `npm run typecheck`,
`npm run test` a `npm run build`. Vzorové změny v `../reference/` slouží pouze
k přípravné kontrole a nesmějí být součástí výchozího projektu pro agenta.
Tento postup sám neověřuje běh ani návrat změn v Codrynu.
