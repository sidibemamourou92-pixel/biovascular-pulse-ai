/** Organisation workspace (see backend app/api/v1/organizations.py and org_api.py). */
import { api } from '@/lib/api'
import type { OrgMemberRole, OrganizationMember } from '@/types/api'

export interface Department {
  id: string
  name: string
  member_count: number
}

export interface OrgInvitation {
  id: string
  email: string
  role: OrgMemberRole
  department: string | null
  expires_at: string
  created_at: string
}

export interface OrgInvitationCreated extends OrgInvitation {
  /** Shown once; only a hash of the token is stored. */
  url: string
  emailed: boolean
}

export interface InvitationInput {
  email: string
  role: OrgMemberRole
  department_id?: string | null
  send_email: boolean
}

export interface MemberUpdate {
  role?: OrgMemberRole
  department_id?: string
  clear_department?: boolean
}

export interface Contribution {
  contributing: boolean
  since: string | null
  /** Statistics use saved measurements; without consent to save them there is nothing to count. */
  history_enabled: boolean
  statements: string[]
}

export interface Distribution {
  median: number
  p25: number
  p75: number
  contributors_band: string
}

export interface GroupStatistics {
  label: string
  contributors_band: string | null
  suppressed: boolean
  heart_rate_bpm: Distribution | null
  rmssd_ms: Distribution | null
  breathing_per_min: Distribution | null
}

export interface WeeklyPoint {
  week_start: string
  suppressed: boolean
  median: number | null
  p25: number | null
  p75: number | null
  contributors_band: string | null
}

export type StatisticsDays = 30 | 90 | 365

export interface OrgStatistics {
  organization_name: string
  days: StatisticsDays
  minimum_group_size: number
  active_members: number
  contributors_band: string | null
  sessions_band: string | null
  overall: GroupStatistics
  departments: GroupStatistics[]
  weekly_heart_rate: WeeklyPoint[]
  notes: string[]
}

export interface ApiKey {
  id: string
  name: string
  prefix: string
  scopes: string[]
  created_at: string
  last_used_at: string | null
  expires_at: string | null
  revoked_at: string | null
}

export interface ApiKeyCreated extends ApiKey {
  /** Returned once and never stored. */
  key: string
}

export type JoinStatus = 'pending' | 'accepted' | 'expired' | 'revoked'

export interface JoinView {
  status: JoinStatus
  organization_name: string
  role: OrgMemberRole
  email_hint: string
  expires_at: string | null
}

const base = (orgId: string) => `/organizations/${orgId}`

export const orgKeys = {
  all: ['organizations'] as const,
  members: (orgId: string) => ['organizations', orgId, 'members'] as const,
  invitations: (orgId: string) => ['organizations', orgId, 'invitations'] as const,
  departments: (orgId: string) => ['organizations', orgId, 'departments'] as const,
  contribution: (orgId: string) => ['organizations', orgId, 'contribution'] as const,
  statistics: (orgId: string, days: StatisticsDays) => ['organizations', orgId, 'statistics', days] as const,
  apiKeys: (orgId: string) => ['organizations', orgId, 'api-keys'] as const,
}

export const listMembers = (orgId: string) => api.get<OrganizationMember[]>(`${base(orgId)}/members`)
export const updateMember = (orgId: string, memberId: string, body: MemberUpdate) =>
  api.patch<OrganizationMember>(`${base(orgId)}/members/${memberId}`, body)
export const removeMember = (orgId: string, memberId: string) => api.delete<void>(`${base(orgId)}/members/${memberId}`)
export const leaveOrganization = (orgId: string) => api.post<void>(`${base(orgId)}/leave`)

export const listInvitations = (orgId: string) => api.get<OrgInvitation[]>(`${base(orgId)}/invitations`)
export const createInvitation = (orgId: string, body: InvitationInput) =>
  api.post<OrgInvitationCreated>(`${base(orgId)}/invitations`, body)
export const revokeInvitation = (orgId: string, invitationId: string) =>
  api.delete<void>(`${base(orgId)}/invitations/${invitationId}`)

export const listDepartments = (orgId: string) => api.get<Department[]>(`${base(orgId)}/departments`)
export const createDepartment = (orgId: string, name: string) =>
  api.post<Department>(`${base(orgId)}/departments`, { name })
export const renameDepartment = (orgId: string, departmentId: string, name: string) =>
  api.patch<Department>(`${base(orgId)}/departments/${departmentId}`, { name })
export const deleteDepartment = (orgId: string, departmentId: string) =>
  api.delete<void>(`${base(orgId)}/departments/${departmentId}`)

export const getContribution = (orgId: string) => api.get<Contribution>(`${base(orgId)}/contribution`)
export const setContribution = (orgId: string, contribute: boolean) =>
  api.put<Contribution>(`${base(orgId)}/contribution`, { contribute })

export const getStatistics = (orgId: string, days: StatisticsDays) =>
  api.get<OrgStatistics>(`${base(orgId)}/statistics`, { query: { days } })

export const listApiKeys = (orgId: string) => api.get<ApiKey[]>(`${base(orgId)}/api-keys`)
export const createApiKey = (orgId: string, body: { name: string; expires_in_days?: number | null }) =>
  api.post<ApiKeyCreated>(`${base(orgId)}/api-keys`, { ...body, scopes: ['statistics:read'] })
export const revokeApiKey = (orgId: string, keyId: string) => api.delete<ApiKey>(`${base(orgId)}/api-keys/${keyId}`)

// --- invitation links (the token travels in the URL fragment and request bodies only) ---

export const viewInvitation = (token: string) =>
  api.post<JoinView>('/organization-invitations/view', { token }, { auth: false })
export const acceptInvitation = (token: string) =>
  api.post<{ organization_id: string; organization_name: string }>('/organization-invitations/accept', { token })
