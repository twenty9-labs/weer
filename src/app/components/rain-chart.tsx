import { cn } from 'cn'
import type { CSSProperties } from 'react'
import { HEAVY, heightOf, MODERATE, type Step, WET } from '../../shared/rain'
import { clock, formatNumber, useTexts } from '../lib/language'
import { rainTexts } from '../lib/texts'

// A bar for every five minutes. The slider over them chooses the moment, for the map as well.
export function RainChart({
  steps,
  chosen,
  onChoose,
}: {
  steps: Step[]
  chosen: number // which of the steps
  onChoose: (index: number) => void
}) {
  const t = useTexts(rainTexts)
  const { at, rain } = steps[chosen]
  const amount = rain < WET ? t.none : t.perHour(formatNumber(rain))
  const moment = chosen === 0 ? t.now : clock(at)
  return (
    <div className="space-y-3">
      <p className="flex justify-between text-lg tabular-nums">
        <span className="font-medium">{moment}</span>
        <span className="text-muted-foreground">{amount}</span>
      </p>
      <div className="relative mr-13 h-48 lg:h-[50dvh]">
        {(
          [
            [MODERATE, t.middle],
            [HEAVY, t.much],
          ] as const
        ).map(([from, name]) => (
          <div
            key={from}
            className="absolute inset-x-0 border-t border-dashed"
            style={{ bottom: `${heightOf(from) * 100}%` }}
          >
            <span className="text-muted-foreground absolute left-full -translate-y-1/2 pl-2 text-xs">
              {name}
            </span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-stretch border-b">
          {steps.map((step, i) => (
            <div
              key={step.at}
              className={cn(
                'flex flex-1 items-end rounded-t-sm px-px',
                i === chosen && 'bg-foreground/10',
              )}
            >
              <div
                className="bg-rain w-full rounded-t-[4px]"
                style={{
                  height: `${step.rain < WET ? 0 : heightOf(step.rain) * 100}%`,
                }}
              />
            </div>
          ))}
        </div>
        <input
          type="range"
          aria-label={t.time}
          aria-valuetext={`${moment}, ${amount}`}
          min={0}
          max={steps.length - 1}
          value={chosen}
          onChange={(event) => onChoose(event.currentTarget.valueAsNumber)}
          className="rain-slider focus-visible:ring-ring absolute inset-0 size-full cursor-pointer rounded-md outline-none focus-visible:ring-2"
          style={{ '--steps': steps.length } as CSSProperties}
        />
      </div>
      <Hours steps={steps} />
    </div>
  )
}

// A time under every sixth bar: half an hour.
function Hours({ steps }: { steps: Step[] }) {
  return (
    <div className="text-muted-foreground relative mr-13 h-4 text-xs tabular-nums">
      {steps.map(
        ({ at }, i) =>
          i % 6 === 0 &&
          i < steps.length - 2 && (
            <span
              key={at}
              className="absolute"
              style={{ left: `${(i / steps.length) * 100}%` }}
            >
              {clock(at)}
            </span>
          ),
      )}
    </div>
  )
}
