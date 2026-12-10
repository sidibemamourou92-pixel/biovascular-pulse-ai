import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, UserMinus, UserPlus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { Checkbox, SelectField, TextField } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
import { useT } from '@/i18n'
import { sharedMessages } from '@/i18n/shared'
import { errorMessage } from '@/lib/api'
import { useOptionalUser } from '@/lib/auth'
import { formatDate, formatDateTime } from '@/lib/format'
import type { OrgMemberRole, OrganizationMember } from '@/types/api'

import {
  createInvitation,
  listDepartments,
  listInvitations,
  listMembers,
  orgKeys,
  removeMember,
  revokeInvitation,
  updateMember,
  type Department,
  type OrgInvitationCreated,
} from '../api'
import { organizationMessages } from '../i18n'
import { ShownOnce } from './ShownOnce'

const NO_DEPARTMENT = ''

function InviteForm({ organizationId, departments }: { organizationId: string; departments: Department[] }) {
  const t = useT(organizationMessages)
  const queryClient = useQueryClient()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<OrgMemberRole>('MEMBER')
  const [departmentId, setDepartmentId] = useState(NO_DEPARTMENT)
  const [sendEmail, setSendEmail] = useState(true)
  const [created, setCreated] = useState<OrgInvitationCreated | null>(null)
  const invite = useMutation({
    mutationFn: () =>
      createInvitation(organizationId, {
        email: email.trim(),
        role,
        department_id: departmentId || null,
        send_email: sendEmail,
      }),
    onSuccess: (data) => {
      setCreated(data)
      setEmail('')
      void queryClient.invalidateQueries({ queryKey: orgKeys.invitations(organizationId) })
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (email.trim()) invite.mutate()
  }
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label={t('members.email')}
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <SelectField label={t('members.role')} value={role} onChange={(e) => setRole(e.target.value as OrgMemberRole)}>
          <option value="MEMBER">{t('page.roles.MEMBER')}</option>
          <option value="ADMIN">{t('page.roles.ADMIN')}</option>
        </SelectField>
        <SelectField label={t('members.department')} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
          <option value={NO_DEPARTMENT}>{t('members.none')}</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </SelectField>
      </div>
      <Checkbox label={t('members.sendEmail')} checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />
      {invite.isError && <Alert tone="danger">{errorMessage(invite.error)}</Alert>}
      <Button type="submit" loading={invite.isPending} disabled={!email.trim()}>
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        {t('members.create')}
      </Button>
      {created && (
        <ShownOnce label={t('members.linkFor', { email: created.email })} value={created.url}>
          {t('members.linkHelp', { date: formatDateTime(created.expires_at) })}
          {created.emailed && (
            <span className="mt-1 flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              {t('members.emailed')}
            </span>
          )}
        </ShownOnce>
      )}
    </form>
  )
}

function PendingInvitations({ organizationId }: { organizationId: string }) {
  const t = useT(organizationMessages)
  const queryClient = useQueryClient()
  const invitations = useQuery({
    queryKey: orgKeys.invitations(organizationId),
    queryFn: () => listInvitations(organizationId),
  })
  const revoke = useMutation({
    mutationFn: (id: string) => revokeInvitation(organizationId, id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: orgKeys.invitations(organizationId) }),
  })
  if (invitations.isPending) return <PageLoader />
  if (invitations.isError) return <Alert tone="danger">{errorMessage(invitations.error)}</Alert>
  if (invitations.data.length === 0) return <p className="text-sm text-muted">{t('members.noPending')}</p>
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {invitations.data.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
          <span className="min-w-0">
            <span className="font-medium break-all">{i.email}</span>
            <span className="block text-xs text-muted">
              {t(`page.roles.${i.role}`)}
              {i.department && ` · ${i.department}`} · {t('members.expires', { date: formatDateTime(i.expires_at) })}
            </span>
          </span>
          <Button
            variant="ghost"
            size="sm"
            loading={revoke.isPending && revoke.variables === i.id}
            onClick={() => revoke.mutate(i.id)}
            aria-label={t('members.revokeFor', { email: i.email })}
          >
            <X className="h-4 w-4" aria-hidden="true" />
            {t('members.revoke')}
          </Button>
        </li>
      ))}
    </ul>
  )
}

function MemberRow({
  member,
  organizationId,
  departments,
  onRemove,
  isSelf,
}: {
  member: OrganizationMember
  organizationId: string
  departments: Department[]
  onRemove: (m: OrganizationMember) => void
  isSelf: boolean
}) {
  const t = useT(organizationMessages)
  const queryClient = useQueryClient()
  const update = useMutation({
    mutationFn: (body: Parameters<typeof updateMember>[2]) => updateMember(organizationId, member.id, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: orgKeys.members(organizationId) })
      void queryClient.invalidateQueries({ queryKey: orgKeys.departments(organizationId) })
    },
  })
  const departmentId = departments.find((d) => d.name === member.department)?.id ?? NO_DEPARTMENT
  return (
    <tr className="align-top">
      <td className="px-3 py-3">
        <p className="font-medium">{member.full_name}</p>
        <p className="text-xs break-all text-muted">{member.email}</p>
        <p className="mt-0.5 text-xs text-muted">{t('members.joined', { date: formatDate(member.joined_at) })}</p>
        {update.isError && <p className="mt-1 text-xs text-danger">{errorMessage(update.error)}</p>}
      </td>
      <td className="px-3 py-3">
        <label className="sr-only" htmlFor={`role-${member.id}`}>
          {t('members.roleOf', { name: member.full_name })}
        </label>
        <select
          id={`role-${member.id}`}
          value={member.role}
          disabled={update.isPending}
          onChange={(e) => update.mutate({ role: e.target.value as OrgMemberRole })}
          className="h-9 rounded-lg border border-line bg-canvas px-2 text-sm"
        >
          <option value="MEMBER">{t('page.roles.MEMBER')}</option>
          <option value="ADMIN">{t('page.roles.ADMIN')}</option>
        </select>
      </td>
      <td className="hidden px-3 py-3 sm:table-cell">
        <label className="sr-only" htmlFor={`dept-${member.id}`}>
          {t('members.departmentOf', { name: member.full_name })}
        </label>
        <select
          id={`dept-${member.id}`}
          value={departmentId}
          disabled={update.isPending}
          onChange={(e) =>
            update.mutate(e.target.value ? { department_id: e.target.value } : { clear_department: true })
          }
          className="h-9 max-w-44 rounded-lg border border-line bg-canvas px-2 text-sm"
        >
          <option value={NO_DEPARTMENT}>{t('members.none')}</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-3 text-end">
        {isSelf ? (
          <span className="text-xs text-muted">{t('members.you')}</span>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRemove(member)}
            aria-label={t('members.removeLabel', { name: member.full_name })}
          >
            <UserMinus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">{t('members.remove')}</span>
          </Button>
        )}
      </td>
    </tr>
  )
}

export function MembersPanel({ organizationId }: { organizationId: string }) {
  const t = useT(organizationMessages)
  const ts = useT(sharedMessages)
  const queryClient = useQueryClient()
  const me = useOptionalUser()
  const [removing, setRemoving] = useState<OrganizationMember | null>(null)
  const members = useQuery({ queryKey: orgKeys.members(organizationId), queryFn: () => listMembers(organizationId) })
  const departments = useQuery({
    queryKey: orgKeys.departments(organizationId),
    queryFn: () => listDepartments(organizationId),
  })
  const remove = useMutation({
    mutationFn: (memberId: string) => removeMember(organizationId, memberId),
    onSuccess: () => {
      setRemoving(null)
      void queryClient.invalidateQueries({ queryKey: orgKeys.members(organizationId) })
      void queryClient.invalidateQueries({ queryKey: orgKeys.all })
    },
  })
  const departmentList = departments.data ?? []

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title={t('members.inviteTitle')} description={t('members.inviteDescription')} />
        <CardBody>
          <InviteForm organizationId={organizationId} departments={departmentList} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('members.pendingTitle')} />
        <CardBody>
          <PendingInvitations organizationId={organizationId} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('members.title')} description={t('members.description')} />
        <CardBody>
          {members.isPending ? (
            <PageLoader />
          ) : members.isError ? (
            <Alert tone="danger">{errorMessage(members.error)}</Alert>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-start text-sm">
                <caption className="sr-only">{t('members.caption')}</caption>
                <thead className="bg-raised text-xs text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 text-start font-medium">
                      {t('members.member')}
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-start font-medium">
                      {t('members.role')}
                    </th>
                    <th scope="col" className="hidden px-3 py-2.5 text-start font-medium sm:table-cell">
                      {t('members.department')}
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      <span className="sr-only">{t('members.actions')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {members.data.map((m) => (
                    <MemberRow
                      key={m.id}
                      member={m}
                      organizationId={organizationId}
                      departments={departmentList}
                      onRemove={setRemoving}
                      isSelf={m.user_id === me?.id}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {members.data && <p className="mt-3 text-xs text-muted">{t('members.count', { count: members.data.length })}</p>}
        </CardBody>
      </Card>

      <Dialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={t('members.removeTitle', { name: removing?.full_name ?? '' })}
        description={t('members.removeText')}
      >
        {remove.isError && (
          <Alert tone="danger" className="mb-4">
            {errorMessage(remove.error)}
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRemoving(null)}>
            {ts('actions.cancel')}
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={() => removing && remove.mutate(removing.id)}>
            {t('members.removeConfirm')}
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
