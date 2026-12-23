import { readImages } from './hdf5'
import { GRID, MAP } from './projection'

export type Forecast = {
  made: number // seconds
  steps: { at: number; cells: Uint16Array }[] // every five minutes; the cells of MAP, row by row
}

export const STEP = 5 * 60
const NO_DATA = 65_534 // and 65535, for outside the radar

// The cells are hundredths of a millimetre per five minutes. This makes millimetres per hour.
export const perHour = (cell: number) => Math.round(cell * 12) / 100

// The files are called RAD_NL25_RAC_FM_202612231055.h5, after the moment they were made, in UTC.
export function madeAt(name: string) {
  const found = /_(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)\.h5$/.exec(name)
  if (!found) throw new Error(`no time in the name ${name}`)
  const [year, month, day, hour, minute] = found.slice(1).map(Number)
  return Date.UTC(year, month - 1, day, hour, minute) / 1000
}

// Reads a file of the dataset radar_forecast 2.0: the first image is the moment it was made, and
// every next one is five minutes later.
export async function readForecast(
  file: ArrayBuffer,
  made: number,
): Promise<Forecast> {
  const images = await readImages(file, GRID.height, GRID.width)
  if (!images.length) throw new Error('no images in the forecast')
  return {
    made,
    steps: images.map((image, i) => ({
      at: made + i * STEP,
      cells: cropped(image),
    })),
  }
}

export function cropped(image: Uint16Array) {
  const cells = new Uint16Array(MAP.width * MAP.height)
  for (let y = 0; y < MAP.height; y++) {
    const from = (MAP.top + y) * GRID.width + MAP.left
    cells.set(image.subarray(from, from + MAP.width), y * MAP.width)
  }
  return cells.map((cell) => (cell >= NO_DATA ? 0 : cell))
}

export const rainAt = (
  { steps }: Forecast,
  { x, y }: { x: number; y: number },
) =>
  steps.map(({ cells }) =>
    perHour(cells[Math.floor(y) * MAP.width + Math.floor(x)]),
  )
