import { Globe } from 'lucide-react'
import { useId } from 'react'

import { commonMessages } from '@/i18n/common'
import { isLocale, LOCALES, useLocale, useT } from '@/i18n'
import { cn } from '@/lib/cn'

/** Compact language picker; signed-in users also get the choice saved to their account. */
export function LanguageSelect({ className }: { className?: string }) {
  const { locale, setLocale } = useLocale()
  const t = useT(commonMessages)
  const id = useId()
  return (
    <div className={cn('relative inline-flex items-center', className)}>
      <label htmlFor={id} className="sr-only">
        {t('language.choose')}
      </label>
      <Globe className="pointer-events-none absolute start-2.5 h-4 w-4 text-muted" aria-hidden="true" />
      <select
        id={id}
        value={locale}
        onChange={(e) => {
          if (isLocale(e.target.value)) setLocale(e.target.value)
        }}
        className="h-9 appearance-none rounded-lg border border-line-strong bg-canvas/60 ps-8 pe-3 text-sm text-ink transition-colors hover:border-cyan/60 focus:border-cyan focus:ring-2 focus:ring-cyan/40 focus:outline-none"
      >
        {LOCALES.map((l) => (
          <option key={l.code} value={l.code} lang={l.intl}>
            {l.label}
          </option>
        ))}
      </select>
    </div>
  )
}
