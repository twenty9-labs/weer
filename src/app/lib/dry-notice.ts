import { useEffect, useSyncExternalStore } from 'react'
import * as z from 'zod/mini'

import { preference } from './preferences'

// What this device waits for: one notice when it is dry, and one test. The server forgets a notice
// when it is sent, so whether it is still to come is asked there.
const noticeSchema = z.object({ id: z.string(), name: z.string() })
type AskedNotice = z.infer<typeof noticeSchema> & {
  status?: number // what the push service answered, when it is over; 0 without an answer
}
export const isRefused = ({ status }: AskedNotice) =>
  status !== undefined && (status < 200 || status >= 300)

function keptNotice(key: string) {
  function read(): AskedNotice | null {
    try {
      const found = noticeSchema.safeParse(
        JSON.parse(localStorage.getItem(key) ?? 'null'),
      )
      return found.success ? found.data : null
    } catch {
      return null
    }
  }
  let current = read()
  const listeners = new Set<() => void>()
  // One that is over is only told about until the app closes.
  function set(notice: AskedNotice | null) {
    current = notice
    if (notice && notice.status === undefined)
      localStorage.setItem(key, JSON.stringify(notice))
    else localStorage.removeItem(key)
    for (const listener of listeners) listener()
  }
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }
  async function refresh() {
    const asked = current
    if (!asked || asked.status !== undefined || document.hidden) return
    const res = await fetch(`/api/dry/${asked.id}`).catch(() => null)
    if (!res?.ok) return // no connection: it may still come
    const { waiting, status } = (await res.json()) as {
      waiting: boolean
      status?: number
    }
    if (waiting || current !== asked) return
    set(status === undefined ? null : { ...asked, status })
    // This address does not exist any more, so the next question needs a new one.
    if (status === 404 || status === 410) await unsubscribe()
  }
  return { get: () => current, set, subscribe, refresh }
}
type Kept = ReturnType<typeof keptNotice>

const dry = keptNotice('weer-dry')
const test = keptNotice('weer-test')

function useKept({ get, subscribe, refresh }: Kept, every?: number) {
  useEffect(() => {
    refresh()
    const timer = every ? setInterval(refresh, every) : undefined
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [refresh, every])
  return useSyncExternalStore(subscribe, get)
}
export const useDryNotice = () => useKept(dry)
export const useTestNotice = () => useKept(test, 10_000)
export const isTestAsked = () => test.get() !== null

// An iPhone only gives notices to an app on the home screen. Only Safari there has `standalone`.
export function noticesAre(): 'possible' | 'after installing' | 'impossible' {
  if ('PushManager' in globalThis && 'Notification' in globalThis)
    return 'possible'
  const { standalone } = navigator as { standalone?: boolean }
  return standalone === false ? 'after installing' : 'impossible'
}

type Question = { name: string; x: number; y: number; look: number }
export type Problem = 'denied' | 'failed' | 'refused' | 'brave' | 'install'

export const askDryNotice = (question: Question) =>
  askFor(dry, question, question.name)
export const askTestNotice = () => askFor(test, { test: true }, '')

// Has to start with the permission: a browser only asks for that right after a tap.
async function askFor(
  kept: Kept,
  question: Question | { test: true },
  name: string,
): Promise<Problem | undefined> {
  if (noticesAre() !== 'possible') return 'install'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'denied'
  try {
    kept.set({ id: await ask(question), name })
  } catch (error) {
    console.warn(error)
    if (!(error instanceof DOMException)) return 'failed'
    // Brave refuses every subscription until someone turns that on.
    return 'brave' in navigator ? 'brave' : 'refused'
  }
}

// One after the other: in a new browser two at the same time each get their own address, and only
// one of those works.
let subscribing: Promise<unknown> = Promise.resolve()
function subscribe(key: string) {
  const next = subscribing.then(async () => {
    const { pushManager } = await navigator.serviceWorker.ready
    return pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    })
  })
  subscribing = next.catch(() => {})
  return next
}

async function ask(question: object) {
  const { key } = await answer<{ key: string }>(await fetch('/api/dry'))
  const subscription = await subscribe(key)
  const res = await fetch('/api/dry', {
    method: 'POST',
    body: JSON.stringify({
      ...question,
      subscription,
      language: preference('language'),
    }),
  })
  return (await answer<{ id: string }>(res)).id
}

async function unsubscribe() {
  try {
    const { pushManager } = await navigator.serviceWorker.ready
    await (await pushManager.getSubscription())?.unsubscribe()
  } catch (error) {
    console.warn(error)
  }
}

async function answer<T>(res: Response) {
  if (!res.ok) throw new Error(`/api/dry: ${res.status}`)
  return (await res.json()) as T
}

async function stop(kept: Kept): Promise<Problem | undefined> {
  const res = await fetch(`/api/dry/${kept.get()?.id}`, {
    method: 'DELETE',
  }).catch(() => null)
  if (!res?.ok) return 'failed'
  kept.set(null)
}
export const stopDryNotice = () => stop(dry)
export const stopTestNotice = () => stop(test)
