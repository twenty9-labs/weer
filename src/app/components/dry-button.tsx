import { BellIcon, BellRingIcon } from 'lucide-react'
import { useState } from 'react'

import { lookForDry } from '../../shared/dry'
import type { Step } from '../../shared/rain'
import {
  askDryNotice,
  isRefused,
  noticesAre,
  type Problem,
  stopDryNotice,
  useDryNotice,
} from '../lib/dry-notice'
import { useTexts } from '../lib/language'
import { dryTexts } from '../lib/texts'
import { Button } from './ui/button'

// While it rains: one notice when it is dry, and then no more. In dry weather it only says that this
// exists, or nobody would know.
export function DryButton({
  name,
  at,
  steps,
  now,
}: {
  name: string
  at: { x: number; y: number }
  steps: Step[] // upcoming
  now: number
}) {
  const t = useTexts(dryTexts)
  const asked = useDryNotice()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem>()
  const found = lookForDry(steps, now)
  const possible = noticesAre()

  const refused = asked && isRefused(asked)
  const wrong = refused ? t.notDelivered(asked.status ?? 0) : undefined

  if (asked && !refused)
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex items-center gap-2">
          <BellRingIcon className="text-rain size-4 shrink-0" />
          {asked.name ? t.comesFor(asked.name) : t.comes}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={async () => setProblem(await stopDryNotice())}
        >
          {t.stop}
        </Button>
        {problem && (
          <p role="alert" className="text-muted-foreground text-sm">
            {t[problem]}
          </p>
        )}
      </div>
    )
  if (possible === 'impossible') return null
  if (found.dry)
    return (
      <p
        role={wrong && 'alert'}
        className="text-muted-foreground flex items-center gap-2 text-sm"
      >
        <BellIcon className="size-4 shrink-0" />
        {wrong ?? t.whenItRains}
      </p>
    )
  const ask = async () => {
    setBusy(true)
    const question = {
      name: name.split(',')[0].slice(0, 100),
      x: Math.floor(at.x),
      y: Math.floor(at.y),
      look: found.look,
    }
    setProblem(await askDryNotice(question))
    setBusy(false)
  }
  return (
    <div className="space-y-2">
      <Button variant="outline" disabled={busy} onClick={ask}>
        <BellIcon />
        {t.ask}
      </Button>
      {(problem || wrong) && (
        <p role="alert" className="text-muted-foreground text-sm">
          {problem ? t[problem] : wrong}
        </p>
      )}
    </div>
  )
}
