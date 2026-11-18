import { CheckCircle2, Eye, FlaskConical, Hammer } from 'lucide-react'
import type { ReactNode } from 'react'

import { Badge } from '@/components/ui/Badge'
import { useT } from '@/i18n'
import { cn } from '@/lib/cn'

import { landingMessages } from './i18n'

export function Section({
  id,
  className,
  children,
  labelledBy,
}: {
  id: string
  className?: string
  children: ReactNode
  labelledBy?: string
}) {
  return (
    <section id={id} aria-labelledby={labelledBy ?? `${id}-title`} className={cn('py-20 sm:py-28', className)}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">{children}</div>
    </section>
  )
}

export function SectionHeading({
  id,
  eyebrow,
  title,
  description,
  align = 'center',
}: {
  id: string
  eyebrow: string
  title: ReactNode
  description?: ReactNode
  align?: 'center' | 'left'
}) {
  return (
    <div className={cn('max-w-3xl space-y-4', align === 'center' && 'mx-auto text-center')}>
      <p className="text-sm font-semibold tracking-wider text-cyan uppercase">{eyebrow}</p>
      <h2 id={`${id}-title`} className="font-display text-3xl font-semibold text-balance sm:text-4xl">
        {title}
      </h2>
      {description && <p className="text-lg leading-relaxed text-pretty text-muted">{description}</p>}
    </div>
  )
}

export type Availability = 'available' | 'preview' | 'in-development' | 'experimental'

/** Honest product-status labels: nothing on the site implies a capability that is not live. */
export function AvailabilityBadge({ status }: { status: Availability }) {
  const t = useT(landingMessages)
  if (status === 'available') {
    return (
      <Badge tone="green">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        {t('availability.available')}
      </Badge>
    )
  }
  if (status === 'preview') {
    return (
      <Badge tone="cyan">
        <Eye className="h-3 w-3" aria-hidden="true" />
        {t('availability.preview')}
      </Badge>
    )
  }
  if (status === 'experimental') {
    return (
      <Badge tone="warning">
        <FlaskConical className="h-3 w-3" aria-hidden="true" />
        {t('availability.experimental')}
      </Badge>
    )
  }
  return (
    <Badge tone="neutral">
      <Hammer className="h-3 w-3" aria-hidden="true" />
      {t('availability.inDevelopment')}
    </Badge>
  )
}
