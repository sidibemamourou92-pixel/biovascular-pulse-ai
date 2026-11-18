import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router'
import { vi } from 'vitest'

import { I18nProvider } from '@/i18n'
import { AuthProvider } from '@/lib/auth'
import { createQueryClient, routes as appRoutes } from '@/routes'
import type { User } from '@/types/api'

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export interface MockRequest {
  url: URL
  method: string
  headers: Record<string, string>
  body: unknown
}
type Handler = (request: MockRequest) => Response | Promise<Response>

/** Stub `fetch` with handlers keyed by "METHOD /api/v1/path". Unmocked calls return 404. */
export function mockApi(handlers: Record<string, Handler>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input.toString(), 'http://localhost')
    const method = (init?.method ?? 'GET').toUpperCase()
    const handler = handlers[`${method} ${url.pathname}`]
    if (!handler) return jsonResponse({ error: { code: 'not_found', message: `Unmocked ${method} ${url.pathname}` } }, 404)
    return handler({
      url,
      method,
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    })
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

export const anonymousRefresh = () =>
  jsonResponse({ error: { code: 'missing_refresh_token', message: 'No active session.' } }, 401)

export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'ada@example.com',
    full_name: 'Ada Lovelace',
    role: 'PERSONAL_USER',
    email_verified: true,
    locale: 'en',
    timezone: 'UTC',
    created_at: '2026-11-01T10:00:00Z',
    environments: ['PERSONAL'],
    memberships: [],
    professional_profile: null,
    ...overrides,
  }
}

export const tokenResponse = (user: User = makeUser()) => ({
  access_token: 'test-access-token',
  token_type: 'bearer',
  expires_in: 900,
  user,
})

export function renderRoute(path: string, routes: RouteObject[] = appRoutes) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const queryClient = createQueryClient()
  queryClient.setDefaultOptions({ queries: { retry: false, staleTime: 0 } })
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <I18nProvider>
          <RouterProvider router={router} />
        </I18nProvider>
      </AuthProvider>
    </QueryClientProvider>,
  )
  return { ...utils, router }
}
