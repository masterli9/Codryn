# Simulovaný výpadek API a přechod na Demo — 29. prosince 2026

**PASS 1/1**, 101,1 s vlastní scénář / 124,04 s celá invokace.
Použit hotový balíček `08c1a82`, produktový SHA-256
`35c79ed39e7ff2da9828b3f0b2900de33a32745a932bd8e9f895ee1f124df22f`.
[Strojový záznam](r5-api-outage-2026-12-29.json).

V samostatném profilu se před nastavením provideru nahradil globální
`fetch` v hlavním procesu Electronu. Náhrada vždy vrací místní HTTP 503
a nikdy nepředává volání původní funkci, bez ohledu na URL. Použil se jen
syntetický neplatný klíč, nikoli skutečný účet; test připojení se nespouštěl.
Skutečný `OpenAIResponsesAdapter` a `FetchProviderTransport` zůstaly zapojené.

Ověřený uživatelský postup:

1. Přes nastavení uložit syntetický klíč, potvrdit přenos, zvolit OpenAI API
   a odeslat přesně schválené zadání cenové kartičky.
2. Skutečný adaptér dostane místní 503. UI zobrazí selhání a kategorii
   poskytovatele v detailu. DB potvrdí failed výsledek; nevzniknou žádná
   volání nástrojů, zápisy ani ověřovací záznamy. Všechny původní otisky,
   Git index, HEAD a status zůstanou shodné.
3. Přes nastavení zvolit Demo a odstranit syntetický klíč. Přes „Nový pokus“
   odeslat stejné zadání ve stejném chatu a projektu. DB ověří vazbu nového
   pokusu na původní požadavek; původní selhání se nezmění na úspěch.
4. Fake scénář položí otázku, po dvou oprávněních provede typy a testy,
   zobrazí čtyři změny a vrátí je přes Codryn. Test ověří původní bajty,
   Git index, HEAD, status, ruční poznámku i všechny návraty v DB.

Pojistka zachytila **1 API pokus, 0 předaných síťových požadavků**. Po celou
fake část zůstala aktivní; další API pokus nevznikl. Žádné placené požadavky.
Jde o výslovné ruční přepnutí v nastavení, nikoli automatický fallback.

První pokus byl přerušen kvůli čekání testu na hlášku ve skryté záložce
Kontext. Nemá závěrečný report a není započítán jako úspěch. Proces se
ukončil a vlastní TEMP byl ověřeně uklizen. Opravený V2 otevře detail
a příslušnou záložku; úspěšný výsledek má samostatný report.

Cílené typy desktopového testu, lint a hranice závislostí prošly
(451 modulů / 1670 vazeb). Produkce se neměnila; identita balíčku je před
i po testu stejná. Build, úplná regrese, fake série 10/10 ani síťový audit
se neopakovaly. Instalační EXE se nevytvářel ani nespouštěl.

Výsledek uzavírá řízenou simulaci HTTP 503 a ruční přechod na stejný fake.
Netestuje aktuální dostupnost služby, timeout, poškozený stream, restart
během výpadku ani živý model. Předchozí [fake 10/10](r5-fake-ten-2026-12-29.md)
na shodném produktu zůstává platný. R4/R5 nejsou přijaté: bezpečnost A,
celá desktopová brána, živá série, čistý testovací účet a obhajobové důkazy
zůstávají otevřené.
