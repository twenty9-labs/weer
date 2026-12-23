import { readFile } from 'node:fs/promises'

import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { madeAt, rainAt, readForecast } from '../shared/forecast'
import { MAP } from '../shared/projection'
import {
  askSchema,
  DryNotices,
  noticeOf,
  type Result,
  type Shelf,
  type Waiter,
} from './dry-notices'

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

const askTest = (endpoint = 'a') => {
  const { subscription, language } = ask(DRY, endpoint)
  return { subscription, language, test: true as const }
}

function shelf<T extends { id: string }>(): Shelf<T> {
  const kept = new Map<string, T>()
  return {
    all: () => [...kept.values()],
    get: (id) => kept.get(id),
    put: (one) => kept.set(one.id, one),
    remove: (id) => kept.delete(id),
  }
}

function setUp() {
  const store = { waiters: shelf<Waiter>(), results: shelf<Result>() }
  const world = {
    now: MADE,
    status: 201, // 0: no answer
    reads: 0,
    file: true,
    during: undefined as (() => void) | undefined, // while the forecast is read
  }
  const sent: string[] = []
  const notices = new DryNotices(
    store,
    {
      latest: async () => {
        world.reads++
        world.during?.()
        return world.file ? { name: NAME, bytes: buffer } : undefined
      },
      send: async (to, { title }) => {
        sent.push(`${to.endpoint.split('/').pop()}: ${title}`)
        if (!world.status) throw new Error('timeout')
        return world.status
      },
    },
    () => world.now,
  )
  const minutesToNext = () => {
    const next = notices.next()
    return next === undefined ? undefined : (next - world.now) / MINUTE
  }
  // Many checks while the forecast is still good, and one after half a day.
  const waitLong = async () => {
    for (let i = 0; i < 24; i++) await notices.check()
    world.now += 12 * 60 * MINUTE
    await notices.check()
  }
  return { notices, world, sent, store, minutesToNext, waitLong }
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
  const { notices, world, sent, store, minutesToNext } = setUp()
  world.status = 410
  const id = notices.ask(ask(DRY)) ?? ''
  await notices.check()
  expect(store.waiters.all()).toEqual([])
  expect(notices.stateOf(id)).toEqual({ waiting: false, status: 410 })
  expect(store.results.all()).toEqual([{ id, status: 410, at: MADE }])
  notices.ask(ask(DRY))
  world.now += 12 * 60 * MINUTE
  await notices.check()
  expect([sent.length, minutesToNext()]).toEqual([1, undefined])
})

test.each([201, 0, 410, 500])(
  'never a second notice after answer %i',
  async (status) => {
    const { notices, world, sent, store, minutesToNext, waitLong } = setUp()
    world.status = status
    notices.ask(ask(DRY))
    const id = notices.ask(askTest()) ?? ''
    world.now += MINUTE
    await notices.check()
    expect(store.waiters.all()).toEqual([])
    expect(notices.stateOf(id)).toEqual({ waiting: false, status })
    world.status = 201
    await waitLong()
    expect(sent.toSorted()).toEqual(['a: Droog in Utrecht', 'a: Testmelding'])
    expect([store.results.all(), minutesToNext()]).toEqual([[], undefined])
  },
)

test('nothing comes after it is stopped, also during a check', async () => {
  const { notices, world, sent, minutesToNext, waitLong } = setUp()
  notices.stop(notices.ask(ask(DRY)) ?? '')
  notices.stop(notices.ask(askTest()) ?? '')
  expect(minutesToNext()).toBeUndefined()
  const id = notices.ask(ask(DRY)) ?? ''
  world.during = () => notices.stop(id)
  await notices.check()
  await waitLong()
  expect([sent, world.reads, minutesToNext()]).toEqual([[], 1, undefined])
})

test('not sent again when the Worker stopped halfway', async () => {
  const { notices, world, sent, store } = setUp()
  const ids = [notices.ask(ask(DRY)), notices.ask(askTest())]
  for (const one of store.waiters.all())
    store.waiters.put({ ...one, sending: true })
  world.now += MINUTE
  await notices.check()
  expect([sent, store.waiters.all()]).toEqual([[], []])
  for (const id of ids) expect(notices.stateOf(id ?? '').status).toBe(0)
})

test('a test comes after a minute, next to a notice that waits', async () => {
  const { notices, world, sent, store, minutesToNext } = setUp()
  const dry = notices.ask({ ...ask(STOPS_AT_20), look: MADE + 30 * MINUTE })
  notices.ask(askTest())
  const id = notices.ask(askTest()) ?? '' // instead of the first
  expect(minutesToNext()).toBe(1)
  world.now += MINUTE - 1
  await notices.check()
  expect([sent, notices.stateOf(id).waiting]).toEqual([[], true])
  world.now += 1
  await notices.check()
  expect(sent).toEqual(['a: Testmelding'])
  expect(store.waiters.all().map((one) => one.id)).toEqual([dry])
  expect([world.reads, minutesToNext()]).toEqual([0, 29])
  // Asking for a place leaves a test alone too.
  const again = notices.ask(askTest()) ?? ''
  notices.ask(ask(DRY))
  expect(notices.stateOf(again).waiting).toBe(true)
})

test('a test is not tried again when the service is busy', async () => {
  const { notices, world, sent, store } = setUp()
  world.status = 503
  notices.ask(askTest())
  world.now += MINUTE
  await notices.check()
  expect([sent.length, store.waiters.all()]).toEqual([1, []])
})

test('tests count for how many may wait', () => {
  const { notices } = setUp()
  for (let i = 0; i < 200; i++) notices.ask(askTest(`${i}`))
  expect(notices.ask(askTest('more'))).toBeNull()
  expect(notices.ask(askTest('7'))).not.toBeNull()
})

test('says how long it stays dry', () => {
  const at = Date.UTC(2026, 11, 23, 13, 5) / 1000
  const until = at + 90 * MINUTE
  const again = at + 30 * MINUTE
  const nl = { name: 'Utrecht', language: 'nl' } as const
  expect(noticeOf(nl, { until, again }, at)).toEqual({
    title: 'Droog in Utrecht',
    body: 'Om 14:35 gaat het weer regenen, dus je hebt 30 minuten.',
    tag: 'dry',
  })
  expect(noticeOf({ name: '', language: 'en' }, { until }, at)).toEqual({
    title: 'It is dry',
    body: 'It stays dry until at least 15:35.',
    tag: 'dry',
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
  const test = { ...askTest(), subscription: question.subscription }
  expect(askSchema.safeParse(test).success).toBe(fits)
})
