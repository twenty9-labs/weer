import { texts } from './language'

export const siteTexts = texts({
  settings: { nl: 'Voorkeuren', en: 'Preferences' },
  theme: { nl: 'Licht of donker', en: 'Light or dark' },
  light: { nl: 'Licht', en: 'Light' },
  dark: { nl: 'Donker', en: 'Dark' },
  device: { nl: 'Als apparaat', en: 'As device' },
  name: { nl: 'Buien', en: 'Showers' },
  sources: {
    nl: 'Regen van het KNMI, plaatsen van PDOK, kaart van het CBS en het Kadaster (CC BY 4.0).',
    en: 'Rain from the KNMI, places from PDOK, map from CBS and Kadaster (CC BY 4.0).',
  },
})

export const placeTexts = texts({
  search: { nl: 'Plaats, postcode of adres', en: 'Town, postcode or address' },
  nothing: { nl: 'Niets gevonden', en: 'Nothing found' },
  failed: { nl: 'Zoeken lukt nu niet', en: 'Searching does not work now' },
  typeMore: { nl: 'Typ een plaats', en: 'Type a place' },
  here: { nl: 'Mijn locatie', en: 'My location' },
  useHere: { nl: 'Gebruik mijn locatie', en: 'Use my location' },
  hereFailed: {
    nl: 'Je locatie is niet te bepalen.',
    en: 'Your location cannot be determined.',
  },
})

export const rainTexts = texts({
  choose: { nl: 'Kies een plaats', en: 'Choose a place' },
  chooseText: {
    nl: 'Dan zie je hoe laat het daar gaat regenen.',
    en: 'Then you see when it will rain there.',
  },
  dry: { nl: 'Het blijft droog', en: 'It stays dry' },
  dryText: {
    nl: (until: string) => `Zeker tot ${until} valt er geen regen.`,
    en: (until: string) => `No rain is expected until ${until}.`,
  },
  starts: {
    nl: (m: number) => `Regen over ${m} ${m === 1 ? 'minuut' : 'minuten'}`,
    en: (m: number) => `Rain in ${m} ${m === 1 ? 'minute' : 'minutes'}`,
  },
  stops: {
    nl: (m: number) => `Droog over ${m} ${m === 1 ? 'minuut' : 'minuten'}`,
    en: (m: number) => `Dry in ${m} ${m === 1 ? 'minute' : 'minutes'}`,
  },
  stays: { nl: 'Het blijft regenen', en: 'It keeps raining' },
  light: { nl: 'Lichte regen', en: 'Light rain' },
  moderate: { nl: 'Matige regen', en: 'Moderate rain' },
  heavy: { nl: 'Regen, soms zwaar,', en: 'Rain, at times heavy,' },
  from: {
    nl: (what: string, from: string) => `${what} vanaf ${from}.`,
    en: (what: string, from: string) => `${what} from ${from}.`,
  },
  until: {
    nl: (what: string, until: string) => `${what} tot ${until}.`,
    en: (what: string, until: string) => `${what} until ${until}.`,
  },
  untilAgain: {
    nl: (what: string, until: string, again: string) =>
      `${what} tot ${until}, en weer vanaf ${again}.`,
    en: (what: string, until: string, again: string) =>
      `${what} until ${until}, and again from ${again}.`,
  },
  outside: { nl: 'Buiten de kaart', en: 'Outside the map' },
  outsideText: {
    nl: 'De voorspelling is er alleen voor Nederland.',
    en: 'The forecast only covers the Netherlands.',
  },
  failed: { nl: 'Geen voorspelling', en: 'No forecast' },
  failedText: {
    nl: 'De gegevens van het KNMI zijn er nu niet. We proberen het elke minuut opnieuw.',
    en: 'The data of the KNMI is not available now. We try again every minute.',
  },
  outdated: {
    nl: (made: string) =>
      `Er komt nu niets nieuws binnen. Dit is de voorspelling van ${made}.`,
    en: (made: string) =>
      `Nothing new is coming in now. This is the forecast of ${made}.`,
  },
  now: { nl: 'Nu', en: 'Now' },
  time: { nl: 'Tijd', en: 'Time' },
  perHour: {
    nl: (mm: string) => `${mm} mm per uur`,
    en: (mm: string) => `${mm} mm per hour`,
  },
  none: { nl: 'Droog', en: 'Dry' },
  play: { nl: 'Afspelen', en: 'Play' },
  pause: { nl: 'Pauze', en: 'Pause' },
  map: { nl: 'Kaart met de regen', en: 'Map of the rain' },
  little: { nl: 'Licht', en: 'Light' },
  much: { nl: 'Zwaar', en: 'Heavy' },
  middle: { nl: 'Matig', en: 'Moderate' },
})

export const dryTexts = texts({
  ask: { nl: 'Meld me als het droog is', en: 'Tell me when it is dry' },
  whenItRains: {
    nl: 'Regent het, dan kun je hier een melding vragen voor als het droog is.',
    en: 'When it rains, you can ask here for a notice when it is dry.',
  },
  comes: {
    nl: 'Je krijgt een melding als het droog is.',
    en: 'You get a notice when it is dry.',
  },
  comesFor: {
    nl: (name: string) => `Je krijgt een melding als het droog is in ${name}.`,
    en: (name: string) => `You get a notice when it is dry in ${name}.`,
  },
  stop: { nl: 'Melding uitzetten', en: 'Turn off notice' },
  stopTest: { nl: 'Testmelding uitzetten', en: 'Turn off test notice' },
  install: {
    nl: 'Zet de app eerst op je beginscherm: tik in Safari op Deel en dan op Zet op beginscherm. Open hem daar, en probeer het opnieuw.',
    en: 'First put the app on your home screen: in Safari tap Share, then Add to Home Screen. Open it there, and try again.',
  },
  denied: {
    nl: 'Meldingen staan uit voor deze app. Je zet ze aan bij de instellingen van je telefoon of browser.',
    en: 'Notifications are off for this app. You can turn them on in the settings of your phone or browser.',
  },
  brave: {
    nl: 'Brave houdt meldingen tegen. Zet bij Instellingen > Privacy en beveiliging aan dat Brave de Google-diensten voor pushberichten gebruikt, start Brave opnieuw en probeer het nog eens.',
    en: 'Brave blocks notifications. In Settings > Privacy and security turn on the use of Google services for push messaging, restart Brave and try again.',
  },
  failed: {
    nl: 'Dat lukt nu niet. Probeer het straks nog eens.',
    en: 'That does not work now. Try again in a moment.',
  },
  refused: {
    nl: 'Je browser kan nu geen meldingen ontvangen. Kijk of meldingen aanstaan bij de instellingen van je browser, en probeer het opnieuw.',
    en: 'Your browser cannot receive notifications now. Check that they are on in the settings of your browser, and try again.',
  },
  notDelivered: {
    nl: (status: number) =>
      status
        ? `De melding is niet bezorgd: de meldingsdienst van je browser weigerde hem (code ${status}). Vraag een nieuwe aan.`
        : 'De melding is misschien niet bezorgd: de meldingsdienst van je browser gaf geen antwoord. Vraag een nieuwe aan.',
    en: (status: number) =>
      status
        ? `The notice was not delivered: the push service of your browser refused it (code ${status}). Ask for a new one.`
        : 'The notice may not be delivered: the push service of your browser gave no answer. Ask for a new one.',
  },
  test: { nl: 'Stuur een testmelding', en: 'Send a test notice' },
  testComes: {
    nl: 'Sluit de app en wacht een minuut. Dan komt er één melding.',
    en: 'Close the app and wait a minute. Then you get one notice.',
  },
  testSent: {
    nl: 'De testmelding is verstuurd.',
    en: 'The test notice was sent.',
  },
  testHelp: {
    nl: 'Komt er niets? Sta op Android achtergrondactiviteit toe voor je browser, zoals Brave, en zet het batterijgebruik op onbeperkt: Instellingen > Apps > je browser > Batterij.',
    en: 'Nothing arrives? On Android allow background activity for your browser, such as Brave, and set its battery usage to unrestricted: Settings > Apps > your browser > Battery.',
  },
})
