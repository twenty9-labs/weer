import { useEffect, useSyncExternalStore } from 'react'
import * as z from 'zod/mini'

import { preference } from './preferences'

// The one notice that this device waits for. The server forgets it when it is sent, so whether it
// is still to come is asked there.
const noticeSchema = z.object({ id: z.string(), name: z.string() })
export type DryNotice = z.infer<typeof noticeSchema>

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
function set(notice: DryNotice | null) {
  current = notice
  if (notice) localStorage.setItem(KEY, JSON.stringify(notice))
  else localStorage.removeItem(KEY)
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
  if (!asked || document.hidden) return
  const res = await fetch(`/api/dry/${asked.id}`).catch(() => null)
  if (!res?.ok) return // no connection: it may still come
  const { waiting } = (await res.json()) as { waiting: boolean }
  if (!waiting && current === asked) set(null)
}

export function useDryNotice() {
  useEffect(() => {
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [])
  return useSyncExternalStore(subscribe, () => current)
}

// An iPhone only gives notices to an app on the home screen. Only Safari there has `standalone`.
export function noticesAre(): 'possible' | 'after installing' | 'impossible' {
  if ('PushManager' in globalThis && 'Notification' in globalThis)
    return 'possible'
  const { standalone } = navigator as { standalone?: boolean }
  return standalone === false ? 'after installing' : 'impossible'
}

type Question = { name: string; x: number; y: number; look: number }

// Has to start with the permission: a browser only asks for that right after a tap.
export async function askDryNotice(question: Question) {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'denied'
  try {
    set({ id: await ask(question), name: question.name })
    return 'asked'
  } catch (error) {
    console.warn(error)
    // Brave refuses every subscription until someone turns that on.
    const refused = error instanceof DOMException && 'brave' in navigator
    return refused ? 'brave' : 'failed'
  }
}

async function ask(question: Question) {
  const { key } = await answer<{ key: string }>(await fetch('/api/dry'))
  const { pushManager } = await navigator.serviceWorker.ready
  const subscription = await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key,
  })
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

async function answer<T>(res: Response) {
  if (!res.ok) throw new Error(`/api/dry: ${res.status}`)
  return (await res.json()) as T
}

export async function stopDryNotice({ id }: DryNotice) {
  const res = await fetch(`/api/dry/${id}`, { method: 'DELETE' }).catch(
    () => null,
  )
  if (res?.ok) set(null)
}
