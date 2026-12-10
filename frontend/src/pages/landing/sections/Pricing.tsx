import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Button, buttonClasses } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { useT, type Translator } from '@/i18n'
import { localizedPlan } from '@/i18n/plans'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { formatPrice } from '@/lib/format'
import type { Plan } from '@/types/api'

import { landingMessages } from '../i18n'
import { Section, SectionHeading } from '../shared'

type Interval = 'month' | 'year'
type T = Translator<(typeof landingMessages)['en']>

function planCta(plan: Plan, t: T): { to: string; label: string; note?: string } {
  const online = (plan.purchasable?.length ?? 0) > 0
  switch (plan.code) {
    case 'FREE':
      return { to: '/register', label: t('pricing.cta.free') }
    case 'PROFESSIONAL':
      return {
        to: '/register?type=PROFESSIONAL',
        label: t('pricing.cta.pro'),
        note: online ? t('pricing.cta.proNote') : t('pricing.cta.proOffline'),
      }
    case 'TEAM':
      return {
        to: '/register?type=ENTERPRISE',
        label: t('pricing.cta.team'),
        note: online ? t('pricing.cta.teamNote') : t('pricing.cta.teamOffline'),
      }
    case 'ENTERPRISE':
      return { to: '/?topic=SALES#contact', label: t('pricing.cta.enterprise') }
    default:
      return online
        ? {
            to: '/app/settings?tab=subscription',
            label: t('pricing.cta.get', { plan: localizedPlan(plan).name }),
            note: t('pricing.cta.getNote'),
          }
        : { to: '/register', label: t('pricing.cta.startOnFree'), note: t('pricing.offline') }
  }
}

function PlanPrice({ plan, interval }: { plan: Plan; interval: Interval }) {
  const t = useT(landingMessages)
  const cents = interval === 'month' ? plan.price_monthly_cents : plan.price_yearly_cents
  if (cents === null) {
    return <p className="font-display text-3xl font-semibold">{t('pricing.custom')}</p>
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
          {plan.limits.seat_based ? `${t('pricing.perSeat')} ` : ''}
          {interval === 'month' ? t('pricing.perMonth') : t('pricing.perYear')}
        </span>
      )}
      {monthsSaved > 0 && (
        <span className="rounded-full bg-green/10 px-2 py-0.5 text-xs font-medium text-green">
          {t('pricing.monthsFree', { count: monthsSaved })}
        </span>
      )}
    </div>
  )
}

export function Pricing() {
  const t = useT(landingMessages)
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
        eyebrow={t('pricing.eyebrow')}
        title={t('pricing.title')}
        description={t('pricing.description')}
      />

      <div className="mt-10 flex justify-center">
        <div
          role="radiogroup"
          aria-label={t('pricing.interval')}
          className="inline-flex rounded-xl border border-line-strong bg-canvas p-1"
        >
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
              {value === 'month' ? t('pricing.monthly') : t('pricing.yearly')}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-10">
        {plans.isPending ? (
          <div className="flex justify-center py-16 text-cyan">
            <Spinner label={t('pricing.loading')} />
          </div>
        ) : plans.isError ? (
          <Alert
            tone="danger"
            title={t('pricing.loadError')}
            className="mx-auto max-w-xl"
            action={
              <Button variant="secondary" size="sm" onClick={() => plans.refetch()}>
                {t('pricing.retry')}
              </Button>
            }
          >
            {errorMessage(plans.error)}
          </Alert>
        ) : (
          <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {plans.data.map((plan) => {
              const cta = planCta(plan, t)
              const text = localizedPlan(plan)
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
                    <h3 className="font-display text-lg font-semibold">{text.name}</h3>
                    {featured && (
                      <span className="rounded-full bg-cyan/10 px-2 py-0.5 text-xs font-medium text-cyan">
                        {t('pricing.availableNow')}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 min-h-12 text-sm text-muted">{text.description}</p>
                  <div className="mt-5">
                    <PlanPrice plan={plan} interval={interval} />
                  </div>
                  <ul className="mt-6 flex-1 space-y-2.5">
                    {text.features.map((feature) => (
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
        {t('pricing.taxes')}{' '}
        {plans.data?.some((p) => (p.purchasable?.length ?? 0) > 0) ? t('pricing.footerOnline') : t('pricing.footerOffline')}
      </p>
    </Section>
  )
}
