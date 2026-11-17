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
import { errorMessage } from '@/lib/api'

import { orgKeys } from '../api'
import { formatDate } from '@/lib/format'

function Feature({ on, children }: { on: boolean; children: string }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      {on ? (
        <Check className="h-4 w-4 text-green" aria-hidden="true" />
      ) : (
        <Minus className="h-4 w-4 text-muted" aria-hidden="true" />
      )}
      <span className={on ? 'text-ink' : 'text-muted'}>
        {children}
        <span className="sr-only">{on ? ': included' : ': not included'}</span>
      </span>
    </li>
  )
}

/** The organisation's plan: seats, features, buying per-seat plans, billing page and payments (admins). */
export function PlanPanel({ organizationId }: { organizationId: string }) {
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

  return (
    <div className="space-y-6">
      <CheckoutNotice
        outcome={params.get('checkout')}
        confirmed={plan.code !== 'FREE'}
        queryKeys={[billingKeys.organization(organizationId), orgKeys.all]}
      />
      <Card>
        <CardHeader
          title={`${plan.name} plan`}
          description={
            sub.managed_by === 'manual'
              ? 'Contract plan, managed by BioVascular Pulse AI.'
              : sub.managed_by === 'provider'
                ? 'Paid online; managed on the payment provider’s billing page.'
                : 'Free plan.'
          }
          actions={
            <Badge tone={sub.status === 'ACTIVE' || sub.status === 'TRIALING' ? 'green' : 'warning'}>
              {sub.status.replace('_', ' ').toLowerCase()}
            </Badge>
          }
        />
        <CardBody className="space-y-5">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-muted">Seats in use</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                {seats_used}
                {seat_limit !== null && <span className="text-muted"> / {seat_limit}</span>}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Pending invitations</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">{pending_invitations}</dd>
            </div>
            <div>
              <dt className="text-muted">Billing</dt>
              <dd className="mt-1 text-lg font-semibold">
                {sub.billing_interval === 'MONTH' ? 'Monthly' : sub.billing_interval === 'YEAR' ? 'Yearly' : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-muted">
                {sub.cancel_at_period_end ? 'Ends' : sub.managed_by === 'manual' ? 'Contract until' : 'Renews'}
              </dt>
              <dd className="mt-1 text-lg font-semibold">
                {sub.current_period_end ? formatDate(sub.current_period_end) : '—'}
              </dd>
            </div>
          </dl>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            <Feature on={status.data.api_access}>API access to the anonymised statistics</Feature>
            <Feature on={status.data.pdf_reports}>Branded PDF reports</Feature>
          </ul>
          {seat_limit !== null && seats_used + pending_invitations >= seat_limit && (
            <Alert tone="warning" title="All seats are taken">
              New invitations need a free seat. Members are never removed when seats run out.
            </Alert>
          )}
          {sub.status === 'PAST_DUE' && (
            <Alert tone="warning" title="Payment overdue">
              The last payment did not go through. Update the payment method on the billing page to keep the plan.
            </Alert>
          )}
          {sub.can_manage_billing && (
            <div className="space-y-2">
              <Button variant="secondary" loading={portal.isPending} onClick={() => portal.mutate()}>
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                Manage billing
              </Button>
              <p className="text-xs text-muted">
                Change the number of seats, update the payment method, download invoices or cancel.
              </p>
              {portal.isError && <Alert tone="danger">{errorMessage(portal.error)}</Alert>}
            </div>
          )}
        </CardBody>
      </Card>

      {sub.managed_by === 'free' && (
        <Card>
          <CardHeader
            title="Upgrade"
            description="Per-seat plans include API access and branded PDF reports. Every member and pending invitation needs a seat."
          />
          <CardBody className="space-y-5">
            {!sub.billing_enabled ? (
              <Alert tone="info" title="Online payments are not enabled">
                Plans cannot be bought online on this server yet.{' '}
                <Link to="/?topic=SALES#contact" className="text-cyan hover:underline">
                  Contact us
                </Link>{' '}
                for an organisation plan.
              </Alert>
            ) : offered.length === 0 ? (
              <p className="text-sm text-muted">No organisation plan can be bought online at the moment.</p>
            ) : (
              <>
                <div className="max-w-xs">
                  <TextField
                    label="Seats"
                    type="number"
                    inputMode="numeric"
                    min={minSeats}
                    max={maxSeats}
                    value={seatsInput ?? String(minSeats)}
                    onChange={(e) => setSeatsInput(e.target.value)}
                    hint={`At least ${minSeats} (members and pending invitations need one each).`}
                    error={seatsValid ? undefined : `Choose between ${minSeats} and ${maxSeats} seats.`}
                  />
                </div>
                {seatsValid && (
                  <PlanChooser plans={offered} currentCode={plan.code} organizationId={organizationId} seats={seats} />
                )}
              </>
            )}
            <p className="text-xs text-muted">
              More than 500 people, invoicing or a data processing agreement?{' '}
              <Link to="/?topic=SALES#contact" className="text-cyan hover:underline">
                Ask for an Enterprise quote
              </Link>
              .
            </p>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Payments" description="Payments for this organization's plan." />
        <CardBody>
          <PaymentHistory organizationId={organizationId} />
        </CardBody>
      </Card>
    </div>
  )
}
