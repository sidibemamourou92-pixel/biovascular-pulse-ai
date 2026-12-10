import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, ShieldCheck, UserPlus, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Checkbox, TextAreaField, TextField } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
import { professionalMessages } from '@/features/professional/i18n'
import { useT } from '@/i18n'
import { sharedMessages } from '@/i18n/shared'
import { ApiError, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { formatDate, formatDateTime } from '@/lib/format'
import {
  createParticipant,
  listParticipants,
  PARTICIPANTS_KEY,
  type Invitation,
  type Participant,
} from '@/features/professional/api'
import { ConsentStatusBadge } from '@/features/professional/components/ConsentStatusBadge'
import { InvitationLink } from '@/features/professional/components/InvitationLink'
import { ProfessionalNotAvailable } from '@/features/professional/components/NotAvailable'

function AddParticipantDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT(professionalMessages)
  const ts = useT(sharedMessages)
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ code: '', name: '', email: '', birthYear: '', notes: '', sendEmail: false })
  const [created, setCreated] = useState<{ participant: Participant; invitation: Invitation } | null>(null)
  const create = useMutation({
    mutationFn: () =>
      createParticipant({
        pseudonymous_code: form.code.trim() || undefined,
        display_name: form.name.trim() || undefined,
        contact_email: form.email.trim() || undefined,
        birth_year: form.birthYear ? Number(form.birthYear) : undefined,
        notes: form.notes.trim() || undefined,
        send_invitation_email: form.sendEmail && !!form.email.trim(),
      }),
    onSuccess: (data) => {
      setCreated(data)
      void queryClient.invalidateQueries({ queryKey: PARTICIPANTS_KEY })
    },
  })
  const fieldErrors = create.error instanceof ApiError ? create.error.fieldErrors : {}
  const close = () => {
    setCreated(null)
    setForm({ code: '', name: '', email: '', birthYear: '', notes: '', sendEmail: false })
    create.reset()
    onClose()
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    create.mutate()
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title={created ? t('addDialog.addedTitle', { code: created.participant.pseudonymous_code }) : t('addDialog.title')}
      description={
        created
          ? t('addDialog.addedDescription')
          : t('addDialog.description')
      }
    >
      {created ? (
        <div className="space-y-4">
          <InvitationLink invitation={created.invitation} />
          <div className="flex justify-end gap-2">
            <Link
              to={`/app/participants/${created.participant.id}`}
              className="text-sm font-medium text-cyan hover:underline"
            >
              {t('addDialog.open')}
            </Link>
            <Button onClick={close}>{t('addDialog.done')}</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <TextField
            label={t('addDialog.code')}
            hint={t('addDialog.codeHint')}
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            error={fieldErrors.pseudonymous_code}
            maxLength={32}
          />
          <TextField
            label={t('addDialog.name')}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            error={fieldErrors.display_name}
            maxLength={120}
          />
          <TextField
            label={t('addDialog.email')}
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            error={fieldErrors.contact_email}
          />
          <TextField
            label={t('addDialog.birthYear')}
            inputMode="numeric"
            value={form.birthYear}
            onChange={(e) => setForm({ ...form, birthYear: e.target.value.replace(/\D/g, '').slice(0, 4) })}
            error={fieldErrors.birth_year}
          />
          <TextAreaField
            label={t('addDialog.notes')}
            rows={3}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            error={fieldErrors.notes}
            maxLength={2000}
          />
          <Checkbox
            label={t('addDialog.sendEmail')}
            checked={form.sendEmail}
            disabled={!form.email.trim()}
            onChange={(e) => setForm({ ...form, sendEmail: e.target.checked })}
          />
          {create.isError && Object.keys(fieldErrors).length === 0 && (
            <Alert tone="danger">{errorMessage(create.error)}</Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close}>
              {ts('actions.cancel')}
            </Button>
            <Button type="submit" loading={create.isPending}>
              {t('addDialog.submit')}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

export function ParticipantsPage() {
  const { user } = useAuth()
  const t = useT(professionalMessages)
  const [adding, setAdding] = useState(false)
  const enabled = !!user?.environments.includes('PROFESSIONAL')
  const participants = useQuery({ queryKey: PARTICIPANTS_KEY, queryFn: listParticipants, enabled })
  if (!enabled) return <ProfessionalNotAvailable />

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-semibold sm:text-3xl">{t('list.title')}</h1>
            <Badge tone="cyan">{t('list.badge')}</Badge>
          </div>
          <p className="text-muted">{t('list.subtitle')}</p>
        </div>
        <Button onClick={() => setAdding(true)}>
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          {t('list.add')}
        </Button>
      </header>

      <Alert tone="info" title={t('list.consentTitle')}>
        {t('list.consentText')}
      </Alert>

      <Card>
        <CardHeader title={t('list.all')} />
        <CardBody>
          {participants.isPending ? (
            <PageLoader />
          ) : participants.isError ? (
            <Alert tone="danger">{errorMessage(participants.error)}</Alert>
          ) : participants.data.length === 0 ? (
            <EmptyState icon={Users} title={t('list.emptyTitle')}>
              {t('list.emptyText')}
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {participants.data.map((p) => (
                <li key={p.id}>
                  <Link
                    to={`/app/participants/${p.id}`}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-raised/60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">
                        {p.pseudonymous_code}
                        {p.display_name && <span className="ms-2 font-normal text-muted">{p.display_name}</span>}
                      </span>
                      <span className="block text-xs text-muted">
                        {p.consent?.active
                          ? `${t('list.sessions', { count: p.session_count ?? 0 })}${
                              p.last_session_at ? ` · ${t('list.last', { date: formatDateTime(p.last_session_at) })}` : ''
                            }`
                          : t('list.added', { date: formatDate(p.created_at) })}
                      </span>
                    </span>
                    <ConsentStatusBadge participant={p} />
                    <ChevronRight className="h-4 w-4 text-muted rtl:-scale-x-100" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 flex items-start gap-2 text-xs text-muted">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green" aria-hidden="true" />
            {t('list.encrypted')}
          </p>
        </CardBody>
      </Card>
      <AddParticipantDialog open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}
