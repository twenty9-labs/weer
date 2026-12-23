// What the numbers mean. Rain is in millimetres per hour, and times are in seconds.
export type Step = { at: number; rain: number; index: number } // index: which step of the forecast

export const WET = 0.1 // the first of BOUNDS in colours.ts
export const MODERATE = 1
export const HEAVY = 5

const STEP = 5 * 60

export type Strength = 'light' | 'moderate' | 'heavy'
export function strengthOf(rain: number): Strength {
  if (rain >= HEAVY) return 'heavy'
  return rain >= MODERATE ? 'moderate' : 'light'
}

// What is still to come, with the five minutes of now first.
export const upcoming = <T extends { at: number }>(steps: T[], now: number) =>
  steps.filter(({ at }) => at > now - STEP)

export type Verdict =
  | { is: 'dry'; until: number }
  | { is: 'starts'; at: number; minutes: number; strength: Strength }
  | {
      is: 'stops'
      at: number
      minutes: number
      strength: Strength
      again?: number // when the next shower comes
    }
  | { is: 'stays'; until: number; strength: Strength }

// `steps` is what is upcoming, and has at least one. Five dry minutes within a shower do not count
// as the end of it.
export function verdictOf(steps: Step[], now: number): Verdict {
  const wet = steps.map(({ rain }) => rain >= WET)
  const until = steps[steps.length - 1].at
  const minutes = (at: number) => Math.max(1, Math.round((at - now) / 60))
  const endAfter = (from: number) =>
    wet.findIndex((is, i) => i > from && !(is || wet[i + 1]))
  const strongest = (from: number, end: number) =>
    strengthOf(
      Math.max(
        ...steps
          .slice(from, end === -1 ? undefined : end)
          .map(({ rain }) => rain),
      ),
    )

  const start = wet.indexOf(true)
  if (start === -1) return { is: 'dry', until }
  const end = endAfter(start)
  const strength = strongest(start, end)
  if (start > 0) {
    const { at } = steps[start]
    return { is: 'starts', at, minutes: minutes(at), strength }
  }
  if (end === -1) return { is: 'stays', until, strength }
  const { at } = steps[end]
  const again = steps.slice(end).find(({ rain }) => rain >= WET)?.at
  return { is: 'stops', at, minutes: minutes(at), strength, again }
}

// The height of a bar, from 0 to 1. A square root, because the difference between dry and drizzle
// matters more than that between 8 and 10. More than 10 does not get higher.
export const heightOf = (rain: number) => Math.sqrt(Math.min(rain, 10) / 10)
