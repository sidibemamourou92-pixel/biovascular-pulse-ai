import { useMutation } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useState } from 'react'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { useT } from '@/i18n'
import { localizedPlan } from '@/i18n/plans'
import { errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { formatPrice } from '@/lib/format'
import type { Plan } from '@/types/api'

import { goTo, priceFor, startCheckout, type Interval } from '../api'
import { billingMessages } from '../i18n'

/**
 * Plans that can be bought online, with a monthly/yearly switch. Choosing one opens the payment
 * provider's checkout; nothing changes here until the provider confirms the payment.
 */
export function PlanChooser({
  plans,
  currentCode,
  organizationId,
  seats,
}: {
  plans: Plan[]
  currentCode: string
  organizationId?: string
  /** Seats to buy, for per-seat plans. */
  seats?: number
}) {
  const t = useT(billingMessages)
  const yearlyAvailable = plans.some((p) => p.purchasable?.includes('YEAR'))
  const [interval, setInterval] = useState<Interval>('MONTH')
  const checkout = useMutation({
    mutationFn: (plan: Plan) =>
      startCheckout({ plan_code: plan.code, interval, organization_id: organizationId, seats }),
    onSuccess: (data) => goTo(data.url),
  })
  const offered = plans.filter((p) => p.purchasable?.includes(interval))
  const per = interval === 'MONTH' ? t('chooser.perMonth') : t('chooser.perYear')

  return (
    <div className="space-y-4">
      {yearlyAvailable && (
        <div role="group" aria-label={t('chooser.interval')} className="flex w-fit rounded-lg border border-line p-0.5">
          {(['MONTH', 'YEAR'] as const).map((i) => (
            <button
              key={i}
              type="button"
              aria-pressed={interval === i}
              onClick={() => setInterval(i)}
              className={cn(
                'rounded-md px-3 py-1 text-xs font-medium',
                interval === i ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
              )}
            >
              {i === 'MONTH' ? t('chooser.monthly') : t('chooser.yearly')}
            </button>
          ))}
        </div>
      )}
      {offered.length === 0 ? (
        <p className="text-sm text-muted">{t('chooser.none')}</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {offered.map((plan) => {
            const text = localizedPlan(plan)
            const cents = priceFor(plan, interval) ?? 0
            const perSeat = plan.limits.seat_based === true
            const total = perSeat && seats ? cents * seats : null
            const current = plan.code === currentCode
            return (
              <li key={plan.id} className="flex flex-col rounded-xl border border-line bg-canvas/40 p-4">
                <p className="font-display text-lg font-semibold">{text.name}</p>
                <p className="mt-1 text-sm text-muted">{text.description}</p>
                <p className="mt-3 text-xl font-semibold tabular-nums">
                  {formatPrice(cents, plan.currency)}
                  <span className="ms-1 text-sm font-normal text-muted">
                    {perSeat ? `${t('chooser.perSeat')} ` : ''}
                    {per}
                  </span>
                </p>
                {total !== null && (
                  <p className="text-xs text-muted tabular-nums">
                    {t('chooser.seatsTotal', { seats: seats ?? 0, total: formatPrice(total, plan.currency), interval: per })}
                  </p>
                )}
                <ul className="mt-3 flex-1 space-y-1.5 text-sm">
                  {text.features.map((f) => (
                    <li key={f} className="flex gap-2 text-ink/90">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-cyan" aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  className="mt-4"
                  disabled={current}
                  loading={checkout.isPending && checkout.variables?.code === plan.code}
                  onClick={() => checkout.mutate(plan)}
                >
                  {current ? t('chooser.current') : t('chooser.choose', { plan: text.name })}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      {checkout.isError && <Alert tone="danger">{errorMessage(checkout.error)}</Alert>}
      <p className="text-xs text-muted">{t('chooser.secure')}</p>
    </div>
  )
}
