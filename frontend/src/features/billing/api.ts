/** Plans, checkout, billing portal and payments (see backend app/api/v1/billing.py). */
import { api } from '@/lib/api'
import type { Plan, Subscription } from '@/types/api'

export type Interval = 'MONTH' | 'YEAR'

export interface Payment {
  id: string
  amount_cents: number
  currency: string
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED'
  description: string | null
  invoice_url: string | null
  occurred_at: string
}

export interface OrganizationBilling {
  subscription: Subscription
  seats_used: number
  pending_invitations: number
  seat_limit: number | null
  api_access: boolean
  pdf_reports: boolean
}

export const billingKeys = {
  plans: ['plans'] as const,
  mine: ['subscription'] as const,
  payments: (orgId?: string) => ['billing', 'payments', orgId ?? 'me'] as const,
  organization: (orgId: string) => ['billing', 'organization', orgId] as const,
}

export const listPlans = () => api.get<Plan[]>('/plans', { auth: false })
export const mySubscription = () => api.get<Subscription>('/subscriptions/me')
export const organizationBilling = (orgId: string) => api.get<OrganizationBilling>(`/billing/organizations/${orgId}`)
export const listPayments = (orgId?: string) =>
  api.get<Payment[]>('/billing/payments', { query: { organization_id: orgId } })

export const startCheckout = (body: {
  plan_code: string
  interval: Interval
  organization_id?: string
  seats?: number
}) => api.post<{ url: string }>('/billing/checkout', body)
export const openPortal = (orgId?: string) =>
  api.post<{ url: string }>('/billing/portal', orgId ? { organization_id: orgId } : {})

/** Leave the app for the payment provider's hosted page (card details never touch this app). */
export function goTo(url: string) {
  window.location.assign(url)
}

export function priceFor(plan: Plan, interval: Interval): number | null {
  return interval === 'MONTH' ? plan.price_monthly_cents : plan.price_yearly_cents
}
