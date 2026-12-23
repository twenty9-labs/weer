# Buien

Laat zien of het de komende twee uur gaat regenen op een plek in Nederland, met een kaart. Zonder reclame, cookies of trackers. Je kunt hem als app installeren op je telefoon.

_A rain forecast for the Netherlands without ads or trackers. The app is in Dutch and English._

## Hoe het werkt

Een kleine Cloudflare Worker haalt elke vijf minuten één bestand voor heel Nederland op bij het KNMI, en alleen als er iemand kijkt. De browser leest dat bestand zelf uit en tekent de kaart. Daardoor past alles in het gratis abonnement van Cloudflare, en gaat de gekozen plek niet naar de server. Alleen zoekwoorden gaan via de Worker naar PDOK, dat niet ziet van wie ze zijn.

**Een melding als het droog is.** Regent het, dan kun je één melding vragen voor als het droog is. Alleen dan bewaart de Worker iets van je: de vierkante kilometer, de naam van de plek en het adres voor de melding. Dat gaat weg zodra de melding verstuurd is, als je hem uitzet, of na 12 uur. Lukt het versturen niet, dan bewaart de Worker nog hooguit 12 uur de foutcode, zonder plek of adres, zodat de app het kan zeggen. De Worker kijkt niet elke vijf minuten, maar slaapt tot het moment dat de voorspelling geeft: ongeveer vier keer kijken bij een uur regen, en nooit als niemand wacht. De melding is versleuteld en gaat via de dienst van je browser (Apple, Google, Mozilla of Microsoft).

**Een testmelding.** Bij de voorkeuren kun je proberen of meldingen aankomen, ook als de app dicht is. Na een minuut komt er één, langs dezelfde weg. De Worker bewaart daarvoor alleen de taal en het adres voor de melding, en vergeet die zodra hij het geprobeerd heeft. Het antwoord van de dienst blijft hooguit 12 uur staan. Komt er niets aan op Android, sta dan achtergrondactiviteit toe voor je browser en zet het batterijgebruik op onbeperkt.

Ongeveer 2 verzoeken per 5 minuten, hoeveel mensen er ook kijken: ruim onder de 1000 per uur die een sleutel van het KNMI mag doen. Lukt het niet, dan wacht de Worker steeds langer en blijft de vorige voorspelling staan. Is die ouder dan 20 minuten, dan zegt de pagina dat.

| Map          | Wat                                                   |
| ------------ | ----------------------------------------------------- |
| `src/app`    | de pagina, met React                                  |
| `src/worker` | de Worker: de voorspelling en het zoeken van plaatsen |
| `src/shared` | het KNMI-bestand lezen, de projectie en de kleuren    |

## Zelf draaien

1. Vraag een gratis sleutel aan voor de [Open Data API van het KNMI](https://developer.dataplatform.knmi.nl/open-data-api).
2. `cp .env.example .env`, en zet de sleutel daarin. Git slaat `.env` over.
3. `npm ci --ignore-scripts`
4. `npm run dev`

`npm run check` doet alle controles en `npm run fix` herstelt de opmaak.

## Online zetten

Verander eerst het adres bij `routes` in `wrangler.jsonc` in dat van jezelf. Koppel daarna de repo in het dashboard van Cloudflare onder _Workers & Pages_ (de Cloudflare-app op GitHub moet toegang hebben tot de repo), met `weer` als naam en `npm run build` als build command. Zet de sleutel bij de Worker onder _Settings > Variables and Secrets_ als `KNMI_KEY`, met type _Secret_. Een gewone variabele (_Text_) verdwijnt bij de volgende push. Vanaf dan zet elke push naar `main` de nieuwe versie online.

## Gegevens en licentie

De code heeft de [MIT-licentie](LICENSE). De gegevens hebben hun eigen voorwaarden:

| Wat                                 | Bron                                                                                  | Voorwaarden            |
| ----------------------------------- | ------------------------------------------------------------------------------------- | ---------------------- |
| Regen, en het bestand in `testdata` | [KNMI, `radar_forecast` 2.0](https://dataplatform.knmi.nl/dataset/radar-forecast-2-0) | CC BY 4.0              |
| Plaatsen                            | [PDOK Locatieserver](https://api.pdok.nl/bzk/locatieserver/search/v3_1/ui/)           | gratis, zonder sleutel |
| Provincies in `outline.ts`          | CBS en Kadaster, omgezet naar het raster van het KNMI                                 | CC BY 4.0              |
| Buurlanden in `outline.ts`          | Natural Earth                                                                         | publiek domein         |

De onderdelen in `src/app/components/ui` komen van [shadcn/ui](https://ui.shadcn.com) (MIT).
