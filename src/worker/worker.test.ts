import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { type Kept, Latest } from './latest'
import { findPlaces } from './places'

const NAME = 'RAD_NL25_RAC_FM_202612231055.h5'
const SECOND = 1000
const MINUTE = 60 * SECOND

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

// One file, and counts how often it was asked and downloaded.
function fakeKnmi() {
  const knmi = { asked: 0, downloads: 0, down: false, keys: [] as unknown[] }
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    const key = new Headers(init?.headers).get('Authorization')
    if (url === 'https://download.example/file') {
      knmi.downloads++
      knmi.keys.push(key)
      return Promise.resolve(new Response('rain'))
    }
    if (url.endsWith('/url'))
      return Promise.resolve(
        Response.json({
          temporaryDownloadUrl: 'https://download.example/file',
        }),
      )
    knmi.asked++
    return Promise.resolve(
      knmi.down || key !== 'secret'
        ? new Response('no', { status: 429 })
        : Response.json({ files: [{ filename: NAME }] }),
    )
  })
  return knmi
}

test('asks the KNMI as little as possible, and keeps what it has', async () => {
  const knmi = fakeKnmi()
  knmi.down = true
  let now = Date.UTC(2026, 11, 23, 10, 57)
  let kept: Kept | undefined
  const store = { get: () => kept, put: (one: Kept) => (kept = one) }
  const latest = new Latest(store, 'secret', () => now)
  const step = async (later: number) => {
    now += later
    const file = await latest.get()
    return [file?.name === NAME, knmi.asked, knmi.downloads]
  }
  expect(await step(0), 'the KNMI is down').toEqual([false, 1, 0])
  knmi.down = false
  expect(await step(10 * SECOND), 'too early').toEqual([false, 1, 0])
  expect(await step(20 * SECOND), 'it is back').toEqual([true, 2, 1])
  expect(await step(MINUTE), 'still fresh').toEqual([true, 2, 1])
  expect(await step(10 * MINUTE), 'nothing newer').toEqual([true, 3, 1])
  knmi.down = true
  expect(await step(MINUTE), 'down again').toEqual([true, 4, 1])
  expect(await step(30 * SECOND), 'too early').toEqual([true, 4, 1])
  expect(await step(30 * SECOND), 'after a minute').toEqual([true, 5, 1])
  expect(await step(MINUTE), 'too early again').toEqual([true, 5, 1])
  expect(await step(MINUTE), 'after two minutes').toEqual([true, 6, 1])
  // The download has its own signature in the address.
  expect(knmi.keys).toEqual([null])

  const restarted = new Latest(store, 'secret', () => now)
  expect((await restarted.get())?.name).toBe(NAME)
})

test('asks once when many people look at the same time', async () => {
  const knmi = fakeKnmi()
  const store = { get: () => undefined, put: () => {} }
  const now = Date.UTC(2026, 11, 23, 10, 57)
  const latest = new Latest(store, 'secret', () => now)
  await Promise.all([latest.get(), latest.get(), latest.get()])
  expect([knmi.asked, knmi.downloads]).toEqual([1, 1])
})

test('finds places', async () => {
  const answer = {
    response: {
      docs: [
        {
          weergavenaam: 'Utrecht, Utrecht, Utrecht',
          centroide_ll: 'POINT(5.09520363 52.0886922)',
        },
        {
          weergavenaam: 'Doorn, Utrechtse Heuvelrug, Utrecht',
          centroide_ll: 'POINT(5.3 52)',
        },
      ],
    },
  }
  const fetched = vi.fn(async () => Response.json(answer))
  vi.stubGlobal('fetch', fetched)
  expect(await findPlaces('utr')).toEqual([
    { name: 'Utrecht', lat: 52.088_692_2, lon: 5.095_203_63 },
    { name: 'Doorn, Utrechtse Heuvelrug, Utrecht', lat: 52, lon: 5.3 },
  ])
  expect(await findPlaces('u')).toEqual([])
  expect(fetched).toHaveBeenCalledTimes(1)
  fetched.mockResolvedValue(new Response('no', { status: 500 }))
  await expect(findPlaces('utr')).rejects.toThrow('500')
})
