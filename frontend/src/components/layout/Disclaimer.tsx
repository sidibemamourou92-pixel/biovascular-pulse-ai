import { ShieldAlert } from 'lucide-react'

import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { translate } from '@/i18n/core'
import { cn } from '@/lib/cn'

/** The medical disclaimer in the current interface language. */
export function disclaimerText(): string {
  return translate(commonMessages, 'disclaimer.text')
}

export function Disclaimer({ className, compact = false }: { className?: string; compact?: boolean }) {
  const t = useT(commonMessages)
  return (
    <aside
      aria-label={t('disclaimer.label')}
      className={cn(
        'flex gap-3 rounded-xl border border-warning/25 bg-warning/5 text-sm leading-relaxed text-muted',
        compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5',
        className,
      )}
    >
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
      <p>
        <span className="font-semibold text-ink">{t('disclaimer.lead')} </span>
        {t('disclaimer.text')}
      </p>
    </aside>
  )
}
