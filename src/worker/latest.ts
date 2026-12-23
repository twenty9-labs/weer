import { madeAt } from '../shared/forecast'

const FILES =
  'https://api.dataplatform.knmi.nl/open-data/v1/datasets/radar_forecast/versions/2.0/files'

// A new forecast is there almost two minutes after the moment it is for, every five minutes.
const FRESH_FOR = 7 * 60_000
// How long to wait before asking again. After every failure that doubles, up to ASK_LESS: when a
// limit of the KNMI is reached, asking on only makes it worse.
const ASK_EVERY = 30_000
const ASK_LESS = 5 * 60_000

export type Kept = { name: string; bytes: ArrayBuffer }
export type Store = {
  get: () => Kept | undefined
  put: (kept: Kept) => void
}

// The latest forecast. It only asks for a new one when somebody looks, and one file is for every
// place, so it does not matter how many people look. That takes two requests per five minutes.
export class Latest {
  private kept: Kept | undefined
  private asked = 0
  private wait = 0
  private busy: Promise<void> | undefined
  private readonly store: Store
  private readonly key: string
  private readonly now: () => number

  constructor(store: Store, key: string, now = Date.now) {
    this.store = store
    this.key = key
    this.now = now
    this.kept = store.get()
  }

  // Keeps answering with the previous forecast while there is no newer one: it covers two hours.
  async get() {
    if (this.isDue()) this.busy ??= this.refresh()
    await this.busy
    return this.kept
  }

  private isDue() {
    const now = this.now()
    const fresh = this.kept && now - madeAt(this.kept.name) * 1000 < FRESH_FOR
    return !fresh && now - this.asked >= this.wait
  }

  private async refresh() {
    this.asked = this.now()
    try {
      await this.download()
      this.wait = ASK_EVERY
    } catch (error) {
      this.wait = Math.min(Math.max(2 * this.wait, ASK_EVERY), ASK_LESS)
      console.warn(`${error}; next time after ${this.wait / 1000} s`)
    } finally {
      this.busy = undefined
    }
  }

  private async download() {
    const { files } = await this.ask<{ files: { filename: string }[] }>(
      '?maxKeys=1&orderBy=created&sorting=desc',
    )
    const name = files[0]?.filename
    if (!name) throw new Error('the KNMI has no forecast')
    if (name === this.kept?.name) return
    madeAt(name) // or it is not a file that we know
    const { temporaryDownloadUrl } = await this.ask<{
      temporaryDownloadUrl: string
    }>(`/${encodeURIComponent(name)}/url`)
    // This address has its own signature, so the key does not go along.
    const res = await fetch(temporaryDownloadUrl)
    if (!res.ok) throw new Error(`the download answers ${res.status}`)
    this.kept = { name, bytes: await res.arrayBuffer() }
    this.store.put(this.kept)
  }

  private async ask<T>(path: string) {
    const res = await fetch(FILES + path, {
      headers: { Authorization: this.key },
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) throw new Error(`the KNMI answers ${res.status}`)
    return (await res.json()) as T
  }
}
