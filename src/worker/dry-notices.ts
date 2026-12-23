import * as z from 'zod/mini'
import { lookForDry } from '../shared/dry'
import { madeAt, rainAt, readForecast } from '../shared/forecast'
import { MAP } from '../shared/projection'
import { upcoming } from '../shared/rain'
import type { Kept } from './latest'

// Who wants to know when it is dry. Everybody gets one notice, and is then forgotten.

// Only the services of the browsers, or anybody could let us send requests to any address.
const SERVICES =
  /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.(push\.apple\.com|notify\.windows\.com))$/
const isService = (endpoint: string) => {
  const url = URL.parse(endpoint)
  return url?.protocol === 'https:' && !url.port && SERVICES.test(url.hostname)
}

const short = (most: number) => z.string().check(z.maxLength(most))
const cell = (size: number) => z.int().check(z.gte(0), z.lt(size))
export const askSchema = z.object({
  subscription: z.object({
    endpoint: short(1000).check(z.refine(isService)),
    keys: z.object({ p256dh: short(100), auth: short(50) }),
  }),
  name: short(100), // empty for where the device is
  x: cell(MAP.width), // which cell of the map: a square kilometre is all that we need
  y: cell(MAP.height),
  language: z.enum(['nl', 'en']),
  look: z.number(), // when, as the page worked out with lookForDry
})
type Ask = z.infer<typeof askSchema>
export type Waiter = Ask & { id: string; asked: number } // times are in seconds

export type Notice = { title: string; body: string }
export type Store = {
  all: () => Waiter[]
  put: (waiter: Waiter) => void
  remove: (id: string) => void
}
type Sources = {
  latest: () => Promise<Kept | undefined>
  send: (to: Ask['subscription'], notice: Notice) => Promise<number> // the status
}

const MINUTE = 60
const RETRY = 5 * MINUTE
const OLD = 20 * MINUTE // a forecast that says nothing about now
const GIVE_UP = 12 * 60 * MINUTE
const MOST = 200 // people who wait
const AT_ONCE = 40 // a Worker may do 50 requests at a time

export class DryNotices {
  private readonly store: Store
  private readonly sources: Sources
  private readonly now: () => number

  constructor(
    store: Store,
    sources: Sources,
    now = () => Math.floor(Date.now() / 1000),
  ) {
    this.store = store
    this.sources = sources
    this.now = now
  }

  // The id is the only way to ask about it or to stop it. A device waits for one place at a time.
  ask(ask: Ask) {
    const all = this.store.all()
    const { endpoint } = ask.subscription
    const same = all.filter((one) => one.subscription.endpoint === endpoint)
    for (const { id } of same) this.store.remove(id)
    if (all.length - same.length >= MOST) return null
    const now = this.now()
    const look = Math.min(Math.max(ask.look, now + MINUTE), now + 60 * MINUTE)
    const id = crypto.randomUUID()
    this.store.put({ ...ask, look, id, asked: now })
    return id
  }

  // When there is something to do, or undefined when nobody waits.
  next() {
    const looks = this.store.all().map(({ look }) => look)
    return looks.length ? Math.min(...looks) : undefined
  }

  // Reads the forecast once for everybody whose turn it is, also for who is next within a minute.
  async check() {
    const now = this.now()
    const due = this.store
      .all()
      .filter(({ look }) => look <= now + MINUTE)
      .slice(0, AT_ONCE)
    const waiting = due.filter(({ asked }) => now - asked < GIVE_UP)
    for (const one of due) if (!waiting.includes(one)) this.store.remove(one.id)
    if (!waiting.length) return
    const forecast = await this.forecast().catch((error) => {
      console.warn(String(error))
    })
    for (const one of waiting) {
      if (!forecast) {
        this.store.put({ ...one, look: now + RETRY })
        continue
      }
      const rain = rainAt(forecast, one)
      const steps = forecast.steps.map(({ at }, i) => ({ at, rain: rain[i] }))
      const found = lookForDry(upcoming(steps, now), now)
      if (!found.dry) this.store.put({ ...one, look: found.look })
      else if (await this.sent(one, noticeOf(one, found, now)))
        this.store.remove(one.id)
      else this.store.put({ ...one, look: now + RETRY })
    }
  }

  private async forecast() {
    const kept = await this.sources.latest()
    if (!kept) return
    const made = madeAt(kept.name)
    if (this.now() - made > OLD) return
    return readForecast(kept.bytes, made)
  }

  // Also done when the service refuses it for good, as when the app was removed from the phone.
  private async sent(to: Waiter, notice: Notice) {
    try {
      const status = await this.sources.send(to.subscription, notice)
      if (status >= 300) console.warn(`the push service answers ${status}`)
      return status < 500 && status !== 429
    } catch (error) {
      console.warn(String(error))
      return false
    }
  }
}

const clock = (at: number, language: Waiter['language']) =>
  new Date(at * 1000).toLocaleTimeString(
    language === 'nl' ? 'nl-NL' : 'en-GB',
    {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Amsterdam',
    },
  )

export function noticeOf(
  { name, language }: Pick<Waiter, 'name' | 'language'>,
  { until, again }: { until: number; again?: number },
  now: number,
): Notice {
  const minutes = Math.round(((again ?? until) - now) / MINUTE)
  const at = clock(again ?? until, language)
  if (language === 'nl')
    return {
      title: name ? `Droog in ${name}` : 'Het is droog',
      body: again
        ? `Om ${at} gaat het weer regenen, dus je hebt ${minutes} minuten.`
        : `Het blijft zeker tot ${at} droog.`,
    }
  return {
    title: name ? `Dry in ${name}` : 'It is dry',
    body: again
      ? `It starts raining again at ${at}, so you have ${minutes} minutes.`
      : `It stays dry until at least ${at}.`,
  }
}
