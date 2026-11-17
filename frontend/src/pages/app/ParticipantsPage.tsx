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
import { NotAvailable } from '@/features/professional/components/NotAvailable'

function AddParticipantDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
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
      title={created ? `Participant ${created.participant.pseudonymous_code} added` : 'Add a participant'}
      description={
        created
          ? 'Measurements can be recorded once the participant has given consent through this link.'
          : 'Only a pseudonymous code is required. Name, email and notes are optional and encrypted at rest.'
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
              Open participant
            </Link>
            <Button onClick={close}>Done</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <TextField
            label="Pseudonymous code"
            hint="Leave empty to generate one (for example P-7K3QX)."
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            error={fieldErrors.pseudonymous_code}
            maxLength={32}
          />
          <TextField
            label="Name (optional)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            error={fieldErrors.display_name}
            maxLength={120}
          />
          <TextField
            label="Email (optional)"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            error={fieldErrors.contact_email}
          />
          <TextField
            label="Birth year (optional)"
            inputMode="numeric"
            value={form.birthYear}
            onChange={(e) => setForm({ ...form, birthYear: e.target.value.replace(/\D/g, '').slice(0, 4) })}
            error={fieldErrors.birth_year}
          />
          <TextAreaField
            label="Notes (optional)"
            rows={3}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            error={fieldErrors.notes}
            maxLength={2000}
          />
          <Checkbox
            label="Email the consent link to this address"
            checked={form.sendEmail}
            disabled={!form.email.trim()}
            onChange={(e) => setForm({ ...form, sendEmail: e.target.checked })}
          />
          {create.isError && Object.keys(fieldErrors).length === 0 && (
            <Alert tone="danger">{errorMessage(create.error)}</Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending}>
              Add and create consent link
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

export function ParticipantsPage() {
  const { user } = useAuth()
  const [adding, setAdding] = useState(false)
  const enabled = !!user?.environments.includes('PROFESSIONAL')
  const participants = useQuery({ queryKey: PARTICIPANTS_KEY, queryFn: listParticipants, enabled })
  if (!enabled) return <NotAvailable workspace="professional workspace" />

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-semibold sm:text-3xl">Participants</h1>
            <Badge tone="cyan">Professional</Badge>
          </div>
          <p className="text-muted">People you measure with their explicit, revocable consent.</p>
        </div>
        <Button onClick={() => setAdding(true)}>
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Add participant
        </Button>
      </header>

      <Alert tone="info" title="Consent first">
        Each participant decides through their own private link. You can record and see their measurements only while
        their consent is active; if they withdraw it, their stored measurements are deleted.
      </Alert>

      <Card>
        <CardHeader title="All participants" />
        <CardBody>
          {participants.isPending ? (
            <PageLoader />
          ) : participants.isError ? (
            <Alert tone="danger">{errorMessage(participants.error)}</Alert>
          ) : participants.data.length === 0 ? (
            <EmptyState icon={Users} title="No participants yet">
              Add a participant to create their consent link.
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
                        {p.display_name && <span className="ml-2 font-normal text-muted">{p.display_name}</span>}
                      </span>
                      <span className="block text-xs text-muted">
                        {p.consent?.active
                          ? `${p.session_count ?? 0} session${p.session_count === 1 ? '' : 's'}${
                              p.last_session_at ? ` · last ${formatDateTime(p.last_session_at)}` : ''
                            }`
                          : `Added ${formatDate(p.created_at)}`}
                      </span>
                    </span>
                    <ConsentStatusBadge participant={p} />
                    <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 flex items-start gap-2 text-xs text-muted">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green" aria-hidden="true" />
            Names, emails and notes are encrypted at rest. Exports and reports use the pseudonymous code.
          </p>
        </CardBody>
      </Card>
      <AddParticipantDialog open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}
