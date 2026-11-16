import type { HTMLAttributes } from 'react'

import { cn } from '@/lib/cn'

export type BadgeTone = 'neutral' | 'cyan' | 'green' | 'warning' | 'danger'

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-raised text-muted border-line-strong',
  cyan: 'bg-cyan/10 text-cyan border-cyan/30',
  green: 'bg-green/10 text-green border-green/30',
  warning: 'bg-warning/10 text-warning border-warning/30',
  danger: 'bg-danger/10 text-danger border-danger/30',
}

export function Badge({ tone = 'neutral', className, ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}
