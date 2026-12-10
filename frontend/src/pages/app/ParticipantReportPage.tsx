import { useQueries, useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'

import { Logo } from '@/components/brand/Logo'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
import { valueStatusText } from '@/components/ui/StatusBadges'
import {
  getParticipant,
  getParticipantSession,
  listParticipantSessions,
  PARTICIPANTS_KEY,
} from '@/features/professional/api'
import { ProfessionalNotAvailable } from '@/features/professional/components/NotAvailable'
import { professionalMessages } from '@/features/professional/i18n'
import { useT } from '@/i18n'
import { errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { describeFailureReason, formatDate, formatDateTime, formatNumber } from '@/lib/format'
import type { MetricType, MetricValue, SessionDetail } from '@/types/api'
import { PdfReportButton } from '@/features/billing/components/PdfReportButton'

const MAX_SESSIONS = 50

function val(s: SessionDetail, type: MetricType): MetricValue | undefined {
  return s.measurements.find((m) => m.metric_type === type)
}

function text(m: MetricValue | undefined, digits: number, unit = true) {
  if (!m || m.value === null || m.value_status === 'UNAVAILABLE') return '—'
  return `${formatNumber(m.value, digits)}${unit ? ` ${m.unit}` : ''} (${valueStatusText(m.value_status).label})`
}

/** Printable participant report (print or "Save as PDF" from the browser). Derived values only. */
export function ParticipantReportPage() {
  const { participantId = '' } = useParams()
  const { user } = useAuth()
  const t = useT(professionalMessages)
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
  if (!enabled) return <ProfessionalNotAvailable />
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
          <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
          {t('report.back', { code: p.pseudonymous_code })}
        </Link>
        <div className="flex flex-wrap items-center gap-4">
          <Checkbox
            label={t('report.includeName')}
            checked={includeName}
            onChange={(e) => setIncludeName(e.target.checked)}
          />
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            {t('report.print')}
          </Button>
          <PdfReportButton
            path={`/reports/participants/${p.id}.pdf`}
            filename={`report-${p.pseudonymous_code}.pdf`}
            query={{ include_name: includeName ? 'true' : undefined }}
            label={t('report.branded')}
          />
        </div>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <Logo />
          <h1 className="mt-4 font-display text-2xl font-semibold">{t('report.title', { code: p.pseudonymous_code })}</h1>
          {includeName && p.display_name && <p className="text-muted">{p.display_name}</p>}
        </div>
        <dl className="text-sm">
          <div className="flex gap-2">
            <dt className="text-muted">{t('report.preparedBy')}</dt>
            <dd>
              {user!.full_name}
              {profile?.practice_name ? `, ${profile.practice_name}` : ''}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted">{t('report.generated')}</dt>
            <dd>{formatDateTime(new Date().toISOString())}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted">{t('report.consent')}</dt>
            <dd>
              {p.consent?.active
                ? t('report.consentGiven', { date: formatDate(p.consent.granted_at), version: p.consent.policy_version ?? '—' })
                : t('report.consentInactive')}
            </dd>
          </div>
        </dl>
      </header>

      <section aria-labelledby="summary-title" className="space-y-2">
        <h2 id="summary-title" className="font-semibold">
          {t('report.summary')}
        </h2>
        <ul className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
          <li>
            {t('report.sessionsLine', { total: sessions.length, withHr: completed, without: sessions.length - completed })}
          </li>
          {sessions.length > 0 && (
            <li>
              {t('report.period', {
                from: formatDate(sessions[0].started_at),
                to: formatDate(sessions[sessions.length - 1].started_at),
              })}
            </li>
          )}
          {accepted.length > 0 && (
            <li>
              {t('report.heartRate', {
                mean: formatNumber(accepted.reduce((a, b) => a + b, 0) / accepted.length, 0),
                min: formatNumber(Math.min(...accepted), 0),
                max: formatNumber(Math.max(...accepted), 0),
              })}
            </li>
          )}
          {(list.data?.total ?? 0) > MAX_SESSIONS && <li>{t('report.showing', { count: MAX_SESSIONS })}</li>}
        </ul>
      </section>

      <section aria-labelledby="sessions-title" className="space-y-2">
        <h2 id="sessions-title" className="font-semibold">
          {t('report.sessions')}
        </h2>
        <div className="overflow-x-auto rounded-xl border border-line print:overflow-visible">
          <table className="w-full text-start text-sm">
            <thead className="bg-raised text-xs text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('report.date')}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('report.hr')}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('report.prv')}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('report.breathing')}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('report.quality')}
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
                  <td className="px-3 py-2">{s.quality_class ? t(`report.qualityClass.${s.quality_class}`) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="space-y-1 border-t border-line pt-4 text-xs leading-relaxed text-muted">
        <p>{t('report.footer')}</p>
        <p>{t('report.notDevice')}</p>
      </footer>
    </article>
  )
}
