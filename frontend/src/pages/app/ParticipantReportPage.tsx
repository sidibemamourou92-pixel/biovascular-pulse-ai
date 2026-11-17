import { useQueries, useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'

import { Logo } from '@/components/brand/Logo'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
import { VALUE_STATUS } from '@/components/ui/StatusBadges'
import {
  getParticipant,
  getParticipantSession,
  listParticipantSessions,
  PARTICIPANTS_KEY,
} from '@/features/professional/api'
import { NotAvailable } from '@/features/professional/components/NotAvailable'
import { errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { describeFailureReason, formatDate, formatDateTime, formatNumber } from '@/lib/format'
import type { MetricType, MetricValue, SessionDetail } from '@/types/api'
import { PdfReportButton } from '@/features/billing/components/PdfReportButton'

const MAX_SESSIONS = 50

function val(s: SessionDetail, t: MetricType): MetricValue | undefined {
  return s.measurements.find((m) => m.metric_type === t)
}

function text(m: MetricValue | undefined, digits: number, unit = true) {
  if (!m || m.value === null || m.value_status === 'UNAVAILABLE') return '—'
  return `${formatNumber(m.value, digits)}${unit ? ` ${m.unit}` : ''} (${VALUE_STATUS[m.value_status].label})`
}

/** Printable participant report (print or "Save as PDF" from the browser). Derived values only. */
export function ParticipantReportPage() {
  const { participantId = '' } = useParams()
  const { user } = useAuth()
  const [includeName, setIncludeName] = useState(false)
  const enabled = !!user?.environments.includes('PROFESSIONAL')
  const participant = useQuery({
    queryKey: [...PARTICIPANTS_KEY, participantId],
    queryFn: () => getParticipant(participantId),
    enabled,
  })
  const list = useQuery({
    queryKey: ['participants', participantId, 'sessions'],
    queryFn: () => listParticipantSessions(participantId),
    enabled,
  })
  const ids = (list.data?.items ?? []).slice(0, MAX_SESSIONS).map((s) => s.id)
  const details = useQueries({
    queries: ids.map((sid) => ({
      queryKey: ['participants', participantId, 'sessions', sid],
      queryFn: () => getParticipantSession(participantId, sid),
    })),
  })
  if (!enabled) return <NotAvailable workspace="professional workspace" />
  if (participant.isPending || list.isPending || details.some((d) => d.isPending)) return <PageLoader />
  const error = participant.error ?? list.error ?? details.find((d) => d.error)?.error
  if (error) return <Alert tone="danger">{errorMessage(error)}</Alert>
  const p = participant.data!
  const sessions = details.map((d) => d.data as SessionDetail).sort((a, b) => a.started_at.localeCompare(b.started_at))
  const accepted = sessions
    .map((s) => val(s, 'HEART_RATE'))
    .filter((m): m is MetricValue => !!m && m.value !== null && m.value_status !== 'UNAVAILABLE')
    .map((m) => m.value as number)
  const completed = sessions.filter((s) => s.status === 'COMPLETED').length
  const profile = user!.professional_profile

  return (
    <article className="space-y-6 print:space-y-4 print:text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to={`/app/participants/${p.id}`}
          className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to {p.pseudonymous_code}
        </Link>
        <div className="flex flex-wrap items-center gap-4">
          <Checkbox
            label="Include the participant's name"
            checked={includeName}
            onChange={(e) => setIncludeName(e.target.checked)}
          />
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print or save as PDF
          </Button>
          <PdfReportButton
            path={`/reports/participants/${p.id}.pdf`}
            filename={`report-${p.pseudonymous_code}.pdf`}
            query={{ include_name: includeName ? 'true' : undefined }}
            label="Branded PDF"
          />
        </div>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <Logo />
          <h1 className="mt-4 font-display text-2xl font-semibold">Measurement report — {p.pseudonymous_code}</h1>
          {includeName && p.display_name && <p className="text-muted">{p.display_name}</p>}
        </div>
        <dl className="text-sm">
          <div className="flex gap-2">
            <dt className="text-muted">Prepared by</dt>
            <dd>
              {user!.full_name}
              {profile?.practice_name ? `, ${profile.practice_name}` : ''}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted">Generated</dt>
            <dd>{formatDateTime(new Date().toISOString())}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted">Consent</dt>
            <dd>
              {p.consent?.active
                ? `given ${formatDate(p.consent.granted_at)} (policy ${p.consent.policy_version})`
                : 'not active'}
            </dd>
          </div>
        </dl>
      </header>

      <section aria-labelledby="summary-title" className="space-y-2">
        <h2 id="summary-title" className="font-semibold">
          Summary
        </h2>
        <ul className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
          <li>
            Sessions: {sessions.length} ({completed} with a heart-rate estimate, {sessions.length - completed} without)
          </li>
          {sessions.length > 0 && (
            <li>
              Period: {formatDate(sessions[0].started_at)} – {formatDate(sessions[sessions.length - 1].started_at)}
            </li>
          )}
          {accepted.length > 0 && (
            <li>
              Heart rate (estimated): mean {formatNumber(accepted.reduce((a, b) => a + b, 0) / accepted.length, 0)} bpm,
              range {formatNumber(Math.min(...accepted), 0)}–{formatNumber(Math.max(...accepted), 0)} bpm
            </li>
          )}
          {(list.data?.total ?? 0) > MAX_SESSIONS && <li>Showing the {MAX_SESSIONS} most recent sessions.</li>}
        </ul>
      </section>

      <section aria-labelledby="sessions-title" className="space-y-2">
        <h2 id="sessions-title" className="font-semibold">
          Sessions
        </h2>
        <div className="overflow-x-auto rounded-xl border border-line print:overflow-visible">
          <table className="w-full text-left text-sm">
            <thead className="bg-raised text-xs text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Date
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Heart rate
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  PRV · RMSSD
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Breathing
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Quality
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sessions.map((s) => (
                <tr key={s.id} className="align-top break-inside-avoid">
                  <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(s.started_at)}</td>
                  <td className="px-3 py-2">
                    {text(val(s, 'HEART_RATE'), 0)}
                    {s.failure_reason && (
                      <span className="block text-xs text-muted">{describeFailureReason(s.failure_reason)}</span>
                    )}
                  </td>
                  <td className="px-3 py-2">{text(val(s, 'PRV_RMSSD'), 0)}</td>
                  <td className="px-3 py-2">{text(val(s, 'RESPIRATORY_RATE'), 1)}</td>
                  <td className="px-3 py-2">{s.quality_class ? s.quality_class.toLowerCase() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="space-y-1 border-t border-line pt-4 text-xs leading-relaxed text-muted">
        <p>
          Values are derived from webcam video processed on the device; no video was recorded or uploaded. Heart rate is
          a camera-based estimate (not yet validated against a reference device). Pulse-rate variability (PRV) is
          camera-derived and is not ECG-based heart-rate variability (HRV); PRV and breathing rate are experimental. “—”
          means no value was reported because the signal quality was insufficient.
        </p>
        <p>BioVascular Pulse AI is not a medical device and does not provide a diagnosis.</p>
      </footer>
    </article>
  )
}
