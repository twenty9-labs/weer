import { DurableObject } from 'cloudflare:workers'

import {
  askSchema,
  DryNotices,
  type Result,
  type Shelf,
  type Waiter,
} from './dry-notices'
import { type Kept, Latest } from './latest'
import { findPlaces } from './places'
import { type Keys, makeKeys, push } from './push'

const SITE = 'https://weer.twenty9.dev' // for the push services, to know who sends

type Env = { FORECAST: DurableObjectNamespace<Forecast>; KNMI_KEY?: string }

const shelf = <T extends { id: string }>(
  kv: SyncKvStorage,
  prefix: string,
): Shelf<T> => ({
  all: () => [...kv.list<T>({ prefix })].map(([, one]) => one),
  get: (id) => kv.get<T>(prefix + id),
  put: (one) => kv.put(prefix + one.id, one),
  remove: (id) => kv.delete(prefix + id),
})

// There is one of these in the whole world, so the KNMI is asked only once however many people
// look. What it has stays for after a restart.
export class Forecast extends DurableObject<Env> {
  private readonly latest: Latest
  private readonly notices: DryNotices

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    if (!env.KNMI_KEY) console.error('KNMI_KEY is not set, see README.md')
    const { kv } = ctx.storage
    this.latest = new Latest(
      {
        get: () => kv.get<Kept>('latest'),
        put: (kept) => kv.put('latest', kept),
      },
      env.KNMI_KEY ?? '',
    )
    this.notices = new DryNotices(
      {
        waiters: shelf<Waiter>(kv, 'waiter-'),
        results: shelf<Result>(kv, 'result-'),
      },
      {
        latest: () => this.latest.get(),
        send: async (to, notice) => push(to, notice, await this.keys(), SITE),
      },
    )
  }

  private async keys() {
    const { kv } = this.ctx.storage
    const made = kv.get<Keys>('push-keys') ?? (await makeKeys())
    // Somebody else may have been first in the meantime.
    const keys = kv.get<Keys>('push-keys') ?? made
    kv.put('push-keys', keys)
    return keys
  }

  async pushKey() {
    return (await this.keys()).publicKey
  }

  async askNotice(ask: Parameters<DryNotices['ask']>[0]) {
    const id = this.notices.ask(ask)
    await this.setNext()
    return id
  }

  stateOf(id: string) {
    return this.notices.stateOf(id)
  }

  async stopNotice(id: string) {
    this.notices.stop(id)
    await this.setNext()
  }

  // Runs only when somebody waits for a notice, at the moment that the forecast gives, and to forget
  // the result of one.
  async alarm() {
    await this.notices.check()
    await this.setNext()
  }

  private async setNext() {
    const next = this.notices.next()
    if (next === undefined) await this.ctx.storage.deleteAlarm()
    else await this.ctx.storage.setAlarm(next * 1000)
  }

  // Without the bytes when the page already has this file.
  async file(had: string | null) {
    const kept = await this.latest.get()
    if (!kept) return null
    const tag = `"${kept.name}"`
    return { tag, bytes: had?.includes(tag) ? null : kept.bytes }
  }
}

const theOne = (env: Env) =>
  env.FORECAST.getByName('the only one', { locationHint: 'weur' })

async function forecast(request: Request, env: Env) {
  const file = await theOne(env).file(request.headers.get('If-None-Match'))
  if (!file) return new Response('no forecast', { status: 503 })
  // The browser keeps the file, and asks every time whether there is a newer one.
  const headers = {
    ETag: file.tag,
    'Cache-Control': 'private, no-cache',
    'Content-Type': 'application/x-hdf5',
  }
  return file.bytes
    ? new Response(file.bytes, { headers })
    : new Response(null, { status: 304, headers })
}

async function places(url: URL) {
  try {
    const found = await findPlaces(url.searchParams.get('q')?.trim() ?? '')
    return Response.json(found, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return new Response('places unavailable', { status: 502 })
  }
}

// GET /api/dry gives the key to subscribe with, and POST asks for a notice or a test. With
// the id that it gives, GET tells whether it is still to come and DELETE stops it.
async function dry(request: Request, env: Env, id: string) {
  const one = theOne(env)
  const headers = { 'Cache-Control': 'no-store' }
  if (request.method === 'GET' && !id)
    return Response.json({ key: await one.pushKey() }, { headers })
  if (request.method === 'GET')
    return Response.json(await one.stateOf(id), { headers })
  // Not from the page of somebody else.
  if (request.headers.get('Sec-Fetch-Site') !== 'same-origin')
    return new Response('only from our own page', { status: 403 })
  if (request.method === 'DELETE' && id) {
    await one.stopNotice(id)
    return new Response(null, { status: 204 })
  }
  if (request.method !== 'POST' || id)
    return new Response('not allowed', { status: 405 })
  const ask = askSchema.safeParse(await request.json().catch(() => null))
  if (!ask.success) return new Response('wrong question', { status: 400 })
  const made = await one.askNotice(ask.data)
  return made
    ? Response.json({ id: made }, { headers })
    : new Response('too many people wait', { status: 503 })
}

export default {
  fetch(request, env) {
    const url = new URL(request.url)
    const [, isDry, id = ''] =
      /^(\/api\/dry)(?:\/([\w-]{36}))?$/.exec(url.pathname) ?? []
    if (isDry) return dry(request, env, id)
    if (request.method !== 'GET')
      return new Response('read-only', { status: 405 })
    if (url.pathname === '/api/forecast') return forecast(request, env)
    if (url.pathname === '/api/places') return places(url)
    return new Response('not found', { status: 404 })
  },
} satisfies ExportedHandler<Env>
