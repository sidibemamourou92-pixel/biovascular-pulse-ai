import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, HeartHandshake } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Checkbox } from '@/components/ui/Field'
import { PageLoader } from '@/components/ui/Spinner'
import { CONSENTS_QUERY_KEY } from '@/features/analysis/measurementApi'
import { errorMessage } from '@/lib/api'
import { formatDateTime } from '@/lib/format'

import { getContribution, orgKeys, setContribution } from '../api'

/** The member's own choice to count toward the organisation's anonymised statistics (opt-in). */
export function ContributionCard({
  organizationId,
  organizationName,
}: {
  organizationId: string
  organizationName: string
}) {
  const queryClient = useQueryClient()
  const [agreed, setAgreed] = useState(false)
  const contribution = useQuery({
    queryKey: orgKeys.contribution(organizationId),
    queryFn: () => getContribution(organizationId),
  })
  const change = useMutation({
    mutationFn: (contribute: boolean) => setContribution(organizationId, contribute),
    onSuccess: (data) => {
      setAgreed(false)
      queryClient.setQueryData(orgKeys.contribution(organizationId), data)
      void queryClient.invalidateQueries({ queryKey: ['organizations', organizationId, 'statistics'] })
      void queryClient.invalidateQueries({ queryKey: CONSENTS_QUERY_KEY })
    },
  })

  return (
    <Card>
      <CardHeader
        title="Your participation"
        description={`Whether your saved results count toward ${organizationName}'s anonymised statistics. Only you can see or change this.`}
        actions={
          contribution.data && (
            <Badge tone={contribution.data.contributing ? 'green' : 'neutral'}>
              {contribution.data.contributing ? 'Contributing' : 'Not contributing'}
            </Badge>
          )
        }
      />
      <CardBody className="space-y-4">
        {contribution.isPending ? (
          <PageLoader />
        ) : contribution.isError ? (
          <Alert tone="danger">{errorMessage(contribution.error)}</Alert>
        ) : (
          <>
            {contribution.data.contributing && (
              <Alert tone="success" title="You are contributing">
                Since {formatDateTime(contribution.data.since)}. Measurements you saved before then are not included.
              </Alert>
            )}
            {!contribution.data.history_enabled && (
              <Alert tone="info">
                You have not agreed to save measurements to your account, so there is nothing to count yet. Results are
                saved from{' '}
                <Link to="/app/analysis" className="font-medium text-cyan underline-offset-2 hover:underline">
                  Live analysis
                </Link>{' '}
                when you choose to.
              </Alert>
            )}
            <section aria-labelledby="contribution-statements" className="space-y-2">
              <h3 id="contribution-statements" className="text-sm font-semibold">
                {contribution.data.contributing ? 'What you agreed to' : 'What contributing means'}
              </h3>
              <ul className="space-y-2">
                {contribution.data.statements.map((s) => (
                  <li key={s} className="flex gap-2 text-sm text-muted">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan" aria-hidden="true" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </section>
            {change.isError && <Alert tone="danger">{errorMessage(change.error)}</Alert>}
            {contribution.data.contributing ? (
              <Button variant="secondary" loading={change.isPending} onClick={() => change.mutate(false)}>
                Stop contributing
              </Button>
            ) : (
              <div className="space-y-3 rounded-xl border border-line bg-canvas/50 p-4">
                <Checkbox
                  label="I have read the above and I want my results to count."
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                />
                <Button disabled={!agreed} loading={change.isPending} onClick={() => change.mutate(true)}>
                  <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                  Start contributing
                </Button>
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  )
}
