import { type Preferences, preference, usePreference } from './preferences'

// Everything is there in Dutch and English, with both next to each other:
//
//   const T = texts({ save: { nl: 'Opslaan', en: 'Save' } })
//   const t = useTexts(T) // t.save
//
// Without one of the two, or with other arguments, TypeScript refuses to build.
type Language = Preferences['language']
// biome-ignore lint/suspicious/noExplicitAny: the arguments of a text are whatever it needs
type Text = string | ((...args: any[]) => string)
type Both = Record<string, Record<Language, Text>>
// Two texts, or two functions that take the same.
type Same<B> = {
  [K in keyof B]: B[K] extends { nl: string; en: string }
    ? unknown
    : B[K] extends {
          nl: (...args: infer A) => string
          en: (...args: infer E) => string
        }
      ? [A, E] extends [E, A]
        ? unknown
        : never
      : never
}
type Chosen<B extends Both> = { [K in keyof B]: B[K]['nl'] }

export const texts = <B extends Both>(both: B & Same<B>): B => both

export function useTexts<B extends Both>(both: B) {
  const language = usePreference('language')
  return Object.fromEntries(
    Object.entries(both).map(([key, text]) => [key, text[language]]),
  ) as Chosen<B>
}

// Use these in a component that also has useTexts, so that they change along.
const locale = () => (preference('language') === 'nl' ? 'nl-NL' : 'en-GB')
export const clock = (at: number) =>
  new Date(at * 1000).toLocaleTimeString(locale(), {
    hour: '2-digit',
    minute: '2-digit',
  })
export const formatNumber = (n: number) =>
  n.toLocaleString(locale(), { maximumFractionDigits: 1 })
