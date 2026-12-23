import { LocateFixedIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTexts } from '../lib/language'
import { choosePlace, type Place, samePlace } from '../lib/places'
import { placeTexts } from '../lib/texts'
import { Button } from './ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from './ui/combobox'

type Found =
  | { is: 'nothing asked' }
  | { is: 'searching' }
  | { is: 'failed' }
  | { is: 'found'; places: Place[] }

async function search(words: string, signal: AbortSignal) {
  const query = new URLSearchParams({ q: words })
  const res = await fetch(`/api/places?${query}`, { signal })
  if (!res.ok) throw new Error(`/api/places: ${res.status}`)
  return (await res.json()) as Place[]
}

// What the server finds for these words, a moment after the last letter.
function useFound(words: string): Found {
  const [answer, setAnswer] = useState<{ words: string; found: Found }>()
  const asked = words.trim().length > 1
  useEffect(() => {
    if (!asked) return
    const stop = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const places = await search(words, stop.signal)
        setAnswer({ words, found: { is: 'found', places } })
      } catch (error) {
        if (stop.signal.aborted) return
        console.warn(error)
        setAnswer({ words, found: { is: 'failed' } })
      }
    }, 200)
    return () => {
      clearTimeout(timer)
      stop.abort()
    }
  }, [words, asked])
  if (!asked) return { is: 'nothing asked' }
  // While the next answer is on its way, the previous one stays.
  return answer?.found ?? { is: 'searching' }
}

export function PlacePicker({ places }: { places: Place[] }) {
  const t = useTexts(placeTexts)
  const [typed, setTyped] = useState('') // empty as long as the field only shows the chosen place
  const found = useFound(typed)
  const nameOf = (place: Place) => place.name || t.here
  const empty = {
    'nothing asked': t.typeMore,
    searching: '…',
    failed: t.failed,
    found: t.nothing,
  }[found.is]
  return (
    <div className="flex gap-2">
      <Combobox
        items={found.is === 'found' ? found.places : typed ? [] : places}
        filter={null}
        autoHighlight
        value={places[0] ?? null}
        isItemEqualToValue={samePlace}
        itemToStringLabel={nameOf}
        onValueChange={(place: Place | null) => place && choosePlace(place)}
        onInputValueChange={(text, { reason }) =>
          setTyped(reason === 'input-change' ? text : '')
        }
      >
        <ComboboxInput
          aria-label={t.search}
          placeholder={t.search}
          showTrigger={false}
          onFocus={(event) => event.currentTarget.select()}
          className="h-10 min-w-0 flex-1"
        />
        <ComboboxContent>
          <ComboboxEmpty>{empty}</ComboboxEmpty>
          <ComboboxList>
            {(place: Place) => (
              <ComboboxItem
                key={`${place.name} ${place.lat} ${place.lon}`}
                value={place}
              >
                {nameOf(place)}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <HereButton />
    </div>
  )
}

// Browsers only tell where a device is on https and on localhost.
function HereButton() {
  const t = useTexts(placeTexts)
  const [is, setIs] = useState<'idle' | 'asking' | 'failed'>('idle')
  if (!(globalThis.isSecureContext && 'geolocation' in navigator)) return null
  const ask = () => {
    setIs('asking')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setIs('idle')
        choosePlace({ name: '', lat: coords.latitude, lon: coords.longitude })
      },
      () => setIs('failed'),
      { timeout: 15_000, maximumAge: 300_000 },
    )
  }
  const label = is === 'failed' ? t.hereFailed : t.useHere
  return (
    <Button
      size="icon"
      variant="outline"
      className="size-10"
      title={label}
      aria-label={label}
      disabled={is === 'asking'}
      onClick={ask}
    >
      <LocateFixedIcon className={is === 'failed' ? 'text-destructive' : ''} />
    </Button>
  )
}
