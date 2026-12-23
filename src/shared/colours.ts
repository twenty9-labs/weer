import { perHour } from './forecast'

// From how many millimetres per hour a cell gets the next colour.
export const BOUNDS = [0.1, 0.5, 1, 2, 5, 10, 20]

// One hue, and more rain stands out more against the map: darker on a light one, lighter on a dark
// one.
export const COLOURS = {
  light: [
    0xb7_d3_f6, 0x86_b6_ef, 0x55_98_e7, 0x2a_78_d6, 0x1c_5c_ab, 0x10_42_81,
    0x0d_36_6b,
  ],
  dark: [
    0x10_42_81, 0x18_4f_95, 0x25_6a_bf, 0x39_87_e5, 0x6d_a7_ec, 0x9e_c5_f4,
    0xcd_e2_fb,
  ],
}
export type Theme = keyof typeof COLOURS

// The cells as red, green, blue and how much of the map shows through, for a canvas.
export function coloured(cells: Uint16Array, theme: Theme) {
  const pixels = new Uint8ClampedArray(cells.length * 4)
  cells.forEach((cell, i) => {
    if (!cell) return
    const rain = perHour(cell)
    const colour = COLOURS[theme][BOUNDS.findLastIndex((from) => rain >= from)]
    if (colour === undefined) return
    pixels.set([colour >> 16, (colour >> 8) & 255, colour & 255, 0xe0], i * 4)
  })
  return pixels
}
