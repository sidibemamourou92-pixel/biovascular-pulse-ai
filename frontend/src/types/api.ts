// Types mirroring the backend Pydantic schemas (app/schemas/*).

export type UserRole =
  | 'SUPER_ADMIN'
  | 'PERSONAL_USER'
  | 'PROFESSIONAL'
  | 'RESEARCHER'
  | 'ENTERPRISE_ADMIN'
  | 'ENTERPRISE_MEMBER'

export type AccountType = 'PERSONAL' | 'PROFESSIONAL' | 'RESEARCH' | 'ENTERPRISE'
export type Environment = 'PERSONAL' | 'PROFESSIONAL' | 'RESEARCH' | 'ENTERPRISE' | 'ADMIN'
export type OrgMemberRole = 'ADMIN' | 'MEMBER'
export type OrganizationType = 'ENTERPRISE' | 'RESEARCH' | 'PROFESSIONAL_PRACTICE'

export interface Membership {
  organization_id: string
  organization_name: string
  organization_type: OrganizationType
  role: OrgMemberRole
}

export interface User {
  id: string
  email: string
  full_name: string
  role: UserRole
  email_verified: boolean
  locale: string
  timezone: string
  created_at: string
  environments: Environment[]
  memberships: Membership[]
  professional_profile: {
    profession: string | null
    practice_name: string | null
    verification_status: 'PENDING' | 'VERIFIED' | 'REJECTED'
  } | null
}

export interface TokenResponse {
  access_token: string
  token_type: 'bearer'
  expires_in: number
  user: User
}

export interface MessageResponse {
  message: string
}

export interface SessionInfo {
  id: string
  created_at: string
  last_used_at: string | null
  expires_at: string
  user_agent: string | null
  ip_address: string | null
  current: boolean
}

// ------------------------------------------------------------ measurements

export type ValueStatus = 'MEASURED' | 'ESTIMATED' | 'EXPERIMENTAL' | 'UNAVAILABLE'
export type QualityClass = 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR' | 'UNUSABLE'
export type SessionStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'CANCELLED'
export type MetricType =
  | 'HEART_RATE'
  | 'PRV_MEAN_IBI'
  | 'PRV_SDNN'
  | 'PRV_RMSSD'
  | 'PRV_PNN50'
  | 'PRV_LF_HF_RATIO'
  | 'RESPIRATORY_RATE'
export type SignalSource = 'CAMERA_RPPG' | 'CONTACT_PPG' | 'ECG'

export interface MetricValue {
  metric_type: MetricType
  value: number | null
  unit: string
  value_status: ValueStatus
  signal_source: SignalSource
  confidence: number | null
  algorithm: string
}

export interface SignalQuality {
  window_start_s: number | null
  window_end_s: number | null
  motion_score: number | null
  lighting_score: number | null
  face_visibility_score: number | null
  snr_db: number | null
  stability_score: number | null
  overall_confidence: number | null
  quality_class: QualityClass
}

export interface SessionSummary {
  id: string
  context: 'PERSONAL' | 'PROFESSIONAL' | 'RESEARCH' | 'ENTERPRISE'
  status: SessionStatus
  processing_mode: 'BROWSER' | 'SERVER'
  algorithm: string
  algorithm_version: string
  started_at: string
  ended_at: string | null
  duration_seconds: number | null
  failure_reason: string | null
  heart_rate: MetricValue | null
  quality_class: QualityClass | null
}

export interface SessionDetail extends SessionSummary {
  mean_frame_rate: number | null
  measurements: MetricValue[]
  quality: SignalQuality | null
  quality_windows: SignalQuality[]
}

export interface SessionList {
  items: SessionSummary[]
  total: number
  limit: number
  offset: number
}

export interface DailyMetricPoint {
  date: string
  mean: number
  min: number
  max: number
  sessions: number
}

export interface MeasurementSummary {
  range_start: string
  range_end: string
  total_sessions: number
  completed_sessions: number
  failed_sessions: number
  total_duration_seconds: number
  latest_session: SessionDetail | null
  heart_rate_daily: DailyMetricPoint[]
}

// ---------------------------------------------------------------- billing

export interface Plan {
  id: string
  code: string
  name: string
  description: string
  audience: 'PERSONAL' | 'PROFESSIONAL' | 'ENTERPRISE'
  price_monthly_cents: number | null
  price_yearly_cents: number | null
  currency: string
  features: string[]
  limits: Record<string, number | boolean | null>
  /** Intervals that can be bought online now (a payment provider is configured with a price). */
  purchasable?: ('MONTH' | 'YEAR')[]
}

export interface Subscription {
  id: string
  status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'INCOMPLETE'
  billing_interval: 'NONE' | 'MONTH' | 'YEAR'
  current_period_start: string | null
  current_period_end: string | null
  cancel_at_period_end: boolean
  seats: number
  provider: string
  scope: 'USER' | 'ORGANIZATION'
  plan: Plan
  billing_enabled: boolean
  /** provider: bought online; manual: contract assigned by the platform; free. */
  managed_by?: 'provider' | 'manual' | 'free'
  can_manage_billing?: boolean
}

// ---------------------------------------------------------- organizations

export interface Organization {
  id: string
  name: string
  slug: string
  type: OrganizationType
  data_region: string
  created_at: string
  my_role: OrgMemberRole
  member_count: number
  department_count: number
  plan_name?: string | null
  pdf_reports?: boolean
  api_access?: boolean
}

export interface OrganizationMember {
  id: string
  user_id: string
  full_name: string
  email: string
  role: OrgMemberRole
  status: 'INVITED' | 'ACTIVE' | 'SUSPENDED'
  department: string | null
  joined_at: string
}

export type ContactTopic = 'GENERAL' | 'SALES' | 'RESEARCH' | 'SUPPORT' | 'PRIVACY'
