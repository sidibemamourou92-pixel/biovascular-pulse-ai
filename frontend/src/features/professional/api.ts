/** Professional workspace and participant consent links (see backend app/api/v1/participants.py). */
import { api, apiRequest } from '@/lib/api'
import type { SessionDetail, SessionList } from '@/types/api'

export type ParticipantStatus = 'INVITED' | 'ACTIVE' | 'WITHDRAWN'

export interface Participant {
  id: string
  pseudonymous_code: string
  display_name: string | null
  contact_email: string | null
  birth_year: number | null
  notes: string | null
  status: ParticipantStatus
  consent: {
    active: boolean
    granted_at: string | null
    withdrawn_at: string | null
    policy_version: string | null
  } | null
  /** Null without active consent: the data is not accessible. */
  session_count: number | null
  last_session_at: string | null
  invitation_expires_at: string | null
  /** A consent link exists that can still be used to give consent. */
  invitation_pending: boolean
  created_at: string
}

export interface Invitation {
  url: string
  expires_at: string
  emailed: boolean
}

export interface ParticipantInput {
  pseudonymous_code?: string
  display_name?: string
  contact_email?: string
  birth_year?: number
  notes?: string
  send_invitation_email?: boolean
}

export const PARTICIPANTS_KEY = ['participants'] as const

export const listParticipants = () => api.get<Participant[]>('/participants')
export const getParticipant = (id: string) => api.get<Participant>(`/participants/${id}`)
export const createParticipant = (body: ParticipantInput) =>
  api.post<{ participant: Participant; invitation: Invitation }>('/participants', body)
export const updateParticipant = (id: string, body: Partial<ParticipantInput>) =>
  api.patch<Participant>(`/participants/${id}`, body)
export const deleteParticipant = (id: string) => api.delete<void>(`/participants/${id}`)
export const createInvitation = (id: string, sendEmail = false) =>
  api.post<Invitation>(`/participants/${id}/invitations`, { send_email: sendEmail })
export const listParticipantSessions = (id: string) => api.get<SessionList>(`/participants/${id}/sessions`)
export const getParticipantSession = (id: string, sessionId: string) =>
  api.get<SessionDetail>(`/participants/${id}/sessions/${sessionId}`)
export const exportParticipantCsv = (id: string) =>
  apiRequest<string>(`/participants/${id}/export.csv`, { responseType: 'text' })

export const hasActiveConsent = (p: Participant) => !!p.consent?.active

// --- the participant's private link (no account; the token never goes into a URL path) ---

export type ConsentLinkStatus = 'pending' | 'active' | 'withdrawn' | 'expired' | 'revoked'

export interface ConsentView {
  status: ConsentLinkStatus
  participant_code: string
  professional_name: string
  practice_name: string | null
  profession: string | null
  statements: string[]
  policy_version: string
  granted_at: string | null
  withdrawn_at: string | null
  expires_at: string | null
}

export const viewConsent = (token: string) =>
  apiRequest<ConsentView>('/consent/view', { method: 'POST', body: { token }, auth: false })
export const acceptConsent = (token: string) =>
  apiRequest<ConsentView>('/consent/accept', { method: 'POST', body: { token, confirm: true }, auth: false })
export const withdrawConsent = (token: string) =>
  apiRequest<{ status: ConsentLinkStatus; deleted_sessions: number }>('/consent/withdraw', {
    method: 'POST',
    body: { token },
    auth: false,
  })
