import { useEffect, useState } from 'react'

import { type Forecast, madeAt, readForecast } from '../../shared/forecast'

// What was there stays when the connection is lost, and is then outdated.
export type State =
  | { is: 'loading' }
  | { is: 'failed' }
  | { is: 'ready' | 'outdated'; data: Forecast; now: number }

const EVERY = 60_000

// The file of last time does not have to be read again.
let last: { tag: string; data: Forecast } | undefined

async function ask(signal: AbortSignal) {
  const res = await fetch('/api/forecast', { signal })
  if (!res.ok) throw new Error(`/api/forecast: ${res.status}`)
  // The name of the file. Cloudflare may put W/ before it.
  const tag = /"(.+)"/.exec(res.headers.get('ETag') ?? '')?.[1] ?? ''
  if (last?.tag === tag) return last.data
  const data = await readForecast(await res.arrayBuffer(), madeAt(tag))
  last = { tag, data }
  return data
}

// Also when our server answers, but has nothing new from the KNMI. Usually a forecast is replaced
// after seven or eight minutes.
const OLD = 20 * 60
export const isOutdated = (state: State) =>
  state.is === 'outdated' ||
  (state.is === 'ready' && state.now - state.data.made > OLD)

export const afterFailure = (before: State, now: number): State =>
  'data' in before ? { ...before, is: 'outdated', now } : { is: 'failed' }

// Asks again every minute, and when someone comes back to the page. Not while nobody looks.
export function useForecast() {
  const [state, setState] = useState<State>({ is: 'loading' })
  useEffect(() => {
    let stop = new AbortController()
    const refresh = async () => {
      if (document.hidden) return
      stop.abort()
      stop = new AbortController()
      const { signal } = stop
      const timeout = AbortSignal.timeout(45_000) // the server may wait for the KNMI first
      try {
        const data = await ask(AbortSignal.any([signal, timeout]))
        if (!signal.aborted)
          setState({ is: 'ready', data, now: Date.now() / 1000 })
      } catch (error) {
        if (signal.aborted) return
        console.warn(error)
        setState((before) => afterFailure(before, Date.now() / 1000))
      }
    }
    refresh()
    const timer = setInterval(refresh, EVERY)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      stop.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return state
}
