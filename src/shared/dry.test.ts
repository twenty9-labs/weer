import { expect, test } from 'vitest'

import { lookForDry } from './dry'

const NOW = 1_800_000_000
const MINUTE = 60
const steps = (...rain: number[]) =>
  rain.map((one, i) => ({ at: NOW + i * 5 * MINUTE, rain: one }))
const wet = (count: number) => Array.from({ length: count }, () => 1)

test('dry, and when it rains again', () => {
  expect(lookForDry(steps(0, 0, 0, 0, 2, 0), NOW)).toEqual({
    dry: true,
    until: NOW + 25 * MINUTE,
    again: NOW + 20 * MINUTE,
  })
  expect(lookForDry(steps(0, 0.05, 0), NOW)).toEqual({
    dry: true,
    until: NOW + 10 * MINUTE,
    again: undefined,
  })
})

test.each([
  ['a pause of ten minutes does not count', steps(0, 0, 1, 0, 0, 0), 7.5],
  ['far away: after half of it', steps(...wet(12), 0, 0, 0), 30],
  ['almost: at the moment itself', steps(1, 1, 0, 0, 0), 10],
  ['no end in sight', steps(...wet(24)), 30],
  ['only the last steps are dry', steps(...wet(10), 0, 0), 30],
])('%s', (_, given, minutes) => {
  const look = NOW + minutes * MINUTE
  expect(lookForDry(given, NOW)).toEqual({ dry: false, look })
})
