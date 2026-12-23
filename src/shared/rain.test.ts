import { expect, test } from 'vitest'

import { type Step, upcoming, verdictOf } from './rain'

const START = 1_800_000_000
const steps = (...rain: number[]): Step[] =>
  rain.map((one, index) => ({ at: START + index * 300, rain: one, index }))

test.each([
  ['nothing', steps(0, 0, 0.05), { is: 'dry', until: START + 600 }],
  [
    'a shower that comes',
    steps(0, 0, 0.4, 6, 0, 0),
    { is: 'starts', at: START + 600, minutes: 9, strength: 'heavy' },
  ],
  [
    'a shower that ends',
    steps(2, 0.3, 0, 0, 8),
    {
      is: 'stops',
      at: START + 600,
      minutes: 9,
      strength: 'moderate',
      again: START + 1200,
    },
  ],
  [
    'five dry minutes in between',
    steps(0.2, 0, 0.2, 0, 0),
    { is: 'stops', at: START + 900, minutes: 14, strength: 'light' },
  ],
  [
    'rain all the time',
    steps(0.2, 0.2, 0.2),
    { is: 'stays', until: START + 600, strength: 'light' },
  ],
  [
    'only the last moment is dry',
    steps(0.2, 0.2, 0),
    { is: 'stops', at: START + 600, minutes: 9, strength: 'light' },
  ],
])('the verdict on %s', (_, given, wanted) => {
  expect(verdictOf(given, START + 60)).toEqual(wanted)
})

test('what is over goes, and the five minutes of now stay', () => {
  const at = (now: number) => upcoming(steps(0, 0, 0), now).map((s) => s.index)
  expect(at(START)).toEqual([0, 1, 2])
  expect(at(START + 299)).toEqual([0, 1, 2])
  expect(at(START + 300)).toEqual([1, 2])
  expect(at(START + 900)).toEqual([])
})
