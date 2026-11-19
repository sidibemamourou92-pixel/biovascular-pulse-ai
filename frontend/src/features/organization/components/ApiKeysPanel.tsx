import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { SelectField, TextField } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
import { Trans, useT } from '@/i18n'
import { sharedMessages } from '@/i18n/shared'
import { API_BASE, errorMessage } from '@/lib/api'
import { formatDate, formatDateTime } from '@/lib/format'

import { createApiKey, listApiKeys, orgKeys, revokeApiKey, type ApiKey, type ApiKeyCreated } from '../api'
import { organizationMessages } from '../i18n'
import { ShownOnce } from './ShownOnce'

const EXPIRY_OPTIONS = [
  { value: '90', key: 'd90' },
  { value: '365', key: 'd365' },
  { value: '30', key: 'd30' },
  { value: '', key: 'never' },
] as const

type KeyState = 'active' | 'expired' | 'revoked'

function keyState(key: ApiKey, now: number): { state: KeyState; tone: 'green' | 'neutral' | 'warning' } {
  if (key.revoked_at) return { state: 'revoked', tone: 'neutral' }
  if (key.expires_at && new Date(key.expires_at).getTime() <= now) return { state: 'expired', tone: 'warning' }
  return { state: 'active', tone: 'green' }
}

function endpointUrl(): string {
  const base = API_BASE.startsWith('http') ? API_BASE : `${window.location.origin}${API_BASE}`
  return `${base}/org-api/statistics?days=90`
}

export function ApiKeysPanel({
  organizationId,
  apiAccess,
  onUpgrade,
}: {
  organizationId: string
  apiAccess: boolean
  onUpgrade: () => void
}) {
  const t = useT(organizationMessages)
  const ts = useT(sharedMessages)
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [expiry, setExpiry] = useState('90')
  const [created, setCreated] = useState<ApiKeyCreated | null>(null)
  const [revoking, setRevoking] = useState<ApiKey | null>(null)
  const keys = useQuery({ queryKey: orgKeys.apiKeys(organizationId), queryFn: () => listApiKeys(organizationId) })
  // Reference time for expiry labels, fixed when the list was fetched (rendering must stay pure).
  const now = keys.dataUpdatedAt
  const create = useMutation({
    mutationFn: () =>
      createApiKey(organizationId, { name: name.trim(), expires_in_days: expiry ? Number(expiry) : null }),
    onSuccess: (data) => {
      setCreated(data)
      setName('')
      void queryClient.invalidateQueries({ queryKey: orgKeys.apiKeys(organizationId) })
    },
  })
  const revoke = useMutation({
    mutationFn: (id: string) => revokeApiKey(organizationId, id),
    onSuccess: () => {
      setRevoking(null)
      void queryClient.invalidateQueries({ queryKey: orgKeys.apiKeys(organizationId) })
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) create.mutate()
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title={t('apiKeys.title')} description={t('apiKeys.description')} />
        <CardBody className="space-y-4">
          {!apiAccess && (
            <Alert tone="info" title={t('apiKeys.notIncludedTitle')}>
              {t('apiKeys.notIncludedText')}{' '}
              <button type="button" onClick={onUpgrade} className="font-medium text-cyan hover:underline">
                {t('apiKeys.seePlans')}
              </button>
            </Alert>
          )}
          {apiAccess && (
            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
              <TextField
                label={t('apiKeys.name')}
                placeholder={t('apiKeys.namePlaceholder')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
              />
              <SelectField label={t('apiKeys.expiresAfter')} value={expiry} onChange={(e) => setExpiry(e.target.value)}>
                {EXPIRY_OPTIONS.map((o) => (
                  <option key={o.key} value={o.value}>
                    {t(`apiKeys.expiry.${o.key}`)}
                  </option>
                ))}
              </SelectField>
              <Button type="submit" loading={create.isPending} disabled={!name.trim()}>
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                {t('apiKeys.create')}
              </Button>
            </form>
          )}
          {create.isError && <Alert tone="danger">{errorMessage(create.error)}</Alert>}
          {created && (
            <ShownOnce label={t('apiKeys.keyLabel', { name: created.name })} value={created.key}>
              <Trans text={t('apiKeys.keyHelp')} tags={{ code: (chunk) => <code>{chunk}</code> }} />
              <pre
                dir="ltr"
                className="mt-2 overflow-x-auto rounded-lg border border-line bg-canvas p-3 font-mono text-[11px] text-ink"
              >
                {`curl -H "X-API-Key: <your key>" \\\n  "${endpointUrl()}"`}
              </pre>
            </ShownOnce>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('apiKeys.keys')} description={t('apiKeys.keysDescription')} />
        <CardBody>
          {keys.isPending ? (
            <PageLoader />
          ) : keys.isError ? (
            <Alert tone="danger">{errorMessage(keys.error)}</Alert>
          ) : keys.data.length === 0 ? (
            <p className="text-sm text-muted">{t('apiKeys.none')}</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {keys.data.map((k) => {
                const { state, tone } = keyState(k, now)
                return (
                  <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{k.name}</span>
                        <Badge tone={tone}>{t(`apiKeys.states.${state}`)}</Badge>
                      </span>
                      <span className="block font-mono text-xs text-muted" dir="ltr">
                        bvp_{k.prefix}_…
                      </span>
                      <span className="block text-xs text-muted">
                        {t('apiKeys.created', { date: formatDate(k.created_at) })} ·{' '}
                        {t('apiKeys.lastUsed', {
                          date: k.last_used_at ? formatDateTime(k.last_used_at) : t('apiKeys.never'),
                        })}
                        {k.expires_at && ` · ${t('apiKeys.expires', { date: formatDate(k.expires_at) })}`}
                        {k.revoked_at && ` · ${t('apiKeys.revokedOn', { date: formatDate(k.revoked_at) })}`}
                      </span>
                    </span>
                    {state === 'active' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setRevoking(k)}
                        aria-label={t('apiKeys.revokeLabel', { name: k.name })}
                      >
                        {t('apiKeys.revoke')}
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      <Dialog
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        title={t('apiKeys.revokeTitle', { name: revoking?.name ?? '' })}
        description={t('apiKeys.revokeText')}
      >
        {revoke.isError && (
          <Alert tone="danger" className="mb-4">
            {errorMessage(revoke.error)}
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRevoking(null)}>
            {ts('actions.cancel')}
          </Button>
          <Button variant="danger" loading={revoke.isPending} onClick={() => revoking && revoke.mutate(revoking.id)}>
            {t('apiKeys.revokeConfirm')}
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
