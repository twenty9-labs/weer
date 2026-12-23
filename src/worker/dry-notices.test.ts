import { readFile } from 'node:fs/promises'

import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { madeAt, rainAt, readForecast } from '../shared/forecast'
import { MAP } from '../shared/projection'
import { askSchema, DryNotices, noticeOf, type Waiter } from './dry-notices'

const NAME = 'RAD_NL25_RAC_FM_202612231055.h5'
const MADE = madeAt(NAME)
const MINUTE = 60
const { buffer } = new Uint8Array(await readFile(`testdata/${NAME}`))
const forecast = await readForecast(buffer, MADE)

// The first cell of the map where the rain is as asked.
function cellWhere(fits: (wet: boolean[]) => boolean) {
  for (let y = 0; y < MAP.height; y++)
    for (let x = 0; x < MAP.width; x++)
      if (fits(rainAt(forecast, { x, y }).map((rain) => rain >= 0.1)))
        return { x, y }
  throw new Error('no such cell')
}
const DRY = cellWhere((wet) => !wet.includes(true))
const STOPS_AT_20 = cellWhere(
  (wet) => wet.indexOf(false) === 4 && !wet.slice(4).includes(true),
)

const ask = (cell: { x: number; y: number }, endpoint = 'a') => ({
  subscription: {
    endpoint: `https://web.push.apple.com/${endpoint}`,
    keys: { p256dh: 'p', auth: 'a' },
  },
  name: 'Utrecht',
  ...cell,
  language: 'nl' as const,
  look: MADE,
})

function setUp() {
  const kept = new Map<string, Waiter>()
  const world = { now: MADE, status: 201, reads: 0, file: true }
  const sent: string[] = []
  const notices = new DryNotices(
    {
      all: () => [...kept.values()],
      put: (one) => kept.set(one.id, one),
      remove: (id) => kept.delete(id),
    },
    {
      latest: async () => {
        world.reads++
        return world.file ? { name: NAME, bytes: buffer } : undefined
      },
      send: async (to, { title }) => {
        sent.push(`${to.endpoint.split('/').pop()}: ${title}`)
        return world.status
      },
    },
    () => world.now,
  )
  const minutesToNext = () => {
    const next = notices.next()
    return next === undefined ? undefined : (next - world.now) / MINUTE
  }
  return { notices, world, sent, minutesToNext }
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

test('one notice, and then nothing is left', async () => {
  const { notices, world, sent, minutesToNext } = setUp()
  notices.ask(ask(STOPS_AT_20))
  expect(minutesToNext()).toBe(1)
  await notices.check()
  expect(minutesToNext()).toBe(10) // half of the 20 minutes that are left
  world.now += 10 * MINUTE
  await notices.check()
  expect(minutesToNext()).toBe(10)
  expect(sent).toEqual([])
  world.now += 10 * MINUTE
  await notices.check()
  expect(sent).toEqual(['a: Droog in Utrecht'])
  expect(minutesToNext()).toBeUndefined()
  expect(world.reads).toBe(3)
  await notices.check()
  expect(world.reads).toBe(3) // nobody waits, so nothing is read
})

test('reads once for everybody, and a device waits for one place', async () => {
  const { notices, world, sent } = setUp()
  notices.ask(ask(STOPS_AT_20))
  notices.ask(ask(DRY))
  notices.ask(ask(DRY, 'b'))
  await notices.check()
  expect(sent).toEqual(['a: Droog in Utrecht', 'b: Droog in Utrecht'])
  expect(world.reads).toBe(1)
})

test('tries again later without a new forecast or push service', async () => {
  const { notices, world, sent, minutesToNext } = setUp()
  notices.ask(ask(DRY))
  world.file = false
  await notices.check()
  expect([sent.length, minutesToNext()]).toEqual([0, 5])
  world.file = true
  world.status = 503
  world.now += 5 * MINUTE
  await notices.check()
  expect([sent.length, minutesToNext()]).toEqual([1, 5])
  world.now += 60 * MINUTE // the forecast is old by now
  await notices.check()
  expect([sent.length, minutesToNext()]).toEqual([1, 5])
})

test('stops when the app is gone from the phone, and after half a day', async () => {
  const { notices, world, sent, minutesToNext } = setUp()
  world.status = 410
  notices.ask(ask(DRY))
  await notices.check()
  expect(minutesToNext()).toBeUndefined()
  notices.ask(ask(DRY))
  world.now += 12 * 60 * MINUTE
  await notices.check()
  expect([sent.length, minutesToNext()]).toEqual([1, undefined])
})

test('says how long it stays dry', () => {
  const at = Date.UTC(2026, 11, 23, 13, 5) / 1000
  const until = at + 90 * MINUTE
  const again = at + 30 * MINUTE
  const nl = { name: 'Utrecht', language: 'nl' } as const
  expect(noticeOf(nl, { until, again }, at)).toEqual({
    title: 'Droog in Utrecht',
    body: 'Om 14:35 gaat het weer regenen, dus je hebt 30 minuten.',
  })
  expect(noticeOf({ name: '', language: 'en' }, { until }, at)).toEqual({
    title: 'It is dry',
    body: 'It stays dry until at least 15:35.',
  })
})

test.each([
  ['https://fcm.googleapis.com/fcm/send/x', true],
  ['https://web.push.apple.com/x', true],
  ['https://updates.push.services.mozilla.com/wpush/v2/x', true],
  ['https://example.com/fcm.googleapis.com', false],
  ['https://fcm.googleapis.com.example.com/x', false],
  ['https://evilpush.apple.com.example.com/x', false],
  ['http://web.push.apple.com/x', false],
  ['https://fcm.googleapis.com:8443/x', false],
  ['nothing', false],
])('sends only to the services of browsers: %s', (endpoint, fits) => {
  const question = ask(DRY)
  question.subscription.endpoint = endpoint
  expect(askSchema.safeParse(question).success).toBe(fits)
})
