import { useSyncExternalStore } from 'react'
import * as z from 'zod/mini'

// Where someone wants to know the rain. It stays in this browser: our server
// never gets it.
const placeSchema = z.object({
  name: z.string(), // empty for where this device is
  lat: z.number(),
  lon: z.number(),
})
export type Place = z.infer<typeof placeSchema>

const KEY = 'weer-places'
const MOST = 5

export const samePlace = (a: Place, b: Place) =>
  a.name === b.name && (a.name === '' || (a.lat === b.lat && a.lon === b.lon))

// The chosen place comes first, then what was chosen before.
export const withPlace = (places: Place[], place: Place) =>
  [place, ...places.filter((one) => !samePlace(one, place))].slice(0, MOST)

export function readPlaces(text: string | null): Place[] {
  try {
    const read = z.safeParse(z.array(placeSchema), JSON.parse(text ?? '[]'))
    return read.success ? read.data : []
  } catch {
    return []
  }
}

let current: Place[] | undefined
const listeners = new Set<() => void>()
const places = () => {
  current ??= readPlaces(localStorage.getItem(KEY))
  return current
}

export function choosePlace(place: Place) {
  current = withPlace(places(), place)
  localStorage.setItem(KEY, JSON.stringify(current))
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const usePlaces = () => useSyncExternalStore(subscribe, places)
