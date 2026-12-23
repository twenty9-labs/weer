import { PauseIcon, PlayIcon } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'

import { rainAt } from '../shared/forecast'
import { onMap } from '../shared/projection'
import { type Step, upcoming, type Verdict, verdictOf } from '../shared/rain'
import { DryButton } from './components/dry-button'
import { PlacePicker } from './components/place-picker'
import { RainChart } from './components/rain-chart'
import { RainMap } from './components/rain-map'
import { SettingsMenu } from './components/settings-menu'
import { TextSkeleton } from './components/skeletons'
import { Alert, AlertDescription } from './components/ui/alert'
import { Button } from './components/ui/button'
import { clock, useTexts } from './lib/language'
import { type Place, usePlaces } from './lib/places'
import { rainTexts, siteTexts } from './lib/texts'
import { isOutdated, type State, useForecast } from './lib/use-forecast'

export function Page() {
  const t = useTexts(siteTexts)
  const places = usePlaces()
  return (
    <div className="mx-auto min-h-dvh max-w-7xl px-5 pb-5">
      <header className="flex items-center gap-3 py-3">
        <h1 className="font-heading text-xl font-semibold max-sm:sr-only">
          {t.name}
        </h1>
        <div className="h-10 min-w-0 flex-1">
          <PlacePicker places={places} />
        </div>
        <SettingsMenu />
      </header>
      <Forecasted place={places[0]} />
    </div>
  )
}

function Forecasted({ place }: { place: Place | undefined }) {
  const state = useForecast()
  const data = 'data' in state ? state.data : undefined
  const at = place && onMap(place.lat, place.lon)
  const rain = data && at ? rainAt(data, at) : undefined
  const all = data?.steps.map((step, index) => ({
    at: step.at,
    index,
    rain: rain?.[index] ?? 0,
  }))
  const steps = all && 'now' in state ? upcoming(all, state.now) : []
  // The moment that someone chose, in seconds. Without one it is now, also when time goes on.
  const [chosen, setChosen] = useState<number>()
  const found = steps.findIndex((step) => step.at === chosen)
  const index = Math.max(found, 0)
  const choose = (i: number) => setChosen(i > 0 ? steps[i]?.at : undefined)
  const [playing, setPlaying] = usePlaying(index, steps.length, choose)
  const shown = steps[index]
  return (
    <main className="rain-page grid items-start gap-x-8 gap-y-5 pt-2 lg:pt-0">
      <div className="min-w-0 space-y-5 lg:pt-5">
        {data && shown && isOutdated(state) && <Outdated made={data.made} />}
        <Answer state={state} steps={steps} place={place} inside={!!at} />
        {place && at && rain && shown && 'now' in state && (
          <DryButton name={place.name} at={at} steps={steps} now={state.now} />
        )}
        {rain && shown && (
          <RainChart
            steps={steps}
            chosen={index}
            onChoose={(i) => {
              setPlaying(false)
              choose(i)
            }}
          />
        )}
      </div>
      <div className="relative max-lg:-mx-5">
        <RainMap cells={shown && data?.steps[shown.index].cells} at={at} />
        {steps.length > 1 && (
          <PlayButton
            playing={playing}
            time={clock(shown.at)}
            onClick={() => setPlaying(!playing)}
          />
        )}
      </div>
    </main>
  )
}

// Goes to the next step a few times per second, and starts over after the last one.
function usePlaying(
  index: number,
  count: number,
  choose: (index: number) => void,
) {
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing || count < 2) return
    const last = index === count - 1
    const timer = setTimeout(
      () => choose(last ? 0 : index + 1),
      last ? 1200 : 250,
    )
    return () => clearTimeout(timer)
  }, [playing, index, count, choose])
  return [playing, setPlaying] as const
}

function PlayButton({
  playing,
  time,
  onClick,
}: {
  playing: boolean
  time: string
  onClick: () => void
}) {
  const t = useTexts(rainTexts)
  return (
    <div className="absolute top-3 left-3 flex items-center gap-2">
      <Button
        size="icon-lg"
        aria-label={playing ? t.pause : t.play}
        onClick={onClick}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </Button>
      <span className="bg-background/80 rounded-full px-3 py-1 text-sm font-medium tabular-nums">
        {time}
      </span>
    </div>
  )
}

function Outdated({ made }: { made: number }) {
  const t = useTexts(rainTexts)
  return (
    <Alert variant="destructive">
      <AlertDescription>{t.outdated(clock(made))}</AlertDescription>
    </Alert>
  )
}

// The answer to the question that people come with, in one line and one sentence.
function Answer({
  state,
  steps,
  place,
  inside,
}: {
  state: State
  steps: Step[] // upcoming, for this place
  place: Place | undefined
  inside: boolean // whether the place is on the map
}) {
  const t = useTexts(rainTexts)
  if (state.is === 'loading')
    return (
      <Sentence title={<TextSkeleton className="w-52" />}>
        <TextSkeleton className="w-40" />
      </Sentence>
    )
  if (!('data' in state && steps.length))
    return <Sentence title={t.failed}>{t.failedText}</Sentence>
  if (!place) return <Sentence title={t.choose}>{t.chooseText}</Sentence>
  if (!inside) return <Sentence title={t.outside}>{t.outsideText}</Sentence>
  return <VerdictSentence verdict={verdictOf(steps, state.now)} />
}

function VerdictSentence({ verdict }: { verdict: Verdict }) {
  const t = useTexts(rainTexts)
  switch (verdict.is) {
    case 'dry':
      return (
        <Sentence title={t.dry}>{t.dryText(clock(verdict.until))}</Sentence>
      )
    case 'starts':
      return (
        <Sentence title={t.starts(verdict.minutes)}>
          {t.from(t[verdict.strength], clock(verdict.at))}
        </Sentence>
      )
    case 'stops':
      return (
        <Sentence title={t.stops(verdict.minutes)}>
          {verdict.again
            ? t.untilAgain(
                t[verdict.strength],
                clock(verdict.at),
                clock(verdict.again),
              )
            : t.until(t[verdict.strength], clock(verdict.at))}
        </Sentence>
      )
    case 'stays':
      return (
        <Sentence title={t.stays}>
          {t.until(t[verdict.strength], clock(verdict.until))}
        </Sentence>
      )
  }
}

const Sentence = ({
  title,
  children,
}: {
  title: ReactNode
  children: ReactNode
}) => (
  <div role="status" className="space-y-1">
    <h2 className="font-heading text-3xl font-semibold text-balance lg:text-4xl">
      {title}
    </h2>
    <p className="text-muted-foreground">{children}</p>
  </div>
)
