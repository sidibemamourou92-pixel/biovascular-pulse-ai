import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, UserMinus, UserPlus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { Checkbox, SelectField, TextField } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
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
import { ShownOnce } from './ShownOnce'

const ROLE_LABEL: Record<OrgMemberRole, string> = { ADMIN: 'Administrator', MEMBER: 'Member' }
const NO_DEPARTMENT = ''

function InviteForm({ organizationId, departments }: { organizationId: string; departments: Department[] }) {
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
          label="Email address"
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <SelectField label="Role" value={role} onChange={(e) => setRole(e.target.value as OrgMemberRole)}>
          <option value="MEMBER">Member</option>
          <option value="ADMIN">Administrator</option>
        </SelectField>
        <SelectField label="Department" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
          <option value={NO_DEPARTMENT}>None</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </SelectField>
      </div>
      <Checkbox
        label="Also send the link by email"
        checked={sendEmail}
        onChange={(e) => setSendEmail(e.target.checked)}
      />
      {invite.isError && <Alert tone="danger">{errorMessage(invite.error)}</Alert>}
      <Button type="submit" loading={invite.isPending} disabled={!email.trim()}>
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        Create invitation
      </Button>
      {created && (
        <ShownOnce label={`Invitation link for ${created.email}`} value={created.url}>
          The person signs in — or creates an account — with this email address, verifies it, and accepts. The link
          works until {formatDateTime(created.expires_at)} and is shown only now; inviting the same address again
          replaces it.
          {created.emailed && (
            <span className="mt-1 flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Also sent by email.
            </span>
          )}
        </ShownOnce>
      )}
    </form>
  )
}

function PendingInvitations({ organizationId }: { organizationId: string }) {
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
  if (invitations.data.length === 0) return <p className="text-sm text-muted">No pending invitations.</p>
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {invitations.data.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
          <span className="min-w-0">
            <span className="font-medium break-all">{i.email}</span>
            <span className="block text-xs text-muted">
              {ROLE_LABEL[i.role]}
              {i.department && ` · ${i.department}`} · expires {formatDateTime(i.expires_at)}
            </span>
          </span>
          <Button
            variant="ghost"
            size="sm"
            loading={revoke.isPending && revoke.variables === i.id}
            onClick={() => revoke.mutate(i.id)}
            aria-label={`Revoke the invitation for ${i.email}`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
            Revoke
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
        <p className="mt-0.5 text-xs text-muted">Joined {formatDate(member.joined_at)}</p>
        {update.isError && <p className="mt-1 text-xs text-danger">{errorMessage(update.error)}</p>}
      </td>
      <td className="px-3 py-3">
        <label className="sr-only" htmlFor={`role-${member.id}`}>
          Role of {member.full_name}
        </label>
        <select
          id={`role-${member.id}`}
          value={member.role}
          disabled={update.isPending}
          onChange={(e) => update.mutate({ role: e.target.value as OrgMemberRole })}
          className="h-9 rounded-lg border border-line bg-canvas px-2 text-sm"
        >
          <option value="MEMBER">Member</option>
          <option value="ADMIN">Administrator</option>
        </select>
      </td>
      <td className="hidden px-3 py-3 sm:table-cell">
        <label className="sr-only" htmlFor={`dept-${member.id}`}>
          Department of {member.full_name}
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
          <option value={NO_DEPARTMENT}>None</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-3 text-right">
        {isSelf ? (
          <span className="text-xs text-muted">You</span>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => onRemove(member)} aria-label={`Remove ${member.full_name}`}>
            <UserMinus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Remove</span>
          </Button>
        )}
      </td>
    </tr>
  )
}

export function MembersPanel({ organizationId }: { organizationId: string }) {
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
        <CardHeader
          title="Invite people"
          description="Invitations are tied to an email address. Joining does not share anyone's measurements: each member decides separately whether to contribute to the anonymised statistics."
        />
        <CardBody>
          <InviteForm organizationId={organizationId} departments={departmentList} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Pending invitations" />
        <CardBody>
          <PendingInvitations organizationId={organizationId} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Members"
          description="Administrators manage membership, departments and API keys. Nobody — administrators included — can see members' results or whether they contribute."
        />
        <CardBody>
          {members.isPending ? (
            <PageLoader />
          ) : members.isError ? (
            <Alert tone="danger">{errorMessage(members.error)}</Alert>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Organization members</caption>
                <thead className="bg-raised text-xs text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Member
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Role
                    </th>
                    <th scope="col" className="hidden px-3 py-2.5 font-medium sm:table-cell">
                      Department
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      <span className="sr-only">Actions</span>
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
          {members.data && (
            <p className="mt-3 text-xs text-muted">
              {members.data.length} member{members.data.length === 1 ? '' : 's'}. An organization always keeps at least
              one administrator.
            </p>
          )}
        </CardBody>
      </Card>

      <Dialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={`Remove ${removing?.full_name ?? 'member'}?`}
        description="They lose access to this organization, and their results stop counting toward its statistics. Their own account and measurement history are not affected."
      >
        {remove.isError && (
          <Alert tone="danger" className="mb-4">
            {errorMessage(remove.error)}
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRemoving(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={() => removing && remove.mutate(removing.id)}>
            Remove member
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
