import { useState } from 'react'

import {
  askTestNotice,
  isRefused,
  noticesAre,
  type Problem,
  stopTestNotice,
  useTestNotice,
} from '../lib/dry-notice'
import { useTexts } from '../lib/language'
import { dryTexts } from '../lib/texts'
import { Button } from './ui/button'

// One real notice after a minute, to see whether it arrives when the app is closed.
export function TestNotice() {
  const t = useTexts(dryTexts)
  const asked = useTestNotice()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem>()
  if (noticesAre() === 'impossible') return null

  const waiting = asked !== null && asked.status === undefined
  const refused = asked !== null && isRefused(asked)
  const tap = async () => {
    setBusy(true)
    setProblem(await (waiting ? stopTestNotice() : askTestNotice()))
    setBusy(false)
  }
  const said = () => {
    if (problem) return t[problem]
    if (refused) return t.notDelivered(asked.status ?? 0)
    if (asked) return waiting ? t.testComes : t.testSent
  }
  const text = said()
  return (
    <div className="max-w-64 space-y-2 border-t pt-4">
      <Button variant="outline" size="sm" disabled={busy} onClick={tap}>
        {waiting ? t.stopTest : t.test}
      </Button>
      {text && <p role="status">{text}</p>}
      {asked && !refused && !problem && (
        <p className="text-muted-foreground text-xs">{t.testHelp}</p>
      )}
    </div>
  )
}
