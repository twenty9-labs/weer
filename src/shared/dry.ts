import { WET } from './rain'

// When someone who waits for dry weather can go. Times are in seconds.
export type Look =
  | { dry: true; until: number; again?: number } // until: the end of the forecast
  | { dry: false; look: number } // when it is worth looking again

const ENOUGH = 3 // steps of five minutes: a shorter pause is not worth going outside for
const UNKNOWN = 60 * 60
const SOON = 10 * 60
const MINUTE = 60

// `steps` is what is upcoming. Every look costs computing time and requests, so there are few: each
// time after half of the rain that is left, because a shower may be over sooner than expected, and
// then at the moment itself. That is four times for an hour of rain.
export function lookForDry(
  steps: { at: number; rain: number }[],
  now: number,
): Look {
  const wet = steps.map(({ rain }) => rain >= WET)
  const from = wet.findIndex(
    (_, i) =>
      i + ENOUGH <= wet.length && !wet.slice(i, i + ENOUGH).includes(true),
  )
  if (from === 0) {
    const again = steps[wet.indexOf(true)]?.at
    return { dry: true, until: steps[steps.length - 1].at, again }
  }
  const dryAt = from > 0 ? steps[from].at : now + UNKNOWN
  const left = dryAt - now
  const wait = left > SOON ? left / 2 : Math.max(left, MINUTE)
  return { dry: false, look: Math.round(now + wait) }
}
