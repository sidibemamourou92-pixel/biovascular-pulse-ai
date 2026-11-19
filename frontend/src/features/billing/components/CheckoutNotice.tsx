import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { Alert } from '@/components/ui/Alert'
import { useT } from '@/i18n'

import { billingMessages } from '../i18n'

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
  const t = useT(billingMessages)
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
      <Alert tone="success" title={t('checkout.activeTitle')}>
        {t('checkout.activeText')}
      </Alert>
    ) : (
      <Alert tone="info" title={t('checkout.waitingTitle')}>
        {t('checkout.waitingText')}
      </Alert>
    )
  if (outcome === 'cancelled')
    return (
      <Alert tone="info" title={t('checkout.cancelledTitle')}>
        {t('checkout.cancelledText')}
      </Alert>
    )
  return null
}
