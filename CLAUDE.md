# weer

Een app die laat zien of het de komende twee uur gaat regenen op een plek in Nederland. Hij draait op `weer.twenty9.dev`. Hoe hij werkt, staat in [`README.md`](README.md).

- **Voor wie:** een paar mensen, vooral op hun telefoon, op iPhone en Android, geïnstalleerd als app.
- **Geen reclame, trackers of verzoeken naar anderen.** Dat is de reden dat de app bestaat. De browser praat alleen met onze eigen Worker.
- **Gratis blijven:** de Worker past in het gratis abonnement van Cloudflare. Hij vraagt het KNMI alleen iets als iemand kijkt of op een melding wacht, en leest het bestand zo weinig mogelijk zelf uit.
- **Het antwoord en de grafiek zijn belangrijker dan de kaart.**
- **Rustige pagina's in gewone taal,** zonder uitleg bij wat voor zich spreekt. Alles is er in het Nederlands en het Engels; Nederlands is de standaard.

## Altijd

- **Deze repo is openbaar.** Geen sleutels, geen namen van gebruikers, geen e-mailadressen, en geen adressen of links van een thuisnetwerk. Ook niet in voorbeelden, tests, commits, PR's of schermafbeeldingen.
- **De KNMI-sleutel** staat lokaal in `.env` en online als geheim `KNMI_KEY`. Zet hem nooit in `wrangler.jsonc`, ook niet als het dashboard van Cloudflare dat voorstelt.
- **Mergen is online zetten.** Elke push naar `main` staat binnen een paar minuten live. Werk dus in een branch, maak een PR, en merge pas als `check` slaagt. De controle `Workers Builds` van Cloudflare mislukt nu op elke branch; die telt alleen op `main`. Kijk daarna of de app en `/api/forecast` het nog doen.
- **Gegevens van gebruikers:** de server bewaart alleen iets zolang iemand op een melding wacht. Verandert dat, pas dan ook de README aan.
- Geen vermelding van AI of mede-auteurs in commits en PR's.
- **Merge niet met de knop op GitHub of met `gh pr merge`:** dan komt de profielnaam van de eigenaar in de openbare geschiedenis. Doe het met `git merge --ff-only` op `main` en push dat. GitHub sluit de PR dan zelf.
- Teksten voor de gebruiker en de uitleg zijn in het Nederlands. Code, commentaar, commits en PR's zijn in het Engels.
- Stop alleen programma's die je zelf startte, met het procesnummer dat je bewaarde.

## Werken aan de code

- `npm ci --ignore-scripts` in een nieuwe map, en `npm run dev` om te draaien. Daarvoor is een `.env` met een sleutel nodig.
- `npm run check` doet opmaak, types en tests. `npm run fix` herstelt de opmaak, ook die van markdown.
- `npm run build` moet ook slagen: dat zit in `check`, en Cloudflare doet het na het mergen.
- Wat de Worker en de pagina delen staat in `src/shared`. Regels over regen en tijd horen daar, met een test.
- `src/app/components/ui` zijn kopieën van shadcn. Laat ze zoals ze zijn.
- Verandert `MAP` in `projection.ts`, dan moeten de lijnen in `outline.ts` opnieuw gemaakt worden.
- De sleutels voor meldingen maakt de Worker één keer zelf. Raken die kwijt, dan krijgt niemand die wacht nog een melding.
