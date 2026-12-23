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
  language: z.enum(['nl', 'en']),
  name: short(100), // empty for where the device is
  x: cell(MAP.width), // which cell of the map: a square kilometre is all that we need
  y: cell(MAP.height),
  look: z.number(), // when, as the page worked out with lookForDry
})
type Ask = z.infer<typeof askSchema>

export type Waiter = Ask & {
  id: string
  asked: number // times are in seconds
  look: number
  sending?: true
}

// What the push service answered, for the page to tell. Without the address or the place.
export type Result = { id: string; status: number; at: number }

export type Notice = { title: string; body: string }
export type Shelf<T> = {
  all: () => T[]
  get: (id: string) => T | undefined
  put: (one: T) => void
  remove: (id: string) => void
}
export type Store = { waiters: Shelf<Waiter>; results: Shelf<Result> }
type Sources = {
  latest: () => Promise<Kept | undefined>
  send: (to: Ask['subscription'], notice: Notice) => Promise<number> // the status
}

const MINUTE = 60
const RETRY = 5 * MINUTE
const OLD = 20 * MINUTE // a forecast that says nothing about now
const GIVE_UP = 12 * 60 * MINUTE
const KEEP_RESULT = 12 * 60 * MINUTE
const NO_ANSWER = 0 // instead of a status
const NOT_NOW = [429, 503] // surely not delivered, so trying again cannot give a second notice
const MOST = 200 // people who wait, and results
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
    const { waiters } = this.store
    const all = waiters.all()
    const same = all.filter(
      (one) => one.subscription.endpoint === ask.subscription.endpoint,
    )
    for (const { id } of same) waiters.remove(id)
    if (all.length - same.length >= MOST) return null
    const now = this.now()
    const look = Math.min(Math.max(ask.look, now + MINUTE), now + 60 * MINUTE)
    const id = crypto.randomUUID()
    waiters.put({ ...ask, look, id, asked: now })
    return id
  }

  // A status is only there for a notice that was not delivered.
  stateOf(id: string) {
    const { waiters, results } = this.store
    return {
      waiting: waiters.get(id) !== undefined,
      status: results.get(id)?.status,
    }
  }

  stop(id: string) {
    this.store.waiters.remove(id)
    this.store.results.remove(id)
  }

  // When there is something to do, or undefined when there is nothing left.
  next() {
    const { waiters, results } = this.store
    const moments = [
      ...waiters.all().map(({ look }) => look),
      ...results.all().map(({ at }) => at + KEEP_RESULT),
    ]
    return moments.length ? Math.min(...moments) : undefined
  }

  // Reads the forecast once for everybody whose turn it is, also for who is next within a minute.
  async check() {
    const now = this.now()
    const { waiters } = this.store
    this.forget(now)
    const due = waiters
      .all()
      .filter(({ look }) => look <= now + MINUTE)
      .slice(0, AT_ONCE)
    const waiting: Waiter[] = []
    for (const one of due) {
      // The Worker stopped while it was sending, so the notice may have arrived.
      if (one.sending) this.finish(one, NO_ANSWER)
      else if (now - one.asked < GIVE_UP) waiting.push(one)
      else waiters.remove(one.id)
    }
    if (!waiting.length) return
    const forecast = await this.forecast().catch((error) => {
      console.warn(String(error))
    })
    for (const one of waiting) {
      if (!waiters.get(one.id)) continue // stopped in the meantime
      if (!forecast) {
        waiters.put({ ...one, look: now + RETRY })
        continue
      }
      const rain = rainAt(forecast, one)
      const steps = forecast.steps.map(({ at }, i) => ({ at, rain: rain[i] }))
      const found = lookForDry(upcoming(steps, now), now)
      if (found.dry) await this.deliver(one, noticeOf(one, found, now))
      else waiters.put({ ...one, look: found.look })
    }
  }

  // Old results, and what an earlier version kept: waiters without a place, who can never get a
  // notice.
  private forget(now: number) {
    const { waiters, results } = this.store
    for (const { id, at } of results.all())
      if (now - at >= KEEP_RESULT) results.remove(id)
    for (const one of waiters.all())
      if (!('x' in one)) waiters.remove((one as { id: string }).id)
  }

  // Never more than one notice: without a clear answer it may have arrived, so that is the end too.
  private async deliver(one: Waiter, notice: Notice) {
    const { waiters } = this.store
    if (!waiters.get(one.id)) return
    waiters.put({ ...one, sending: true })
    const status = await this.send(one, notice)
    if (!waiters.get(one.id)) return // stopped in the meantime
    if (NOT_NOW.includes(status))
      waiters.put({ ...one, look: this.now() + RETRY })
    else this.finish(one, status)
  }

  private finish(one: Waiter, status: number) {
    const { waiters, results } = this.store
    waiters.remove(one.id)
    const arrived = status >= 200 && status < 300
    if (arrived) return
    const old = results.all().sort((a, b) => b.at - a.at)
    for (const { id } of old.slice(MOST - 1)) results.remove(id)
    results.put({ id: one.id, status, at: this.now() })
  }

  private async forecast() {
    const kept = await this.sources.latest()
    if (!kept) return
    const made = madeAt(kept.name)
    if (this.now() - made > OLD) return
    return readForecast(kept.bytes, made)
  }

  private async send(to: Waiter, notice: Notice) {
    try {
      const status = await this.sources.send(to.subscription, notice)
      if (status >= 300) console.warn(`the push service answers ${status}`)
      return status
    } catch (error) {
      console.warn(String(error))
      return NO_ANSWER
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
