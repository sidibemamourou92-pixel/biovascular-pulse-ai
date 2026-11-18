import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { cn } from '@/lib/cn'

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span role={label ? 'status' : undefined} className="inline-flex items-center gap-2">
      <svg className={cn('h-5 w-5 animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {label && <span className="text-sm text-muted">{label}</span>}
    </span>
  )
}

export function PageLoader({ label }: { label?: string }) {
  const t = useT(commonMessages)
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-cyan">
      <Spinner label={label ?? t('ui.loading')} />
    </div>
  )
}
