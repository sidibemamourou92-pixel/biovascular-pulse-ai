import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BarChart3, Building2, CreditCard, KeyRound, LogOut, Network, ShieldOff, Users } from 'lucide-react'
import { useId, useState, type ComponentType } from 'react'
import { useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { SelectField } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
import { leaveOrganization, orgKeys } from '@/features/organization/api'
import { ApiKeysPanel } from '@/features/organization/components/ApiKeysPanel'
import { ContributionCard } from '@/features/organization/components/ContributionCard'
import { DepartmentsPanel } from '@/features/organization/components/DepartmentsPanel'
import { MembersPanel } from '@/features/organization/components/MembersPanel'
import { PlanPanel } from '@/features/organization/components/PlanPanel'
import { StatisticsPanel } from '@/features/organization/components/StatisticsPanel'
import { organizationMessages } from '@/features/organization/i18n'
import { useT } from '@/i18n'
import { sharedMessages } from '@/i18n/shared'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/cn'
import { formatDate } from '@/lib/format'
import type { Organization } from '@/types/api'

type Tab = 'overview' | 'members' | 'departments' | 'api' | 'plan'

const TABS: { id: Tab; icon: ComponentType<{ className?: string }>; adminOnly: boolean }[] = [
  { id: 'overview', icon: BarChart3, adminOnly: false },
  { id: 'members', icon: Users, adminOnly: true },
  { id: 'departments', icon: Network, adminOnly: true },
  { id: 'api', icon: KeyRound, adminOnly: true },
  { id: 'plan', icon: CreditCard, adminOnly: true },
]

function LeaveButton({ org }: { org: Organization }) {
  const t = useT(organizationMessages)
  const ts = useT(sharedMessages)
  const queryClient = useQueryClient()
  const { reloadUser } = useAuth()
  const [open, setOpen] = useState(false)
  const leave = useMutation({
    mutationFn: () => leaveOrganization(org.id),
    onSuccess: async () => {
      setOpen(false)
      await reloadUser()
      void queryClient.invalidateQueries({ queryKey: orgKeys.all })
    },
  })
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <LogOut className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
        {t('page.leave')}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('page.leaveTitle', { org: org.name })}
        description={t('page.leaveText')}
      >
        {leave.isError && (
          <Alert tone="danger" className="mb-4">
            {errorMessage(leave.error)}
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOpen(false)}>
            {ts('actions.cancel')}
          </Button>
          <Button variant="danger" loading={leave.isPending} onClick={() => leave.mutate()}>
            {t('page.leaveConfirm')}
          </Button>
        </div>
      </Dialog>
    </>
  )
}

function OrganizationSummary({ org }: { org: Organization }) {
  const t = useT(organizationMessages)
  return (
    <Card>
      <CardHeader
        title={org.name}
        description={t(`page.types.${org.type}`)}
        actions={
          <>
            <Badge tone="cyan">{t(`page.roles.${org.my_role === 'ADMIN' ? 'ADMIN' : 'MEMBER'}`)}</Badge>
            <LeaveButton org={org} />
          </>
        }
      />
      <CardBody>
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted">{t('page.members')}</dt>
            <dd className="mt-1 text-lg font-semibold">{org.member_count}</dd>
          </div>
          <div>
            <dt className="text-muted">{t('page.departments')}</dt>
            <dd className="mt-1 text-lg font-semibold">{org.department_count}</dd>
          </div>
          <div>
            <dt className="text-muted">{t('page.region')}</dt>
            <dd className="mt-1 text-lg font-semibold uppercase">{org.data_region}</dd>
          </div>
          <div>
            <dt className="text-muted">{t('page.created')}</dt>
            <dd className="mt-1 text-lg font-semibold">{formatDate(org.created_at)}</dd>
          </div>
        </dl>
      </CardBody>
    </Card>
  )
}

function Workspace({ org, tab, onTab }: { org: Organization; tab: Tab; onTab: (t: Tab) => void }) {
  const t = useT(organizationMessages)
  const tabsId = useId()
  const isAdmin = org.my_role === 'ADMIN'
  const tabs = TABS.filter((item) => isAdmin || !item.adminOnly)
  const current = tabs.some((item) => item.id === tab) ? tab : 'overview'
  return (
    <div className="space-y-6">
      <OrganizationSummary org={org} />
      {tabs.length > 1 && (
        <div role="tablist" aria-label={t('page.sections')} className="flex gap-1 overflow-x-auto border-b border-line">
          {tabs.map((item) => (
            <button
              key={item.id}
              id={`${tabsId}-${item.id}`}
              type="button"
              role="tab"
              aria-selected={current === item.id}
              aria-controls={`${tabsId}-panel`}
              onClick={() => onTab(item.id)}
              className={cn(
                '-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap',
                current === item.id ? 'border-cyan text-ink' : 'border-transparent text-muted hover:text-ink',
              )}
            >
              <item.icon className="h-4 w-4" aria-hidden="true" />
              {t(`page.tabs.${item.id}`)}
            </button>
          ))}
        </div>
      )}
      <div
        id={`${tabsId}-panel`}
        role={tabs.length > 1 ? 'tabpanel' : undefined}
        aria-labelledby={tabs.length > 1 ? `${tabsId}-${current}` : undefined}
        className="space-y-6"
      >
        {current === 'overview' && (
          <>
            <ContributionCard organizationId={org.id} organizationName={org.name} />
            <StatisticsPanel organizationId={org.id} pdfReports={org.pdf_reports === true} />
          </>
        )}
        {current === 'members' && <MembersPanel organizationId={org.id} />}
        {current === 'departments' && <DepartmentsPanel organizationId={org.id} />}
        {current === 'api' && (
          <ApiKeysPanel organizationId={org.id} apiAccess={org.api_access === true} onUpgrade={() => onTab('plan')} />
        )}
        {current === 'plan' && <PlanPanel organizationId={org.id} />}
      </div>
    </div>
  )
}

export function OrganizationPage() {
  const t = useT(organizationMessages)
  const [params, setParams] = useSearchParams()
  const organizations = useQuery({
    queryKey: orgKeys.all,
    queryFn: () => api.get<Organization[]>('/organizations'),
  })
  const tab = (params.get('tab') as Tab | null) ?? 'overview'
  const orgs = organizations.data ?? []
  const selected = orgs.find((o) => o.id === params.get('org')) ?? orgs[0]
  const update = (next: Record<string, string>) =>
    setParams(
      (prev) => {
        const merged = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(next)) merged.set(k, v)
        return merged
      },
      { replace: true },
    )

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold sm:text-3xl">{t('page.title')}</h1>
          <p className="text-muted">{t('page.subtitle')}</p>
        </div>
        {orgs.length > 1 && selected && (
          <div className="w-full sm:w-72">
            <SelectField
              label={t('page.select')}
              value={selected.id}
              onChange={(e) => update({ org: e.target.value, tab: 'overview' })}
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </SelectField>
          </div>
        )}
      </header>

      {organizations.isPending ? (
        <PageLoader />
      ) : organizations.isError ? (
        <Alert tone="danger">{errorMessage(organizations.error)}</Alert>
      ) : !selected ? (
        <EmptyState icon={Building2} title={t('page.noneTitle')}>
          {t('page.noneText')}
        </EmptyState>
      ) : (
        <Workspace key={selected.id} org={selected} tab={tab} onTab={(next) => update({ tab: next })} />
      )}

      <Alert tone="info" title={t('page.privacyTitle')}>
        <span className="inline-flex gap-2">
          <ShieldOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t('page.privacyText')}
        </span>
      </Alert>
    </div>
  )
}
