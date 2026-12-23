import { useSyncExternalStore } from 'react'

// What someone chose, in this browser only. The first of each counts as long as nothing was chosen.
const CHOICES = {
  language: ['nl', 'en'],
  theme: ['device', 'light', 'dark'],
} as const

export type Preferences = {
  [K in keyof typeof CHOICES]: (typeof CHOICES)[K][number]
}

// public/first.js reads these too, before the first picture.
const keyOf = (name: keyof Preferences) => `weer-${name}`

function read<K extends keyof Preferences>(name: K): Preferences[K] {
  const kept = localStorage.getItem(keyOf(name))
  const choices: readonly string[] = CHOICES[name]
  const known = kept !== null && choices.includes(kept)
  return (known ? kept : choices[0]) as Preferences[K]
}

const current: Preferences = {
  language: read('language'),
  theme: read('theme'),
}
const listeners = new Set<() => void>()

const darkDevice = matchMedia('(prefers-color-scheme: dark)')
function show() {
  const { theme, language } = current
  const dark = theme === 'dark' || (theme === 'device' && darkDevice.matches)
  const html = document.documentElement
  html.classList.toggle('dark', dark)
  html.style.colorScheme = dark ? 'dark' : 'light'
  html.lang = language
}
show()
darkDevice.addEventListener('change', show)

export const preference = <K extends keyof Preferences>(name: K) =>
  current[name]

export function setPreference<K extends keyof Preferences>(
  name: K,
  value: Preferences[K],
) {
  current[name] = value
  localStorage.setItem(keyOf(name), value)
  show()
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const usePreference = <K extends keyof Preferences>(name: K) =>
  useSyncExternalStore(subscribe, () => current[name])
