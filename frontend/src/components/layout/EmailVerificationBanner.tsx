import { useMutation } from '@tanstack/react-query'

import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { api, errorMessage } from '@/lib/api'
import type { MessageResponse } from '@/types/api'

export function EmailVerificationBanner() {
  const resend = useMutation({ mutationFn: () => api.post<MessageResponse>('/auth/resend-verification') })

  return (
    <Alert
      tone={resend.isError ? 'danger' : resend.isSuccess ? 'success' : 'warning'}
      title={resend.isSuccess ? 'Verification email sent' : 'Please verify your email address'}
      action={
        !resend.isSuccess && (
          <Button variant="secondary" size="sm" loading={resend.isPending} onClick={() => resend.mutate()}>
            Resend email
          </Button>
        )
      }
    >
      {resend.isError
        ? errorMessage(resend.error)
        : resend.isSuccess
          ? 'Check your inbox and open the link to confirm your address.'
          : 'We sent a confirmation link when you signed up. Verifying your email secures account recovery.'}
    </Alert>
  )
}
