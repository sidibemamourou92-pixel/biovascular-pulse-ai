import { useQuery } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'

import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { PageLoader } from '@/components/ui/Spinner'
import { errorMessage } from '@/lib/api'
import { formatDate, formatPrice } from '@/lib/format'

import { billingKeys, listPayments, type Payment } from '../api'

const STATUS: Record<Payment['status'], { label: string; tone: 'green' | 'danger' | 'neutral' | 'warning' }> = {
  SUCCEEDED: { label: 'Paid', tone: 'green' },
  FAILED: { label: 'Payment failed', tone: 'danger' },
  PENDING: { label: 'Pending', tone: 'warning' },
  REFUNDED: { label: 'Refunded', tone: 'neutral' },
}

export function PaymentHistory({ organizationId }: { organizationId?: string }) {
  const payments = useQuery({
    queryKey: billingKeys.payments(organizationId),
    queryFn: () => listPayments(organizationId),
  })
  if (payments.isPending) return <PageLoader />
  if (payments.isError) return <Alert tone="danger">{errorMessage(payments.error)}</Alert>
  if (payments.data.length === 0) return <p className="text-sm text-muted">No payments yet.</p>
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {payments.data.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
          <span className="min-w-0">
            <span className="font-medium tabular-nums">{formatPrice(p.amount_cents, p.currency)}</span>
            <span className="block text-xs text-muted">
              {formatDate(p.occurred_at)}
              {p.description && ` · ${p.description}`}
            </span>
          </span>
          <span className="flex items-center gap-3">
            <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
            {p.invoice_url && (
              <a
                href={p.invoice_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-cyan hover:underline"
              >
                Invoice
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}
