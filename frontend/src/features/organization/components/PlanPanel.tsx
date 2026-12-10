import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, CreditCard, Minus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { TextField } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
import { billingKeys, goTo, listPlans, openPortal, organizationBilling } from '@/features/billing/api'
import { CheckoutNotice } from '@/features/billing/components/CheckoutNotice'
import { PaymentHistory } from '@/features/billing/components/PaymentHistory'
import { PlanChooser } from '@/features/billing/components/PlanChooser'
import { billingMessages } from '@/features/billing/i18n'
import { Trans, useT } from '@/i18n'
import { localizedPlan } from '@/i18n/plans'
import { errorMessage } from '@/lib/api'
import { formatDate } from '@/lib/format'

import { orgKeys } from '../api'
import { organizationMessages } from '../i18n'

function Feature({ on, children }: { on: boolean; children: string }) {
  const t = useT(organizationMessages)
  return (
    <li className="flex items-center gap-2 text-sm">
      {on ? (
        <Check className="h-4 w-4 text-green" aria-hidden="true" />
      ) : (
        <Minus className="h-4 w-4 text-muted" aria-hidden="true" />
      )}
      <span className={on ? 'text-ink' : 'text-muted'}>
        {children}
        <span className="sr-only">{on ? t('plan.included') : t('plan.notIncluded')}</span>
      </span>
    </li>
  )
}

/** The organisation's plan: seats, features, buying per-seat plans, billing page and payments (admins). */
export function PlanPanel({ organizationId }: { organizationId: string }) {
  const t = useT(organizationMessages)
  const tb = useT(billingMessages)
  const [params] = useSearchParams()
  const status = useQuery({
    queryKey: billingKeys.organization(organizationId),
    queryFn: () => organizationBilling(organizationId),
  })
  const plans = useQuery({ queryKey: billingKeys.plans, queryFn: listPlans })
  // null until edited: the minimum is suggested once the plan data has loaded.
  const [seatsInput, setSeatsInput] = useState<string | null>(null)
  const portal = useMutation({ mutationFn: () => openPortal(organizationId), onSuccess: (d) => goTo(d.url) })

  if (status.isPending) return <PageLoader />
  if (status.isError) return <Alert tone="danger">{errorMessage(status.error)}</Alert>
  const { subscription: sub, seats_used, pending_invitations, seat_limit } = status.data
  const plan = sub.plan
  const offered = (plans.data ?? []).filter((p) => p.audience === 'ENTERPRISE' && (p.purchasable?.length ?? 0) > 0)
  const minSeats = Math.max(...offered.map((p) => Number(p.limits.min_seats ?? 1)), seats_used + pending_invitations, 1)
  const maxSeats = Math.min(...offered.map((p) => Number(p.limits.max_seats ?? 10000)), 10000)
  const seats = seatsInput === null ? minSeats : seatsInput.trim() === '' ? NaN : Number(seatsInput)
  const seatsValid = Number.isInteger(seats) && seats >= minSeats && seats <= maxSeats
  const contactLink = (chunk: string) => (
    <Link to="/?topic=SALES#contact" className="text-cyan hover:underline">
      {chunk}
    </Link>
  )

  return (
    <div className="space-y-6">
      <CheckoutNotice
        outcome={params.get('checkout')}
        confirmed={plan.code !== 'FREE'}
        queryKeys={[billingKeys.organization(organizationId), orgKeys.all]}
      />
      <Card>
        <CardHeader
          title={t('plan.title', { plan: localizedPlan(plan).name })}
          description={
            sub.managed_by === 'manual' ? t('plan.manual') : sub.managed_by === 'provider' ? t('plan.provider') : t('plan.free')
          }
          actions={
            <Badge tone={sub.status === 'ACTIVE' || sub.status === 'TRIALING' ? 'green' : 'warning'}>
              {tb(`subscription.status.${sub.status}`)}
            </Badge>
          }
        />
        <CardBody className="space-y-5">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-muted">{t('plan.seatsUsed')}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                {seats_used}
                {seat_limit !== null && <span className="text-muted"> / {seat_limit}</span>}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t('plan.pending')}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">{pending_invitations}</dd>
            </div>
            <div>
              <dt className="text-muted">{t('plan.billing')}</dt>
              <dd className="mt-1 text-lg font-semibold">
                {sub.billing_interval === 'MONTH'
                  ? t('plan.monthly')
                  : sub.billing_interval === 'YEAR'
                    ? t('plan.yearly')
                    : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-muted">
                {sub.cancel_at_period_end
                  ? t('plan.ends')
                  : sub.managed_by === 'manual'
                    ? t('plan.contractUntil')
                    : t('plan.renews')}
              </dt>
              <dd className="mt-1 text-lg font-semibold">
                {sub.current_period_end ? formatDate(sub.current_period_end) : '—'}
              </dd>
            </div>
          </dl>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            <Feature on={status.data.api_access}>{t('plan.apiAccess')}</Feature>
            <Feature on={status.data.pdf_reports}>{t('plan.pdfReports')}</Feature>
          </ul>
          {seat_limit !== null && seats_used + pending_invitations >= seat_limit && (
            <Alert tone="warning" title={t('plan.seatsFullTitle')}>
              {t('plan.seatsFullText')}
            </Alert>
          )}
          {sub.status === 'PAST_DUE' && (
            <Alert tone="warning" title={t('plan.pastDueTitle')}>
              {t('plan.pastDueText')}
            </Alert>
          )}
          {sub.can_manage_billing && (
            <div className="space-y-2">
              <Button variant="secondary" loading={portal.isPending} onClick={() => portal.mutate()}>
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                {t('plan.manage')}
              </Button>
              <p className="text-xs text-muted">{t('plan.manageHint')}</p>
              {portal.isError && <Alert tone="danger">{errorMessage(portal.error)}</Alert>}
            </div>
          )}
        </CardBody>
      </Card>

      {sub.managed_by === 'free' && (
        <Card>
          <CardHeader title={t('plan.upgrade')} description={t('plan.upgradeText')} />
          <CardBody className="space-y-5">
            {!sub.billing_enabled ? (
              <Alert tone="info" title={t('plan.offlineTitle')}>
                <Trans text={t('plan.offlineText')} tags={{ link: contactLink }} />
              </Alert>
            ) : offered.length === 0 ? (
              <p className="text-sm text-muted">{t('plan.noOffer')}</p>
            ) : (
              <>
                <div className="max-w-xs">
                  <TextField
                    label={t('plan.seats')}
                    type="number"
                    inputMode="numeric"
                    min={minSeats}
                    max={maxSeats}
                    value={seatsInput ?? String(minSeats)}
                    onChange={(e) => setSeatsInput(e.target.value)}
                    hint={t('plan.seatsHint', { min: minSeats })}
                    error={seatsValid ? undefined : t('plan.seatsError', { min: minSeats, max: maxSeats })}
                  />
                </div>
                {seatsValid && (
                  <PlanChooser plans={offered} currentCode={plan.code} organizationId={organizationId} seats={seats} />
                )}
              </>
            )}
            <p className="text-xs text-muted">
              <Trans text={t('plan.enterprise')} tags={{ link: contactLink }} />
            </p>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title={t('plan.payments')} description={t('plan.paymentsDescription')} />
        <CardBody>
          <PaymentHistory organizationId={organizationId} />
        </CardBody>
      </Card>
    </div>
  )
}
