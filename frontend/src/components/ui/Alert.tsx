import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'

type AlertTone = 'info' | 'success' | 'warning' | 'danger'

const config: Record<AlertTone, { icon: typeof Info; classes: string }> = {
  info: { icon: Info, classes: 'border-cyan/30 bg-cyan/5 text-ink [&_svg]:text-cyan' },
  success: { icon: CheckCircle2, classes: 'border-green/30 bg-green/5 text-ink [&_svg]:text-green' },
  warning: { icon: AlertTriangle, classes: 'border-warning/30 bg-warning/5 text-ink [&_svg]:text-warning' },
  danger: { icon: XCircle, classes: 'border-danger/40 bg-danger/5 text-ink [&_svg]:text-danger' },
}

export function Alert({
  tone = 'info',
  title,
  children,
  className,
  action,
}: {
  tone?: AlertTone
  title?: ReactNode
  children?: ReactNode
  className?: string
  action?: ReactNode
}) {
  const { icon: Icon, classes } = config[tone]
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-xl border px-4 py-3 text-sm', classes, className)}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="leading-relaxed text-muted">{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  )
}
