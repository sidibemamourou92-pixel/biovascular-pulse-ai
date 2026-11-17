/**
 * Saving a finished session to the person's history. Only derived values are
 * sent — the heart-rate result, its confidence and per-window quality — and only
 * with consent to store measurements. The server decides how the value is
 * labelled (ESTIMATED / UNAVAILABLE); the client cannot choose it.
 */
import { api } from '@/lib/api'
import type { SessionDetail } from '@/types/api'

import type { AcquisitionSummary } from './acquisition'
import type { AlgorithmId } from './signal/algorithms'
import { DEFAULT_HEART_RATE_CONFIG, type HeartRateEstimate } from './signal/heartRate'
import { ENGINE_VERSION, type PipelineResult } from './signal/pipeline'
import type { VariabilityResult } from './signal/variability'

export type ConsentType =
  | 'TERMS_AND_PRIVACY'
  | 'CLOUD_MEASUREMENT_STORAGE'
  | 'PROFESSIONAL_ACCESS'
  | 'RESEARCH_USE'
  | 'ORGANIZATION_AGGREGATE'

export interface ConsentRecord {
  id: string
  consent_type: ConsentType
  policy_version: string
  granted_at: string
  withdrawn_at: string | null
  active: boolean
  /** For consents given to an organisation (contribution to its anonymised statistics). */
  organization_id?: string | null
  organization_name?: string | null
}

export const CONSENTS_QUERY_KEY = ['users', 'me', 'consents'] as const

export function fetchConsents(): Promise<ConsentRecord[]> {
  return api.get<ConsentRecord[]>('/users/me/consents')
}

export function hasActiveStorageConsent(consents: readonly ConsentRecord[] | undefined): boolean {
  return !!consents?.some((c) => c.consent_type === 'CLOUD_MEASUREMENT_STORAGE' && c.active)
}

export function withdrawStorageConsent(): Promise<{ consents: ConsentRecord[]; deleted_sessions: number }> {
  return api.post('/users/me/consents/CLOUD_MEASUREMENT_STORAGE/withdraw')
}

export interface SaveInput {
  algorithm: AlgorithmId
  estimate: HeartRateEstimate
  result: PipelineResult
  summary: AcquisitionSummary | null
  /** Pulse-rate variability and breathing rate for the same algorithm (experimental). */
  variability?: VariabilityResult
  startedAt: string
  endedAt: string
  consent: boolean
  /** Professional measuring a participant who has given active consent. */
  participantId?: string
}

const round = (v: number, digits: number) => Number(v.toFixed(digits))
const roundOrNull = (v: number | null, digits: number) => (v === null ? null : round(v, digits))

function variabilityPayload(v: VariabilityResult | undefined) {
  if (!v) return {}
  const { prv, respiration } = v
  return {
    prv: {
      status: prv.status,
      failure_reason: prv.failureReason,
      mean_ibi_ms: roundOrNull(prv.meanIbiMs, 2),
      sdnn_ms: roundOrNull(prv.sdnnMs, 2),
      rmssd_ms: roundOrNull(prv.rmssdMs, 2),
      pnn50_pct: roundOrNull(prv.pnn50Pct, 2),
      timing_noise_ms: prv.timingNoiseMs === null ? null : round(Math.min(prv.timingNoiseMs, 10_000), 2),
      rmssd_noise_floor_ms: prv.rmssdNoiseFloorMs === null ? null : round(Math.min(prv.rmssdNoiseFloorMs, 100_000), 2),
      beats: prv.beats,
      intervals_accepted: prv.intervalsAccepted,
      intervals_total: prv.intervalsTotal,
      artifact_fraction: round(prv.artifactFraction, 4),
    },
    respiration: {
      status: respiration.status,
      failure_reason: respiration.failureReason,
      rate_per_min: roundOrNull(respiration.ratePerMin, 2),
      am_rate_per_min: roundOrNull(respiration.modulations.find((m) => m.kind === 'AM')?.ratePerMin ?? null, 2),
      fm_rate_per_min: roundOrNull(respiration.modulations.find((m) => m.kind === 'FM')?.ratePerMin ?? null, 2),
    },
  }
}

export function buildMeasurementPayload(input: SaveInput) {
  const { estimate, result } = input
  const t0 = result.tMs[0]
  const c = DEFAULT_HEART_RATE_CONFIG
  return {
    consent: input.consent,
    ...(input.participantId ? { participant_id: input.participantId } : {}),
    started_at: input.startedAt,
    ended_at: input.endedAt,
    duration_seconds: round(Math.max(0.01, (input.summary?.durationMs ?? estimate.durationS * 1000) / 1000), 2),
    mean_frame_rate: input.summary?.meanCameraFps ? round(input.summary.meanCameraFps, 2) : null,
    algorithm: input.algorithm,
    algorithm_version: ENGINE_VERSION,
    heart_rate: {
      status: estimate.status,
      heart_rate_bpm: estimate.heartRateBpm,
      failure_reason: estimate.failureReason,
      confidence: round(estimate.confidence, 4),
      snr_db: estimate.snrDb === null ? null : round(estimate.snrDb, 2),
      coverage: round(estimate.coverage, 4),
      stability: estimate.stability === null ? null : round(estimate.stability, 4),
      peak_heart_rate_bpm: estimate.peakHeartRateBpm === null ? null : round(estimate.peakHeartRateBpm, 2),
      peak_agreement: estimate.peakAgreement,
      beats: estimate.beats,
    },
    ...variabilityPayload(input.variability),
    quality_windows: estimate.windows.map((w) => ({
      start_s: round((w.startMs - t0) / 1000, 3),
      end_s: round((w.endMs - t0) / 1000, 3),
      status: w.status,
      snr_db: w.snrDb === null ? null : round(Math.max(-100, Math.min(100, w.snrDb)), 2),
      heart_rate_bpm: w.heartRateBpm === null ? null : round(w.heartRateBpm, 2),
      motion_fraction: round(w.motionFraction, 4),
    })),
    parameters: {
      fs: result.fs,
      band_hz: result.band,
      window_s: c.windowS,
      step_s: c.stepS,
      min_window_snr_db: c.minWindowSnrDb,
    },
  }
}

export function saveMeasurement(input: SaveInput): Promise<SessionDetail> {
  return api.post<SessionDetail>('/measurements', buildMeasurementPayload(input))
}
