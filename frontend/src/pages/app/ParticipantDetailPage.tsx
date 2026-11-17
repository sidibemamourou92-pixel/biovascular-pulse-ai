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
import { NotAvailable } from '@/features/professional/components/NotAvailable'
import { SessionComparison } from '@/features/professional/components/SessionComparison'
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
      <CardHeader title="Consent" actions={<ConsentStatusBadge participant={participant} />} />
      <CardBody className="space-y-3 text-sm">
        {c?.active ? (
          <p className="text-muted">
            Given by the participant on {formatDateTime(c.granted_at)} (policy {c.policy_version}). They can withdraw it
            at any time with their private link; their measurements would then be deleted.
          </p>
        ) : participant.status === 'WITHDRAWN' ? (
          <p className="text-muted">
            Withdrawn on {formatDateTime(c?.withdrawn_at ?? null)}. Their stored measurements were deleted. You can send
            a new link to ask again.
          </p>
        ) : (
          <p className="text-muted">
            Waiting for the participant to respond
            {participant.invitation_pending
              ? ` (link valid until ${formatDateTime(participant.invitation_expires_at)})`
              : ' — the link has expired'}
            . No measurement can be recorded or viewed until they consent.
          </p>
        )}
        <Button variant="secondary" size="sm" loading={invite.isPending} onClick={() => invite.mutate()}>
          <Link2 className="h-4 w-4" aria-hidden="true" />
          {c?.active ? 'Replace their private link' : 'Create a new consent link'}
        </Button>
        {invite.isError && <Alert tone="danger">{errorMessage(invite.error)}</Alert>}
      </CardBody>
    </Card>
  )
}

function DetailsCard({ participant }: { participant: Participant }) {
  const queryClient = useQueryClient()
  const [notes, setNotes] = useState(participant.notes ?? '')
  const save = useMutation({
    mutationFn: () => updateParticipant(participant.id, { notes: notes.trim() || undefined }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: PARTICIPANTS_KEY }),
  })
  return (
    <Card>
      <CardHeader title="Details" description="Encrypted at rest; never included in exports or reports by default." />
      <CardBody className="space-y-3 text-sm">
        <dl className="grid gap-2 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted">Name</dt>
            <dd>{participant.display_name ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Email</dt>
            <dd className="break-all">{participant.contact_email ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Birth year</dt>
            <dd>{participant.birth_year ?? '—'}</dd>
          </div>
        </dl>
        <TextAreaField
          label="Notes"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={2000}
        />
        <div className="flex items-center gap-3">
          <Button size="sm" variant="secondary" loading={save.isPending} onClick={() => save.mutate()}>
            Save notes
          </Button>
          {save.isSuccess && <span className="text-xs text-muted">Saved.</span>}
        </div>
        {save.isError && <Alert tone="danger">{errorMessage(save.error)}</Alert>}
      </CardBody>
    </Card>
  )
}

function SessionsCard({ participant }: { participant: Participant }) {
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
        title="Sessions"
        description="Select two sessions to compare them."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={exportCsv} disabled={items.length === 0}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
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
              Printable report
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
          <EmptyState icon={HeartPulse} title="No sessions yet">
            Record a session with this participant from live analysis.
          </EmptyState>
        ) : (
          <>
            {dailyHeartRate(items).length > 1 && <HeartRateTrend points={dailyHeartRate(items)} />}
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Participant sessions</caption>
                <thead className="bg-raised text-xs text-muted">
                  <tr>
                    <th scope="col" className="w-10 px-3 py-2.5 font-medium">
                      <span className="sr-only">Compare</span>
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Date
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Heart rate
                    </th>
                    <th scope="col" className="hidden px-3 py-2.5 font-medium md:table-cell">
                      Signal quality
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
                            aria-label={`Compare session of ${formatDateTime(s.started_at)}`}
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
                {selected.length === 1 ? 'Select one more session to compare.' : 'Select two sessions to compare.'}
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
  if (!enabled) return <NotAvailable workspace="professional workspace" />
  if (participant.isPending) return <PageLoader />
  if (participant.isError) return <Alert tone="danger">{errorMessage(participant.error)}</Alert>
  const p = participant.data
  const active = hasActiveConsent(p)

  return (
    <div className="space-y-6">
      <Link to="/app/participants" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Participants
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold sm:text-3xl">{p.pseudonymous_code}</h1>
          <p className="text-muted">{p.display_name ?? 'No name recorded'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {active ? (
            <Link to={`/app/analysis?participant=${p.id}`} className={buttonClasses('primary', 'md')}>
              <Activity className="h-4 w-4" aria-hidden="true" />
              Measure this participant
            </Link>
          ) : (
            <Button disabled title="Available once the participant has given consent">
              <Activity className="h-4 w-4" aria-hidden="true" />
              Measure this participant
            </Button>
          )}
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete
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
          <CardHeader title="Sessions" />
          <CardBody>
            <EmptyState icon={HeartPulse} title="Not accessible without consent">
              Measurements can only be recorded and viewed while the participant&apos;s consent is active.
            </EmptyState>
          </CardBody>
        </Card>
      )}

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={`Delete ${p.pseudonymous_code}?`}
        description="The participant, their consent records and all their measurements are permanently deleted."
      >
        {remove.isError && (
          <Alert tone="danger" className="mb-4">
            {errorMessage(remove.error)}
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
            Cancel
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
            Delete permanently
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
