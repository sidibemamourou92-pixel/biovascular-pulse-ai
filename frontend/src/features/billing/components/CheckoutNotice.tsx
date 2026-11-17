import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { Alert } from '@/components/ui/Alert'

/**
 * Shown after returning from the provider's checkout page. The plan changes only when the
 * provider confirms the payment to the server, so this refreshes the plan for a short while
 * instead of assuming success.
 */
export function CheckoutNotice({
  outcome,
  confirmed,
  queryKeys,
}: {
  outcome: string | null
  confirmed: boolean
  /** Queries to refresh until the provider has confirmed the payment. */
  queryKeys: readonly (readonly unknown[])[]
}) {
  const queryClient = useQueryClient()
  // Callers pass a new array each render; keep the latest without restarting the timer.
  const keyRef = useRef(queryKeys)
  useEffect(() => {
    keyRef.current = queryKeys
  })
  useEffect(() => {
    if (outcome !== 'success' || confirmed) return
    let attempts = 0
    const timer = setInterval(() => {
      attempts += 1
      for (const queryKey of keyRef.current) void queryClient.invalidateQueries({ queryKey })
      if (attempts >= 15) clearInterval(timer)
    }, 2000)
    return () => clearInterval(timer)
  }, [outcome, confirmed, queryClient])

  if (outcome === 'success')
    return confirmed ? (
      <Alert tone="success" title="Your plan is active">
        Thank you. The payment was confirmed by the payment provider.
      </Alert>
    ) : (
      <Alert tone="info" title="Waiting for the payment provider">
        Thank you. Your plan changes as soon as the payment provider confirms the payment, usually within a few seconds.
        This page updates by itself.
      </Alert>
    )
  if (outcome === 'cancelled')
    return (
      <Alert tone="info" title="Checkout cancelled">
        Nothing was charged and your plan is unchanged.
      </Alert>
    )
  return null
}
