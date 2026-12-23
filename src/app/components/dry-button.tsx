import { BellIcon, BellRingIcon } from 'lucide-react'
import { useState } from 'react'

import { lookForDry } from '../../shared/dry'
import type { Step } from '../../shared/rain'
import {
  askDryNotice,
  noticesAre,
  stopDryNotice,
  useDryNotice,
} from '../lib/dry-notice'
import { useTexts } from '../lib/language'
import { dryTexts } from '../lib/texts'
import { Button } from './ui/button'

type Problem = 'denied' | 'failed' | 'brave' | 'install'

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

  if (asked)
    return (
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex items-center gap-2">
          <BellRingIcon className="text-rain size-4 shrink-0" />
          {asked.name ? t.comesFor(asked.name) : t.comes}
        </span>
        <Button variant="ghost" size="sm" onClick={() => stopDryNotice(asked)}>
          {t.stop}
        </Button>
      </p>
    )
  if (possible === 'impossible') return null
  if (found.dry)
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-sm">
        <BellIcon className="size-4 shrink-0" />
        {t.whenItRains}
      </p>
    )
  const ask = async () => {
    if (possible === 'after installing') return setProblem('install')
    setBusy(true)
    const question = {
      name: name.split(',')[0].slice(0, 100),
      x: Math.floor(at.x),
      y: Math.floor(at.y),
      look: found.look,
    }
    const result = await askDryNotice(question)
    setBusy(false)
    setProblem(result === 'asked' ? undefined : result)
  }
  return (
    <div className="space-y-2">
      <Button variant="outline" disabled={busy} onClick={ask}>
        <BellIcon />
        {t.ask}
      </Button>
      {problem && (
        <p role="alert" className="text-muted-foreground text-sm">
          {t[problem]}
        </p>
      )}
    </div>
  )
}
