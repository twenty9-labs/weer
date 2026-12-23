// The KNMI grid is a polar stereographic projection with cells of one kilometre:
// +proj=stere +lat_0=90 +lon_0=0 +lat_ts=60 +a=6378137 +b=6356752 +units=km
export const GRID = { width: 700, height: 765 }
const A = 6378.137
const B = 6356.752
const ROW_OFFSET = 3650 // geo_row_offset in the file: from the pole to the first row

const RAD = Math.PI / 180
const TRUE_AT = 60 * RAD
const E = Math.sqrt(1 - (B / A) ** 2)
const t = (phi: number) => {
  const s = E * Math.sin(phi)
  return Math.tan(Math.PI / 4 - phi / 2) / ((1 - s) / (1 + s)) ** (E / 2)
}

// The column and row in the whole grid. The formulas are 15-9 and 21-34 in Snyder, Map
// Projections: A Working Manual.
export function toGrid(lat: number, lon: number) {
  const m = Math.cos(TRUE_AT) / Math.sqrt(1 - (E * Math.sin(TRUE_AT)) ** 2)
  const rho = (A * m * t(lat * RAD)) / t(TRUE_AT)
  return {
    column: rho * Math.sin(lon * RAD),
    row: rho * Math.cos(lon * RAD) - ROW_OFFSET,
  }
}

// The part of the grid that we show: the Netherlands with some room around it. The lines in
// outline.ts were made for it.
export const MAP = { left: 214, top: 221, width: 320, height: 390 }

// Where a place is on the map, in kilometres from its corner, or null outside it.
export function onMap(lat: number, lon: number) {
  const { column, row } = toGrid(lat, lon)
  const x = column - MAP.left
  const y = row - MAP.top
  const inside = x >= 0 && y >= 0 && x < MAP.width && y < MAP.height
  return inside ? { x, y } : null
}
