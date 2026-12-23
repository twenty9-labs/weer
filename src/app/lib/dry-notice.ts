import { useEffect, useSyncExternalStore } from 'react'
import * as z from 'zod/mini'

import { preference } from './preferences'

// The one notice that this device waits for. The server forgets it when it is sent, so whether it
// is still to come is asked there.
const noticeSchema = z.object({ id: z.string(), name: z.string() })
type DryNotice = z.infer<typeof noticeSchema> & {
  status?: number // what the push service answered, when it is over; 0 without an answer
}
export const isRefused = ({ status }: DryNotice) =>
  status !== undefined && (status < 200 || status >= 300)

const KEY = 'weer-dry'
function read(): DryNotice | null {
  try {
    const found = noticeSchema.safeParse(
      JSON.parse(localStorage.getItem(KEY) ?? 'null'),
    )
    return found.success ? found.data : null
  } catch {
    return null
  }
}

let current = read()
const listeners = new Set<() => void>()
// One that is over is only told about until the app closes.
function set(notice: DryNotice | null) {
  current = notice
  if (notice && notice.status === undefined)
    localStorage.setItem(KEY, JSON.stringify(notice))
  else localStorage.removeItem(KEY)
  for (const listener of listeners) listener()
}
const subscribeToNotice = (listener: () => void) => {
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

export function useDryNotice() {
  useEffect(() => {
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [])
  return useSyncExternalStore(subscribeToNotice, () => current)
}

// An iPhone only gives notices to an app on the home screen. Only Safari there has `standalone`.
export function noticesAre(): 'possible' | 'after installing' | 'impossible' {
  if ('PushManager' in globalThis && 'Notification' in globalThis)
    return 'possible'
  const { standalone } = navigator as { standalone?: boolean }
  return standalone === false ? 'after installing' : 'impossible'
}

type Question = { name: string; x: number; y: number; look: number }
export type Problem = 'denied' | 'failed' | 'refused' | 'brave' | 'install'

// Has to start with the permission: a browser only asks for that right after a tap.
export async function askDryNotice(
  question: Question,
): Promise<Problem | undefined> {
  if (noticesAre() !== 'possible') return 'install'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'denied'
  try {
    set({ id: await ask(question), name: question.name })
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

async function ask(question: Question) {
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

export async function stopDryNotice(): Promise<Problem | undefined> {
  const res = await fetch(`/api/dry/${current?.id}`, {
    method: 'DELETE',
  }).catch(() => null)
  if (!res?.ok) return 'failed'
  set(null)
}
