import { ShieldAlert } from 'lucide-react'

import { cn } from '@/lib/cn'

export const DISCLAIMER_TEXT =
  'BioVascular Pulse AI is a wellness and research-oriented platform. It is not a medical device, ' +
  'does not provide a diagnosis, and does not replace professional medical assessment.'

export function Disclaimer({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <aside
      aria-label="Medical disclaimer"
      className={cn(
        'flex gap-3 rounded-xl border border-warning/25 bg-warning/5 text-sm leading-relaxed text-muted',
        compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5',
        className,
      )}
    >
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
      <p>
        <span className="font-semibold text-ink">Not a diagnostic tool. </span>
        {DISCLAIMER_TEXT}
      </p>
    </aside>
  )
}
