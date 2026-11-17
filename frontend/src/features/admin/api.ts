/** Platform administration (SUPER_ADMIN; see backend app/api/v1/admin.py). No measurement data. */
import { api } from '@/lib/api'
import type { OrganizationType, Plan, UserRole } from '@/types/api'

export interface BillingStatus {
  provider: string
  enabled: boolean
  webhook_secret_set: boolean
  prices_configured: string[]
  last_event_at: string | null
  events_30d: number
  ignored_events_30d: number
}

export interface AdminOverview {
  users_total: number
  users_by_role: Record<string, number>
  users_unverified: number
  users_suspended: number
  organizations_total: number
  organizations_suspended: number
  paid_subscriptions_by_plan: Record<string, number>
  contracts: number
  payments_30d: { currency: string; succeeded_cents: number; failed_count: number }[]
  sessions_saved_30d: number
  reports_generated_30d: number
  open_contact_requests: number
  billing: BillingStatus
}

export interface AdminUser {
  id: string
  email: string
  full_name: string
  role: UserRole
  email_verified: boolean
  is_active: boolean
  created_at: string
  last_login_at: string | null
  plan: string | null
  organizations: string[]
}

export interface AdminOrganization {
  id: string
  name: string
  slug: string
  type: OrganizationType
  is_active: boolean
  created_at: string
  member_count: number
  plan: string | null
  managed_by: 'provider' | 'manual' | 'free' | null
  seats: number | null
  seat_limit: number | null
  current_period_end: string | null
}

export interface AdminPlan extends Plan {
  is_public: boolean
  is_active: boolean
  provider_prices: string[]
}

export interface AuditEntry {
  id: string
  created_at: string
  action: string
  actor_email: string | null
  actor_hidden: boolean
  organization: string | null
  resource_type: string | null
  resource_id: string | null
  ip_address: string | null
  details: Record<string, unknown>
}

export interface ContactRequest {
  id: string
  created_at: string
  name: string
  email: string
  organization: string | null
  topic: string
  message: string
  handled_at: string | null
}

export interface Page<T> {
  items: T[]
  total: number
}

export const PAGE = 25

export const adminKeys = {
  overview: ['admin', 'overview'] as const,
  users: (q: Record<string, unknown>) => ['admin', 'users', q] as const,
  organizations: (q: Record<string, unknown>) => ['admin', 'organizations', q] as const,
  plans: ['admin', 'plans'] as const,
  audit: (q: Record<string, unknown>) => ['admin', 'audit', q] as const,
  contacts: (openOnly: boolean) => ['admin', 'contacts', openOnly] as const,
}

type Query = Record<string, string | number | undefined | null>

export const getOverview = () => api.get<AdminOverview>('/admin/overview')
export const listUsers = (query: Query) => api.get<Page<AdminUser>>('/admin/users', { query })
export const suspendUser = (id: string, reason: string) => api.post<AdminUser>(`/admin/users/${id}/suspend`, { reason })
export const reactivateUser = (id: string) => api.post<AdminUser>(`/admin/users/${id}/reactivate`)
export const listOrganizations = (query: Query) => api.get<Page<AdminOrganization>>('/admin/organizations', { query })
export const suspendOrganization = (id: string, reason: string) =>
  api.post<AdminOrganization>(`/admin/organizations/${id}/suspend`, { reason })
export const reactivateOrganization = (id: string) =>
  api.post<AdminOrganization>(`/admin/organizations/${id}/reactivate`)
export const assignContract = (
  id: string,
  body: { plan_code: 'TEAM' | 'ENTERPRISE'; seats: number; current_period_end: string | null },
) => api.put<AdminOrganization>(`/admin/organizations/${id}/contract`, body)
export const endContract = (id: string) => api.delete<AdminOrganization>(`/admin/organizations/${id}/contract`)
export const listAdminPlans = () => api.get<AdminPlan[]>('/admin/plans')
export const listAudit = (query: Query) => api.get<Page<AuditEntry>>('/admin/audit', { query })
export const listContacts = (openOnly: boolean) =>
  api.get<ContactRequest[]>('/admin/contact-requests', { query: { open_only: String(openOnly) } })
export const markHandled = (id: string) => api.post<ContactRequest>(`/admin/contact-requests/${id}/handled`)
