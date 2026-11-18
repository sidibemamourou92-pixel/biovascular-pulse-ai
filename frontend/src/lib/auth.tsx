import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { getLocale } from '@/i18n/core'
import { api, refreshSession, setAccessToken, setSessionExpiredHandler } from '@/lib/api'
import type { AccountType, TokenResponse, User } from '@/types/api'

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

export interface RegisterInput {
  email: string
  password: string
  full_name: string
  account_type: AccountType
  organization_name?: string
  profession?: string
  accept_terms: boolean
}

interface AuthContextValue {
  status: AuthStatus
  user: User | null
  login: (email: string, password: string) => Promise<User>
  register: (input: RegisterInput) => Promise<User>
  logout: () => Promise<void>
  /** Replace the cached user (after profile updates) or refetch it. */
  setUser: (user: User) => void
  reloadUser: () => Promise<void>
  /** Clear local auth state without calling the API (e.g. after account deletion). */
  clearSession: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUserState] = useState<User | null>(null)

  const clearSession = useCallback(() => {
    setAccessToken(null)
    setUserState(null)
    setStatus('anonymous')
    queryClient.clear()
  }, [queryClient])

  const accept = useCallback((data: TokenResponse) => {
    setAccessToken(data.access_token)
    setUserState(data.user)
    setStatus('authenticated')
    return data.user
  }, [])

  // Restore the session from the refresh cookie on first load.
  useEffect(() => {
    let cancelled = false
    refreshSession().then((data) => {
      if (cancelled) return
      if (data) {
        setUserState(data.user)
        setStatus('authenticated')
      } else {
        setStatus('anonymous')
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    setSessionExpiredHandler(clearSession)
    return () => setSessionExpiredHandler(null)
  }, [clearSession])

  const login = useCallback(
    async (email: string, password: string) =>
      accept(await api.post<TokenResponse>('/auth/login', { email, password }, { auth: false })),
    [accept],
  )

  const register = useCallback(
    async (input: RegisterInput) => {
      const data = await api.post<TokenResponse>('/auth/register', input, { auth: false })
      // New accounts start in English: carry over the language the visitor was already using.
      const locale = getLocale()
      if (data.user.locale !== locale) {
        setAccessToken(data.access_token)
        try {
          data.user = await api.patch<User>('/users/me', { locale })
        } catch {
          // Keep the default language; it can be changed later in Settings.
        }
      }
      return accept(data)
    },
    [accept],
  )

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', undefined, { auth: false, clientHeader: true })
    } finally {
      clearSession()
    }
  }, [clearSession])

  const reloadUser = useCallback(async () => {
    setUserState(await api.get<User>('/users/me'))
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, login, register, logout, setUser: setUserState, reloadUser, clearSession }),
    [status, user, login, register, logout, reloadUser, clearSession],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

/** The signed-in user when rendered inside <AuthProvider>, otherwise null (e.g. isolated page tests). */
export function useOptionalUser(): User | null {
  return useContext(AuthContext)?.user ?? null
}

/** The auth context when rendered inside <AuthProvider>, otherwise null (public pages in isolated tests). */
export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext)
}

/** Where sign-in may return to: in-app pages, and an invitation link (its token lives in the fragment). */
export function isSafeReturnPath(path: string): boolean {
  return /^\/app(\/|\?|$)/.test(path) || /^\/join#[A-Za-z0-9_-]+$/.test(path)
}
