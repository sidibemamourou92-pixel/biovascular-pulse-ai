import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, ArrowLeft, Download, FileText, HeartPulse, Link2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { HeartRateTrend } from '@/components/dashboard/HeartRateTrend'
import { Alert } from '@/components/ui/Alert'
import { Button, buttonClasses } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { TextAreaField } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
import { QualityBadge, SessionStatusBadge, ValueStatusBadge } from '@/components/ui/StatusBadges'
import { downloadText } from '@/features/analysis/exportCsv'
import {
  createInvitation,
  deleteParticipant,
  exportParticipantCsv,
  getParticipant,
  hasActiveConsent,
  listParticipantSessions,
  PARTICIPANTS_KEY,
  updateParticipant,
  type Invitation,
  type Participant,
} from '@/features/professional/api'
import { ConsentStatusBadge } from '@/features/professional/components/ConsentStatusBadge'
import { InvitationLink } from '@/features/professional/components/InvitationLink'
import { ProfessionalNotAvailable } from '@/features/professional/components/NotAvailable'
import { SessionComparison } from '@/features/professional/components/SessionComparison'
import { professionalMessages } from '@/features/professional/i18n'
import { useT } from '@/i18n'
import { commonMessages } from '@/i18n/common'
import { sharedMessages } from '@/i18n/shared'
import { errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/cn'
import { describeFailureReason, formatDateTime, formatNumber } from '@/lib/format'
import type { DailyMetricPoint, SessionSummary } from '@/types/api'

function dailyHeartRate(sessions: SessionSummary[]): DailyMetricPoint[] {
  const days = new Map<string, number[]>()
  for (const s of sessions) {
    const hr = s.heart_rate
    if (s.status !== 'COMPLETED' || !hr || hr.value === null || hr.value_status === 'UNAVAILABLE') continue
    const d = new Date(s.started_at)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    days.set(key, [...(days.get(key) ?? []), hr.value])
  }
  return [...days.entries()]
    .sort(([x], [y]) => x.localeCompare(y))
    .map(([date, v]) => ({
      date,
      mean: v.reduce((a, b) => a + b, 0) / v.length,
      min: Math.min(...v),
      max: Math.max(...v),
      sessions: v.length,
    }))
}

function ConsentCard({ participant, onInvited }: { participant: Participant; onInvited: (i: Invitation) => void }) {
  const t = useT(professionalMessages)
  const queryClient = useQueryClient()
  const invite = useMutation({
    mutationFn: () => createInvitation(participant.id, false),
    onSuccess: (invitation) => {
      onInvited(invitation)
      void queryClient.invalidateQueries({ queryKey: PARTICIPANTS_KEY })
    },
  })
  const c = participant.consent
  return (
    <Card>
      <CardHeader title={t('detail.consent')} actions={<ConsentStatusBadge participant={participant} />} />
      <CardBody className="space-y-3 text-sm">
        {c?.active ? (
          <p className="text-muted">
            {t('detail.consentGiven', { date: formatDateTime(c.granted_at), version: c.policy_version ?? '—' })}
          </p>
        ) : participant.status === 'WITHDRAWN' ? (
          <p className="text-muted">{t('detail.consentWithdrawn', { date: formatDateTime(c?.withdrawn_at ?? null) })}</p>
        ) : (
          <p className="text-muted">
            {participant.invitation_pending
              ? t('detail.waitingValid', { date: formatDateTime(participant.invitation_expires_at) })
              : t('detail.waitingExpired')}
          </p>
        )}
        <Button variant="secondary" size="sm" loading={invite.isPending} onClick={() => invite.mutate()}>
          <Link2 className="h-4 w-4" aria-hidden="true" />
          {c?.active ? t('detail.replaceLink') : t('detail.newLink')}
        </Button>
        {invite.isError && <Alert tone="danger">{errorMessage(invite.error)}</Alert>}
      </CardBody>
    </Card>
  )
}

function DetailsCard({ participant }: { participant: Participant }) {
  const t = useT(professionalMessages)
  const queryClient = useQueryClient()
  const [notes, setNotes] = useState(participant.notes ?? '')
  const save = useMutation({
    mutationFn: () => updateParticipant(participant.id, { notes: notes.trim() || undefined }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: PARTICIPANTS_KEY }),
  })
  return (
    <Card>
      <CardHeader title={t('detail.details')} description={t('detail.detailsDescription')} />
      <CardBody className="space-y-3 text-sm">
        <dl className="grid gap-2 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted">{t('detail.name')}</dt>
            <dd>{participant.display_name ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t('detail.email')}</dt>
            <dd className="break-all">{participant.contact_email ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t('detail.birthYear')}</dt>
            <dd>{participant.birth_year ?? '—'}</dd>
          </div>
        </dl>
        <TextAreaField
          label={t('detail.notes')}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={2000}
        />
        <div className="flex items-center gap-3">
          <Button size="sm" variant="secondary" loading={save.isPending} onClick={() => save.mutate()}>
            {t('detail.saveNotes')}
          </Button>
          {save.isSuccess && <span className="text-xs text-muted">{t('detail.saved')}</span>}
        </div>
        {save.isError && <Alert tone="danger">{errorMessage(save.error)}</Alert>}
      </CardBody>
    </Card>
  )
}

function SessionsCard({ participant }: { participant: Participant }) {
  const t = useT(professionalMessages)
  const tc = useT(commonMessages)
  const [selected, setSelected] = useState<string[]>([])
  const [exportError, setExportError] = useState<string | null>(null)
  const sessions = useQuery({
    queryKey: ['participants', participant.id, 'sessions'],
    queryFn: () => listParticipantSessions(participant.id),
  })
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id].slice(-2)))
  const exportCsv = async () => {
    setExportError(null)
    try {
      downloadText(`participant-${participant.pseudonymous_code}.csv`, await exportParticipantCsv(participant.id))
    } catch (e) {
      setExportError(errorMessage(e))
    }
  }
  const items = sessions.data?.items ?? []
  return (
    <Card>
      <CardHeader
        title={t('detail.sessions')}
        description={t('detail.sessionsDescription')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={exportCsv} disabled={items.length === 0}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('detail.exportCsv')}
            </Button>
            <Link
              to={`/app/participants/${participant.id}/report`}
              className={buttonClasses(
                'secondary',
                'sm',
                items.length === 0 ? 'pointer-events-none opacity-50' : undefined,
              )}
              aria-disabled={items.length === 0}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              {t('detail.report')}
            </Link>
          </div>
        }
      />
      <CardBody className="space-y-5">
        {exportError && <Alert tone="danger">{exportError}</Alert>}
        {sessions.isPending ? (
          <PageLoader />
        ) : sessions.isError ? (
          <Alert tone="danger">{errorMessage(sessions.error)}</Alert>
        ) : items.length === 0 ? (
          <EmptyState icon={HeartPulse} title={t('detail.emptyTitle')}>
            {t('detail.emptyText')}
          </EmptyState>
        ) : (
          <>
            {dailyHeartRate(items).length > 1 && <HeartRateTrend points={dailyHeartRate(items)} />}
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-start text-sm">
                <caption className="sr-only">{t('detail.caption')}</caption>
                <thead className="bg-raised text-xs text-muted">
                  <tr>
                    <th scope="col" className="w-10 px-3 py-2.5 font-medium">
                      <span className="sr-only">{t('detail.compare')}</span>
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      {tc('sessionTable.date')}
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      {tc('sessionTable.status')}
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      {tc('sessionTable.heartRate')}
                    </th>
                    <th scope="col" className="hidden px-3 py-2.5 font-medium md:table-cell">
                      {tc('sessionTable.quality')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((s) => {
                    const hr = s.heart_rate
                    const hasHr = hr && hr.value !== null && hr.value_status !== 'UNAVAILABLE'
                    return (
                      <tr key={s.id} className={cn('align-top', selected.includes(s.id) && 'bg-cyan/5')}>
                        <td className="px-3 py-3">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-cyan"
                            checked={selected.includes(s.id)}
                            onChange={() => toggle(s.id)}
                            aria-label={t('detail.compareSession', { date: formatDateTime(s.started_at) })}
                          />
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">{formatDateTime(s.started_at)}</td>
                        <td className="px-3 py-3">
                          <SessionStatusBadge status={s.status} />
                          {s.failure_reason && (
                            <p className="mt-1 text-xs text-muted">{describeFailureReason(s.failure_reason)}</p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="tabular-nums">{hasHr ? `${formatNumber(hr!.value!, 0)} bpm` : '—'}</span>
                            <ValueStatusBadge status={hasHr ? hr!.value_status : 'UNAVAILABLE'} />
                          </span>
                        </td>
                        <td className="hidden px-3 py-3 md:table-cell">
                          <QualityBadge quality={s.quality_class} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {selected.length === 2 ? (
              <SessionComparison participantId={participant.id} sessionIds={[selected[0], selected[1]]} />
            ) : (
              <p className="text-xs text-muted">
                {selected.length === 1 ? t('detail.selectOneMore') : t('detail.selectTwo')}
              </p>
            )}
          </>
        )}
      </CardBody>
    </Card>
  )
}

export function ParticipantDetailPage() {
  const { participantId = '' } = useParams()
  const { user } = useAuth()
  const t = useT(professionalMessages)
  const ts = useT(sharedMessages)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [invitation, setInvitation] = useState<Invitation | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const enabled = !!user?.environments.includes('PROFESSIONAL')
  const participant = useQuery({
    queryKey: [...PARTICIPANTS_KEY, participantId],
    queryFn: () => getParticipant(participantId),
    enabled,
  })
  const remove = useMutation({
    mutationFn: () => deleteParticipant(participantId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PARTICIPANTS_KEY })
      navigate('/app/participants', { replace: true })
    },
  })
  if (!enabled) return <ProfessionalNotAvailable />
  if (participant.isPending) return <PageLoader />
  if (participant.isError) return <Alert tone="danger">{errorMessage(participant.error)}</Alert>
  const p = participant.data
  const active = hasActiveConsent(p)

  return (
    <div className="space-y-6">
      <Link to="/app/participants" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
        {t('detail.back')}
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold sm:text-3xl">{p.pseudonymous_code}</h1>
          <p className="text-muted">{p.display_name ?? t('detail.noName')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {active ? (
            <Link to={`/app/analysis?participant=${p.id}`} className={buttonClasses('primary', 'md')}>
              <Activity className="h-4 w-4" aria-hidden="true" />
              {t('detail.measure')}
            </Link>
          ) : (
            <Button disabled title={t('detail.measureDisabled')}>
              <Activity className="h-4 w-4" aria-hidden="true" />
              {t('detail.measure')}
            </Button>
          )}
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {ts('actions.delete')}
          </Button>
        </div>
      </header>

      {invitation && <InvitationLink invitation={invitation} />}
      <div className="grid gap-6 lg:grid-cols-2">
        <ConsentCard participant={p} onInvited={setInvitation} />
        <DetailsCard participant={p} />
      </div>
      {active ? (
        <SessionsCard participant={p} />
      ) : (
        <Card>
          <CardHeader title={t('detail.sessions')} />
          <CardBody>
            <EmptyState icon={HeartPulse} title={t('detail.noAccessTitle')}>
              {t('detail.noAccessText')}
            </EmptyState>
          </CardBody>
        </Card>
      )}

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t('detail.deleteTitle', { code: p.pseudonymous_code })}
        description={t('detail.deleteText')}
      >
        {remove.isError && (
          <Alert tone="danger" className="mb-4">
            {errorMessage(remove.error)}
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
            {ts('actions.cancel')}
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
            {t('detail.deleteConfirm')}
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
