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
import { API_BASE, errorMessage } from '@/lib/api'
import { formatDate, formatDateTime } from '@/lib/format'

import { createApiKey, listApiKeys, orgKeys, revokeApiKey, type ApiKey, type ApiKeyCreated } from '../api'
import { ShownOnce } from './ShownOnce'

const EXPIRY_OPTIONS = [
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
  { value: '30', label: '30 days' },
  { value: '', label: 'No expiry' },
]

function keyState(key: ApiKey, now: number): { label: string; tone: 'green' | 'neutral' | 'warning' } {
  if (key.revoked_at) return { label: 'Revoked', tone: 'neutral' }
  if (key.expires_at && new Date(key.expires_at).getTime() <= now) return { label: 'Expired', tone: 'warning' }
  return { label: 'Active', tone: 'green' }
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
        <CardHeader
          title="API access"
          description="Keys let your own tools read the same anonymised statistics shown on this page — nothing else. They cannot read members, departments' membership or any individual result."
        />
        <CardBody className="space-y-4">
          {!apiAccess && (
            <Alert tone="info" title="Not included in the current plan">
              API access comes with the Team and Enterprise plans. Existing keys stop working while the plan does not
              include it.{' '}
              <button type="button" onClick={onUpgrade} className="font-medium text-cyan hover:underline">
                See plans
              </button>
            </Alert>
          )}
          {apiAccess && (
            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
              <TextField
                label="Key name"
                placeholder="e.g. BI dashboard"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
              />
              <SelectField label="Expires after" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
                {EXPIRY_OPTIONS.map((o) => (
                  <option key={o.label} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </SelectField>
              <Button type="submit" loading={create.isPending} disabled={!name.trim()}>
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                Create key
              </Button>
            </form>
          )}
          {create.isError && <Alert tone="danger">{errorMessage(create.error)}</Alert>}
          {created && (
            <ShownOnce label={`API key “${created.name}”`} value={created.key}>
              Copy it now: it is shown only once and stored only as a hash. Send it in the <code>X-API-Key</code> header
              (never in a URL):
              <pre className="mt-2 overflow-x-auto rounded-lg border border-line bg-canvas p-3 font-mono text-[11px] text-ink">
                {`curl -H "X-API-Key: <your key>" \\\n  "${endpointUrl()}"`}
              </pre>
            </ShownOnce>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Keys" description="Scope: statistics:read. Up to 60 requests per minute per key." />
        <CardBody>
          {keys.isPending ? (
            <PageLoader />
          ) : keys.isError ? (
            <Alert tone="danger">{errorMessage(keys.error)}</Alert>
          ) : keys.data.length === 0 ? (
            <p className="text-sm text-muted">No API keys yet.</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {keys.data.map((k) => {
                const state = keyState(k, now)
                return (
                  <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{k.name}</span>
                        <Badge tone={state.tone}>{state.label}</Badge>
                      </span>
                      <span className="block font-mono text-xs text-muted">bvp_{k.prefix}_…</span>
                      <span className="block text-xs text-muted">
                        Created {formatDate(k.created_at)} · last used{' '}
                        {k.last_used_at ? formatDateTime(k.last_used_at) : 'never'}
                        {k.expires_at && ` · expires ${formatDate(k.expires_at)}`}
                        {k.revoked_at && ` · revoked ${formatDate(k.revoked_at)}`}
                      </span>
                    </span>
                    {state.label === 'Active' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setRevoking(k)}
                        aria-label={`Revoke ${k.name}`}
                      >
                        Revoke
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
        title={`Revoke “${revoking?.name ?? 'key'}”?`}
        description="Requests with this key are refused from now on. This cannot be undone; create a new key if you need access again."
      >
        {revoke.isError && (
          <Alert tone="danger" className="mb-4">
            {errorMessage(revoke.error)}
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRevoking(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={revoke.isPending} onClick={() => revoking && revoke.mutate(revoking.id)}>
            Revoke key
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
