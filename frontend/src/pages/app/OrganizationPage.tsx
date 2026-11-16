import { useQuery } from '@tanstack/react-query'
import { Building2, ShieldOff, Users } from 'lucide-react'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageLoader } from '@/components/ui/Spinner'
import { api, errorMessage } from '@/lib/api'
import { formatDate } from '@/lib/format'
import type { Organization, OrganizationMember } from '@/types/api'

const TYPE_LABEL: Record<Organization['type'], string> = {
  ENTERPRISE: 'Enterprise',
  RESEARCH: 'Research organization',
  PROFESSIONAL_PRACTICE: 'Professional practice',
}

function MembersTable({ organizationId }: { organizationId: string }) {
  const members = useQuery({
    queryKey: ['organizations', organizationId, 'members'],
    queryFn: () => api.get<OrganizationMember[]>(`/organizations/${organizationId}/members`),
  })
  if (members.isPending) return <PageLoader />
  if (members.isError) return <Alert tone="danger">{errorMessage(members.error)}</Alert>
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Organization members</caption>
        <thead className="bg-raised text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2.5 font-medium">Member</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Role</th>
            <th scope="col" className="hidden px-3 py-2.5 font-medium sm:table-cell">Department</th>
            <th scope="col" className="hidden px-3 py-2.5 font-medium md:table-cell">Joined</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {members.data.map((m) => (
            <tr key={m.id}>
              <td className="px-3 py-3">
                <p className="font-medium">{m.full_name}</p>
                <p className="text-xs break-all text-muted">{m.email}</p>
              </td>
              <td className="px-3 py-3">
                <Badge tone={m.role === 'ADMIN' ? 'cyan' : 'neutral'}>{m.role === 'ADMIN' ? 'Admin' : 'Member'}</Badge>
                {m.status !== 'ACTIVE' && <span className="ml-2 text-xs text-muted">{m.status.toLowerCase()}</span>}
              </td>
              <td className="hidden px-3 py-3 text-muted sm:table-cell">{m.department ?? '—'}</td>
              <td className="hidden px-3 py-3 text-muted md:table-cell">{formatDate(m.joined_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function OrganizationPage() {
  const organizations = useQuery({
    queryKey: ['organizations'],
    queryFn: () => api.get<Organization[]>('/organizations'),
  })

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-display text-2xl font-semibold sm:text-3xl">Organization</h1>
        <p className="text-muted">Workspaces you belong to. Data is isolated per organization.</p>
      </header>

      {organizations.isPending ? (
        <PageLoader />
      ) : organizations.isError ? (
        <Alert tone="danger">{errorMessage(organizations.error)}</Alert>
      ) : organizations.data.length === 0 ? (
        <EmptyState icon={Building2} title="You are not a member of any organization" />
      ) : (
        organizations.data.map((org) => (
          <div key={org.id} className="space-y-6">
            <Card>
              <CardHeader
                title={org.name}
                description={TYPE_LABEL[org.type]}
                actions={<Badge tone="cyan">{org.my_role === 'ADMIN' ? 'Administrator' : 'Member'}</Badge>}
              />
              <CardBody>
                <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-muted">Members</dt>
                    <dd className="mt-1 text-lg font-semibold">{org.member_count}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Departments</dt>
                    <dd className="mt-1 text-lg font-semibold">{org.department_count}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Data region</dt>
                    <dd className="mt-1 text-lg font-semibold uppercase">{org.data_region}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Created</dt>
                    <dd className="mt-1 text-lg font-semibold">{formatDate(org.created_at)}</dd>
                  </div>
                </dl>
              </CardBody>
            </Card>

            {org.my_role === 'ADMIN' && (
              <Card>
                <CardHeader
                  title="Members"
                  description="Member invitations and department management are in development."
                  actions={<Users className="h-4 w-4 text-muted" aria-hidden="true" />}
                />
                <CardBody>
                  <MembersTable organizationId={org.id} />
                </CardBody>
              </Card>
            )}
          </div>
        ))
      )}

      <Alert tone="info" title="Privacy by design">
        <span className="inline-flex gap-2">
          <ShieldOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Organization reports will only ever show aggregated, anonymized statistics. Individual measurements are
          never visible to administrators without the member&apos;s explicit consent.
        </span>
      </Alert>
    </div>
  )
}
