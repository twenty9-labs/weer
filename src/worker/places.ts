import * as z from 'zod/mini'

// The Locatieserver of PDOK: every town, postcode and address in the Netherlands, without a key.
const PDOK = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/suggest'

const answer = z.object({
  response: z.object({
    docs: z.array(
      z.object({ weergavenaam: z.string(), centroide_ll: z.string() }),
    ),
  }),
})

// Goes through this program, so that PDOK does not see who is looking.
export async function findPlaces(words: string) {
  if (words.length < 2 || words.length > 100) return []
  const query = new URLSearchParams({
    q: words,
    rows: '6',
    fl: 'weergavenaam,centroide_ll',
    fq: 'type:(woonplaats OR postcode OR adres)',
  })
  const res = await fetch(`${PDOK}?${query}`, {
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) throw new Error(`PDOK answers ${res.status}`)
  const { response } = z.parse(answer, await res.json())
  return response.docs.map((doc) => {
    const [, lon, lat] = /^POINT\((\S+) (\S+)\)$/.exec(doc.centroide_ll) ?? []
    return { name: shortName(doc.weergavenaam), lat: +lat, lon: +lon }
  })
}

// Makes "Utrecht" of "Utrecht, Utrecht, Utrecht": the town, its municipality and its province.
export const shortName = (name: string) =>
  name
    .split(', ')
    .filter((part, i, parts) => part !== parts[i - 1])
    .join(', ')
