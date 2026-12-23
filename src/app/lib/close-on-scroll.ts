import { type RefObject, useEffect, useRef } from 'react'

const FAR = 10 // px; less is a finger that trembles
const STILL = 150 // ms without scrolling

type Details = {
  reason: string
  event: Event
  trigger: Element | undefined
  cancel: () => void
}
type Actions = { close: () => void; unmount: () => void }
type Props<D> = {
  onOpenChange?: ((open: boolean, details: D) => void) | undefined
  actionsRef?: RefObject<Actions | null> | undefined
}

let last: { node: Node; at: number } | undefined
if (typeof window !== 'undefined') {
  // Scrolling does not bubble, but it can be caught on the way down, wherever it happens.
  const scrolled = (event: Event) => {
    last = { node: event.target as Node, at: performance.now() }
  }
  window.addEventListener('scroll', scrolled, { capture: true, passive: true })
}
const scrolling = (trigger: Element) =>
  last !== undefined &&
  performance.now() - last.at < STILL &&
  last.node.contains(trigger)

// For a card that opens on hover: scrolling takes it away, and none opens while that goes on.
// Base UI has no setting for this. What counts is how far the trigger moved, so scrolling in the
// card itself or elsewhere on the page does nothing. Gives the props for the root of the card.
export function useCloseOnScroll<D extends Details>(
  { onOpenChange, actionsRef }: Props<D>,
  isCard: (trigger: Element) => boolean = () => true,
) {
  const ownRef = useRef<Actions | null>(null)
  const actions = actionsRef ?? ownRef
  const stopWatching = useRef<() => void>(undefined)
  const retry = useRef<ReturnType<typeof setTimeout>>(undefined)

  const stop = () => {
    clearTimeout(retry.current)
    stopWatching.current?.()
    stopWatching.current = undefined
  }
  useEffect(
    () => () => {
      clearTimeout(retry.current)
      stopWatching.current?.()
    },
    [],
  )

  const watch = (trigger: Element) => {
    const start = trigger.getBoundingClientRect()
    const look = () => {
      const now = trigger.getBoundingClientRect()
      if (Math.hypot(now.x - start.x, now.y - start.y) <= FAR) return
      stop()
      actions.current?.close()
    }
    window.addEventListener('scroll', look, { capture: true, passive: true })
    stopWatching.current = () =>
      window.removeEventListener('scroll', look, { capture: true })
  }

  // The mouse may lie still on the trigger by then, so nothing else would open the card. These
  // events start the usual delay again.
  const openWhenStill = (trigger: Element, event: Event) => {
    retry.current = setTimeout(() => {
      if (scrolling(trigger)) return openWhenStill(trigger, event)
      if (!trigger.matches(':hover')) return
      const { clientX, clientY } = event as MouseEvent
      trigger.dispatchEvent(new MouseEvent('mouseenter', { clientX, clientY }))
      trigger.dispatchEvent(
        new MouseEvent('mousemove', { clientX, clientY, bubbles: true }),
      )
    }, STILL)
  }

  return {
    actionsRef: actions,
    onOpenChange(open: boolean, details: D) {
      const { trigger } = details
      stop()
      if (open && trigger && isCard(trigger)) {
        if (details.reason === 'trigger-hover' && scrolling(trigger)) {
          details.cancel()
          openWhenStill(trigger, details.event)
          return
        }
        watch(trigger)
      }
      onOpenChange?.(open, details)
    },
  }
}
