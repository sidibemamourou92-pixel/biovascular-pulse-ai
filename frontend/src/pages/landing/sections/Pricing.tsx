import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Button, buttonClasses } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { formatPrice } from '@/lib/format'
import type { Plan } from '@/types/api'

import { Section, SectionHeading } from '../shared'

type Interval = 'month' | 'year'

function planCta(plan: Plan): { to: string; label: string; note?: string } {
  const online = (plan.purchasable?.length ?? 0) > 0
  const offline = 'Online payments are not enabled yet.'
  switch (plan.code) {
    case 'FREE':
      return { to: '/register', label: 'Start Free Analysis' }
    case 'PROFESSIONAL':
      return {
        to: '/register?type=PROFESSIONAL',
        label: 'Create pro account',
        note: online ? 'Then choose Professional under Settings › Subscription.' : `Starts on Free. ${offline}`,
      }
    case 'TEAM':
      return {
        to: '/register?type=ENTERPRISE',
        label: 'Create an organization',
        note: online ? 'Then choose seats on the organization’s Plan tab.' : `Starts on Free (10 members). ${offline}`,
      }
    case 'ENTERPRISE':
      return { to: '/?topic=SALES#contact', label: 'Contact sales' }
    default:
      return online
        ? {
            to: '/app/settings?tab=subscription',
            label: `Get ${plan.name}`,
            note: 'Sign in or create a free account, then choose the plan.',
          }
        : { to: '/register', label: 'Start on Free', note: offline }
  }
}

function PlanPrice({ plan, interval }: { plan: Plan; interval: Interval }) {
  const cents = interval === 'month' ? plan.price_monthly_cents : plan.price_yearly_cents
  if (cents === null) {
    return <p className="font-display text-3xl font-semibold">Custom</p>
  }
  const monthsSaved =
    interval === 'year' && plan.price_monthly_cents && plan.price_yearly_cents !== null
      ? Math.round((plan.price_monthly_cents * 12 - plan.price_yearly_cents) / plan.price_monthly_cents)
      : 0
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className="font-display text-4xl font-semibold">{formatPrice(cents, plan.currency)}</span>
      {cents > 0 && (
        <span className="text-sm text-muted">
          {plan.limits.seat_based ? '/ seat ' : ''}/ {interval}
        </span>
      )}
      {monthsSaved > 0 && (
        <span className="rounded-full bg-green/10 px-2 py-0.5 text-xs font-medium text-green">
          {monthsSaved} months free
        </span>
      )}
    </div>
  )
}

export function Pricing() {
  const [interval, setInterval] = useState<Interval>('month')
  const plans = useQuery({
    queryKey: ['plans'],
    queryFn: () => api.get<Plan[]>('/plans', { auth: false }),
    staleTime: 5 * 60_000,
  })

  return (
    <Section id="pricing" className="border-y border-line bg-surface/40">
      <SectionHeading
        id="pricing"
        eyebrow="Pricing"
        title="Start free. Grow when you need to."
        description="Every account starts on the Free plan. Paid plans are shown with indicative pricing and will open for purchase as their features are released."
      />

      <div className="mt-10 flex justify-center">
        <div role="radiogroup" aria-label="Billing interval" className="inline-flex rounded-xl border border-line-strong bg-canvas p-1">
          {(['month', 'year'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={interval === value}
              onClick={() => setInterval(value)}
              className={cn(
                'rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                interval === value ? 'bg-raised text-ink' : 'text-muted hover:text-ink',
              )}
            >
              {value === 'month' ? 'Monthly' : 'Yearly'}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-10">
        {plans.isPending ? (
          <div className="flex justify-center py-16 text-cyan">
            <Spinner label="Loading plans…" />
          </div>
        ) : plans.isError ? (
          <Alert
            tone="danger"
            title="Plans could not be loaded"
            className="mx-auto max-w-xl"
            action={
              <Button variant="secondary" size="sm" onClick={() => plans.refetch()}>
                Retry
              </Button>
            }
          >
            {errorMessage(plans.error)}
          </Alert>
        ) : (
          <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {plans.data.map((plan) => {
              const cta = planCta(plan)
              const featured = plan.code === 'FREE'
              return (
                <li
                  key={plan.id}
                  className={cn(
                    'flex flex-col rounded-2xl border bg-canvas p-6',
                    featured ? 'border-cyan/60 shadow-[0_0_0_1px_rgb(0_212_255/0.25)]' : 'border-line',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold">{plan.name}</h3>
                    {featured && (
                      <span className="rounded-full bg-cyan/10 px-2 py-0.5 text-xs font-medium text-cyan">
                        Available now
                      </span>
                    )}
                  </div>
                  <p className="mt-2 min-h-12 text-sm text-muted">{plan.description}</p>
                  <div className="mt-5">
                    <PlanPrice plan={plan} interval={interval} />
                  </div>
                  <ul className="mt-6 flex-1 space-y-2.5">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex gap-2.5 text-sm">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-cyan" aria-hidden="true" />
                        <span className="text-ink/90">{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <Link
                    to={cta.to}
                    className={buttonClasses(featured ? 'primary' : 'secondary', 'md', 'mt-8 w-full')}
                  >
                    {cta.label}
                  </Link>
                  {cta.note && <p className="mt-2 text-center text-xs text-muted">{cta.note}</p>}
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <p className="mt-8 text-center text-sm text-muted">
        Prices in USD, excluding applicable taxes.{' '}
        {plans.data?.some((p) => (p.purchasable?.length ?? 0) > 0)
          ? 'Payments are handled by our payment provider; cancel at any time.'
          : 'Online payments are not enabled yet; organizations can ask us for a contract plan.'}
      </p>
    </Section>
  )
}
