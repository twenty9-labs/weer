import { expect, test } from 'vitest'

import { type Place, readPlaces, withPlace } from './places'

const place = (name: string, lat = 52): Place => ({ name, lat, lon: 5 })

test('the chosen place comes first, once, and only five stay', () => {
  const all = ['a', 'b', 'c', 'd', 'e'].map((name) => place(name))
  const names = (places: Place[]) => places.map(({ name }) => name).join('')
  expect(names(withPlace(all, place('c')))).toBe('cabde')
  expect(names(withPlace(all, place('f')))).toBe('fabcd')
})

test('where this device is replaces where it was', () => {
  expect(withPlace([place('', 51)], place('', 52))).toEqual([place('', 52)])
})

test.each([null, 'x', '{}', '[{"name":"a"}]'])(
  'what does not fit in storage counts as nothing: %s',
  (text) => {
    expect(readPlaces(text)).toEqual([])
  },
)
