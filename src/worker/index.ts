import { DurableObject } from 'cloudflare:workers'

import { type Kept, Latest } from './latest'
import { findPlaces } from './places'

type Env = { FORECAST: DurableObjectNamespace<Forecast>; KNMI_KEY?: string }

// There is one of these in the whole world, so the KNMI is asked only once however many people
// look. What it has stays for after a restart.
export class Forecast extends DurableObject<Env> {
  private readonly latest: Latest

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
  }

  // Without the bytes when the page already has this file.
  async file(had: string | null) {
    const kept = await this.latest.get()
    if (!kept) return null
    const tag = `"${kept.name}"`
    return { tag, bytes: had?.includes(tag) ? null : kept.bytes }
  }
}

async function forecast(request: Request, env: Env) {
  const one = env.FORECAST.getByName('the only one', { locationHint: 'weur' })
  const file = await one.file(request.headers.get('If-None-Match'))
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

export default {
  fetch(request, env) {
    const url = new URL(request.url)
    if (request.method !== 'GET')
      return new Response('read-only', { status: 405 })
    if (url.pathname === '/api/forecast') return forecast(request, env)
    if (url.pathname === '/api/places') return places(url)
    return new Response('not found', { status: 404 })
  },
} satisfies ExportedHandler<Env>
