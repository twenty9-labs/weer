import { useEffect, useRef, useSyncExternalStore } from 'react'

import { COLOURS, coloured, type Theme } from '../../shared/colours'
import { MAP } from '../../shared/projection'
import { useTexts } from '../lib/language'
import { NEIGHBOURS, PROVINCES } from '../lib/outline'
import { rainTexts } from '../lib/texts'

const BOX = `0 0 ${MAP.width} ${MAP.height}`

// Which of the two the page shows. preferences.ts puts a class on <html>.
const useTheme = () =>
  useSyncExternalStore<Theme>(
    (listener) => {
      const observer = new MutationObserver(listener)
      observer.observe(document.documentElement, { attributeFilter: ['class'] })
      return () => observer.disconnect()
    },
    () =>
      document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  )

function RainLayer({ cells, theme }: { cells: Uint16Array; theme: Theme }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const picture = new ImageData(coloured(cells, theme), MAP.width)
    canvas.current?.getContext('2d')?.putImageData(picture, 0, 0)
  }, [cells, theme])
  return (
    <canvas
      ref={canvas}
      width={MAP.width}
      height={MAP.height}
      className="absolute inset-0 size-full"
    />
  )
}

// Our own lines with the rain over them, so nobody else sees who looks at the map.
export function RainMap({
  cells,
  at,
}: {
  cells?: Uint16Array // nothing as long as there is no forecast
  at?: { x: number; y: number } | null
}) {
  const t = useTexts(rainTexts)
  const theme = useTheme()
  return (
    <figure className="relative">
      <div
        role="img"
        aria-label={t.map}
        className="bg-muted relative w-full overflow-hidden lg:rounded-3xl"
        style={{ aspectRatio: `${MAP.width} / ${MAP.height}` }}
      >
        <svg aria-hidden="true" viewBox={BOX} className="absolute inset-0">
          <path d={NEIGHBOURS} className="fill-foreground/5" />
          <path d={PROVINCES} className="fill-card" />
        </svg>
        {cells && <RainLayer cells={cells} theme={theme} />}
        <svg aria-hidden="true" viewBox={BOX} className="absolute inset-0">
          <path
            d={PROVINCES}
            className="stroke-foreground/35 fill-none"
            strokeWidth={0.6}
            strokeLinejoin="round"
          />
          {at && (
            <circle
              cx={at.x}
              cy={at.y}
              r={4}
              className="fill-foreground stroke-background"
              strokeWidth={1.5}
            />
          )}
        </svg>
      </div>
      <figcaption className="bg-background/80 absolute bottom-3 left-3 flex items-center gap-2 rounded-full px-3 py-1 text-xs">
        {t.little}
        <span className="flex overflow-hidden rounded-full">
          {COLOURS[theme].map((colour) => (
            <span
              key={colour}
              className="h-2 w-5"
              style={{ background: `#${colour.toString(16).padStart(6, '0')}` }}
            />
          ))}
        </span>
        {t.much}
      </figcaption>
    </figure>
  )
}
