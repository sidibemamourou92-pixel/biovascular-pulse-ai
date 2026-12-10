import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { TextField } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
import { useT } from '@/i18n'
import { sharedMessages } from '@/i18n/shared'
import { errorMessage } from '@/lib/api'

import { createDepartment, deleteDepartment, listDepartments, orgKeys, renameDepartment, type Department } from '../api'
import { organizationMessages } from '../i18n'

function DepartmentRow({
  department,
  organizationId,
  onDelete,
}: {
  department: Department
  organizationId: string
  onDelete: (d: Department) => void
}) {
  const t = useT(organizationMessages)
  const ts = useT(sharedMessages)
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(department.name)
  const rename = useMutation({
    mutationFn: () => renameDepartment(organizationId, department.id, name.trim()),
    onSuccess: () => {
      setEditing(false)
      void queryClient.invalidateQueries({ queryKey: orgKeys.departments(organizationId) })
      void queryClient.invalidateQueries({ queryKey: orgKeys.members(organizationId) })
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) rename.mutate()
  }
  return (
    <li className="px-4 py-3 text-sm">
      {editing ? (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <TextField
              label={t('departments.newName', { name: department.name })}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={200}
              autoFocus
              error={rename.isError ? errorMessage(rename.error) : undefined}
            />
          </div>
          <Button type="submit" size="sm" loading={rename.isPending} disabled={!name.trim()}>
            <Check className="h-4 w-4" aria-hidden="true" />
            {ts('actions.save')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setEditing(false)
              setName(department.name)
              rename.reset()
            }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
            {ts('actions.cancel')}
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            <span className="font-medium">{department.name}</span>
            <span className="block text-xs text-muted">{t('departments.members', { count: department.member_count })}</span>
          </span>
          <span className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setEditing(true)}
              aria-label={t('departments.renameLabel', { name: department.name })}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t('departments.rename')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(department)}
              aria-label={t('departments.deleteLabel', { name: department.name })}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {ts('actions.delete')}
            </Button>
          </span>
        </div>
      )}
    </li>
  )
}

export function DepartmentsPanel({ organizationId }: { organizationId: string }) {
  const t = useT(organizationMessages)
  const ts = useT(sharedMessages)
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [deleting, setDeleting] = useState<Department | null>(null)
  const departments = useQuery({
    queryKey: orgKeys.departments(organizationId),
    queryFn: () => listDepartments(organizationId),
  })
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: orgKeys.departments(organizationId) })
    void queryClient.invalidateQueries({ queryKey: orgKeys.members(organizationId) })
    void queryClient.invalidateQueries({ queryKey: orgKeys.all })
  }
  const create = useMutation({
    mutationFn: () => createDepartment(organizationId, name.trim()),
    onSuccess: () => {
      setName('')
      refresh()
    },
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteDepartment(organizationId, id),
    onSuccess: () => {
      setDeleting(null)
      refresh()
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) create.mutate()
  }

  return (
    <Card>
      <CardHeader title={t('departments.title')} description={t('departments.description')} />
      <CardBody className="space-y-4">
        <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <TextField
              label={t('departments.new')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={200}
              error={create.isError ? errorMessage(create.error) : undefined}
            />
          </div>
          <Button type="submit" loading={create.isPending} disabled={!name.trim()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('departments.add')}
          </Button>
        </form>
        {departments.isPending ? (
          <PageLoader />
        ) : departments.isError ? (
          <Alert tone="danger">{errorMessage(departments.error)}</Alert>
        ) : departments.data.length === 0 ? (
          <p className="text-sm text-muted">{t('departments.none')}</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {departments.data.map((d) => (
              <DepartmentRow key={d.id} department={d} organizationId={organizationId} onDelete={setDeleting} />
            ))}
          </ul>
        )}
        <Dialog
          open={deleting !== null}
          onClose={() => setDeleting(null)}
          title={t('departments.deleteTitle', { name: deleting?.name ?? '' })}
          description={t('departments.deleteText')}
        >
          {remove.isError && (
            <Alert tone="danger" className="mb-4">
              {errorMessage(remove.error)}
            </Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              {ts('actions.cancel')}
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>
              {t('departments.deleteConfirm')}
            </Button>
          </div>
        </Dialog>
      </CardBody>
    </Card>
  )
}
