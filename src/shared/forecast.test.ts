import { readFile } from 'node:fs/promises'

import { expect, test } from 'vitest'

import { coloured } from './colours'
import { cropped, madeAt, perHour, rainAt, readForecast } from './forecast'
import { GRID, onMap, toGrid } from './projection'

const NAME = 'RAD_NL25_RAC_FM_202612231055.h5'
const MADE = Date.UTC(2026, 11, 23, 10, 55) / 1000

// The corners as the KNMI has them in geo_product_corners.
test.each([
  [0, 49.362_064, 0, 765],
  [0, 55.973_602, 0, 0],
  [10.856_453, 55.388_973, 700, 0],
  [9.0093, 48.8953, 700, 765],
])('the projection of %d, %d', (lon, lat, column, row) => {
  const at = toGrid(lat, lon)
  expect(Math.abs(at.column - column)).toBeLessThan(0.01)
  expect(Math.abs(at.row - row)).toBeLessThan(0.01)
})

test('the time comes from the name of the file', () => {
  expect(madeAt(NAME)).toBe(MADE)
  expect(() => madeAt('something.h5')).toThrow('no time')
})

// A real file of the KNMI. What is expected comes from its own statistics, and the sum from
// another program that read the same file.
test('reads a file of the KNMI', async () => {
  const { buffer } = new Uint8Array(await readFile(`testdata/${NAME}`))
  const { made, steps } = await readForecast(buffer, madeAt(NAME))
  expect(made).toBe(MADE)
  expect(steps.map(({ at }) => at)).toEqual(
    Array.from({ length: 25 }, (_, i) => MADE + i * 300),
  )
  for (const { cells } of steps) {
    const most = cells.reduce((a, b) => Math.max(a, b))
    expect(most).toBeGreaterThan(0)
    expect(most).toBeLessThanOrEqual(33)
  }
  const sum = steps.flatMap(({ cells }) => [...cells]).reduce((a, b) => a + b)
  expect(sum).toBe(1_222_668)
})

test('something else is not a forecast', async () => {
  await expect(readForecast(new ArrayBuffer(100), 0)).rejects.toThrow('HDF5')
})

test('a place gets the rain of its own cell', () => {
  const image = new Uint16Array(GRID.width * GRID.height)
  const set = (lat: number, lon: number, value: number) => {
    const { column, row } = toGrid(lat, lon)
    image[Math.floor(row) * GRID.width + Math.floor(column)] = value
  }
  set(52.0907, 5.1214, 25) // Utrecht
  set(50.8514, 5.691, 65_534) // Maastricht, without data
  const forecast = { made: 0, steps: [{ at: 0, cells: cropped(image) }] }
  const rain = (lat: number, lon: number) => {
    const at = onMap(lat, lon)
    return at && rainAt(forecast, at)
  }
  expect(rain(52.0907, 5.1214)).toEqual([3])
  expect(rain(50.8514, 5.691)).toEqual([0])
  expect(rain(53.3306, 6.9242)).toEqual([0]) // Delfzijl
  expect(rain(48.85, 2.35)).toBeNull() // Paris
  expect(rain(-52, -175)).toBeNull()
})

test('the colours go with the amount, and dry stays open', () => {
  expect(perHour(1)).toBe(0.12)
  const pixels = coloured(new Uint16Array([0, 1, 1000]), 'light')
  expect([...pixels]).toEqual([
    ...[0, 0, 0, 0],
    ...[0xb7, 0xd3, 0xf6, 0xe0],
    ...[0x0d, 0x36, 0x6b, 0xe0],
  ])
})
