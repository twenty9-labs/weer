import { expect, test } from 'vitest'

import { afterFailure, isOutdated, type State } from './use-forecast'

const MADE = 1_800_000_000
const ready = (now: number): State => ({
  is: 'ready',
  data: { made: MADE, steps: [] },
  now,
})

test('an old forecast is outdated, also while our server answers', () => {
  expect(isOutdated(ready(MADE + 10 * 60))).toBe(false)
  expect(isOutdated(ready(MADE + 21 * 60))).toBe(true)
})

test('after a failure what was there stays, and is outdated', () => {
  const after = afterFailure(ready(MADE), MADE + 60)
  expect(after).toEqual({ ...ready(MADE + 60), is: 'outdated' })
  expect(isOutdated(after)).toBe(true)
  expect(afterFailure({ is: 'loading' }, MADE)).toEqual({ is: 'failed' })
})
