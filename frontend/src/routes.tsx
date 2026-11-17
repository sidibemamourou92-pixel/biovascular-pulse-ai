import { QueryClient } from '@tanstack/react-query'
import type { RouteObject } from 'react-router'

import { AppShell } from '@/components/layout/AppShell'
import { AuthLayout, GuestOnly } from '@/components/layout/AuthLayout'
import { MarketingLayout } from '@/components/layout/MarketingLayout'
import { PageLoader } from '@/components/ui/Spinner'
import { ApiError } from '@/lib/api'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage'
import { VerifyEmailPage } from '@/pages/auth/VerifyEmailPage'
import { LandingPage } from '@/pages/landing/LandingPage'
import { LegalPage } from '@/pages/legal/LegalPage'
import { NotFoundPage } from '@/pages/NotFoundPage'

export const routes: RouteObject[] = [
  {
    element: <MarketingLayout />,
    children: [
      { index: true, element: <LandingPage /> },
      { path: 'legal/:document', element: <LegalPage /> },
      { path: 'consent', lazy: async () => ({ Component: (await import('@/pages/ConsentPage')).ConsentPage }) },
      { path: 'join', lazy: async () => ({ Component: (await import('@/pages/JoinPage')).JoinPage }) },
    ],
  },
  {
    element: <AuthLayout />,
    children: [
      {
        element: <GuestOnly />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
        ],
      },
      { path: 'forgot-password', element: <ForgotPasswordPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
    ],
  },
  {
    path: 'app',
    element: <AppShell />,
    hydrateFallbackElement: <PageLoader />,
    children: [
      // Application pages are code-split so the marketing site stays light.
      { index: true, lazy: async () => ({ Component: (await import('@/pages/app/DashboardPage')).DashboardPage }) },
      {
        path: 'analysis',
        lazy: async () => ({ Component: (await import('@/pages/app/AnalysisPage')).AnalysisPage }),
      },
      {
        path: 'settings',
        lazy: async () => ({ Component: (await import('@/pages/app/SettingsPage')).SettingsPage }),
      },
      {
        path: 'participants',
        lazy: async () => ({ Component: (await import('@/pages/app/ParticipantsPage')).ParticipantsPage }),
      },
      {
        path: 'participants/:participantId',
        lazy: async () => ({ Component: (await import('@/pages/app/ParticipantDetailPage')).ParticipantDetailPage }),
      },
      {
        path: 'participants/:participantId/report',
        lazy: async () => ({ Component: (await import('@/pages/app/ParticipantReportPage')).ParticipantReportPage }),
      },
      {
        path: 'research',
        lazy: async () => ({ Component: (await import('@/pages/app/ResearchPage')).ResearchPage }),
      },
      {
        path: 'admin',
        lazy: async () => ({ Component: (await import('@/pages/app/AdminPage')).AdminPage }),
      },
      {
        path: 'organization',
        lazy: async () => ({ Component: (await import('@/pages/app/OrganizationPage')).OrganizationPage }),
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Never retry client errors (401/403/404/422); retry transient failures once.
        retry: (failureCount, error) =>
          !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failureCount < 1,
      },
    },
  })
}
