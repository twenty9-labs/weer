import { UserRoundIcon } from 'lucide-react'

import { isTestAsked } from '../lib/dry-notice'
import { useTexts } from '../lib/language'
import { setPreference, usePreference } from '../lib/preferences'
import { siteTexts } from '../lib/texts'
import { TestNotice } from './test-notice'
import { Avatar, AvatarFallback } from './ui/avatar'
import { Button } from './ui/button'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'

// Each language in its own words, so that you can find your way back.
const LANGUAGES = { nl: 'Nederlands', en: 'English' }

export function SettingsMenu() {
  const t = useTexts(siteTexts)
  const language = usePreference('language')
  const theme = usePreference('theme')
  // It opens by itself when someone comes back from a test, to tell how that went.
  return (
    <Popover defaultOpen={isTestAsked()}>
      <PopoverTrigger
        aria-label={t.settings}
        className="focus-visible:ring-ring cursor-pointer rounded-full outline-none focus-visible:ring-3"
      >
        <Avatar size="lg">
          <AvatarFallback>
            <UserRoundIcon className="size-5" />
          </AvatarFallback>
        </Avatar>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto min-w-60">
        <div className="space-y-1">
          <fieldset aria-label="Taal / Language" className="flex gap-1">
            {(['nl', 'en'] as const).map((code) => (
              <Button
                key={code}
                lang={code}
                variant={code === language ? 'secondary' : 'ghost'}
                aria-pressed={code === language}
                onClick={() => setPreference('language', code)}
              >
                {LANGUAGES[code]}
              </Button>
            ))}
          </fieldset>
          <fieldset aria-label={t.theme} className="flex gap-1">
            {(['light', 'dark', 'device'] as const).map((one) => (
              <Button
                key={one}
                variant={one === theme ? 'secondary' : 'ghost'}
                aria-pressed={one === theme}
                onClick={() => setPreference('theme', one)}
              >
                {t[one]}
              </Button>
            ))}
          </fieldset>
        </div>
        <TestNotice />
        <p className="text-muted-foreground max-w-64 border-t pt-4 text-xs">
          {t.sources}
        </p>
      </PopoverContent>
    </Popover>
  )
}
