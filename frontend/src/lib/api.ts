/**
 * Minimal typed API client.
 *
 * Token model: the short-lived access token lives only in memory (never in
 * localStorage, so it is not exposed to persistent XSS theft). The refresh
 * token is an HttpOnly, SameSite=strict cookie scoped to /api/v1/auth that
 * JavaScript cannot read. On a 401 the client refreshes once and retries.
 */
import { commonMessages } from '@/i18n/common'
import { getLocale, translate } from '@/i18n/core'
import type { TokenResponse } from '@/types/api'

export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'
const CLIENT_HEADER = { 'X-BVP-Client': 'web' }

export interface FieldError {
  field: string
  message: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: unknown
  readonly requestId?: string

  constructor(status: number, code: string, message: string, details?: unknown, requestId?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
    this.requestId = requestId
  }

  /** Field-level validation errors keyed by field name (422 responses). */
  get fieldErrors(): Record<string, string> {
    if (!Array.isArray(this.details)) return {}
    const result: Record<string, string> = {}
    for (const item of this.details as FieldError[]) {
      if (item && typeof item.field === 'string' && !(item.field in result)) {
        result[item.field] = item.message.replace(/^Value error, /, '')
      }
    }
    return result
  }
}

let accessToken: string | null = null
let refreshInFlight: Promise<TokenResponse | null> | null = null
let onSessionExpired: (() => void) | null = null

export function setAccessToken(token: string | null): void {
  accessToken = token
}

export function getAccessToken(): string | null {
  return accessToken
}

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler
}

async function parseError(response: Response): Promise<ApiError> {
  type ErrorBody = { error?: { code?: string; message?: string; details?: unknown }; request_id?: string }
  const body: ErrorBody | null = await response.json().catch(() => null)
  return new ApiError(
    response.status,
    body?.error?.code ?? 'http_error',
    body?.error?.message ?? translate(commonMessages, 'errors.requestFailed', { status: response.status }),
    body?.error?.details,
    body?.request_id,
  )
}

/** Exchange the refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshSession(): Promise<TokenResponse | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const response = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: CLIENT_HEADER,
        })
        if (!response.ok) {
          accessToken = null
          return null
        }
        const data = (await response.json()) as TokenResponse
        accessToken = data.access_token
        return data
      } catch {
        return null
      }
    })().finally(() => {
      refreshInFlight = null
    })
  }
  return refreshInFlight
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  query?: Record<string, string | number | undefined | null>
  /** Attach the access token and refresh on 401 (default true). */
  auth?: boolean
  /** Send the client header required by cookie-authenticated endpoints. */
  clientHeader?: boolean
  signal?: AbortSignal
  /** Parse the body as JSON (default), or return it as text (CSV) or a Blob (PDF). */
  responseType?: 'json' | 'text' | 'blob'
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = `${API_BASE}${path}`
  if (!query) return url
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  }
  const qs = params.toString()
  return qs ? `${url}?${qs}` : url
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, auth = true, clientHeader = false, signal, responseType = 'json' } = options

  const send = () => {
    const headers: Record<string, string> = { Accept: 'application/json' }
    headers['Accept-Language'] = getLocale()
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (clientHeader) Object.assign(headers, CLIENT_HEADER)
    if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`
    return fetch(buildUrl(path, query), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'include',
      signal,
    })
  }

  let response = await send()
  if (response.status === 401 && auth) {
    const refreshed = await refreshSession()
    if (refreshed) {
      response = await send()
    } else {
      onSessionExpired?.()
    }
  }
  if (!response.ok) throw await parseError(response)
  if (response.status === 204) return undefined as T
  if (responseType === 'text') return (await response.text()) as T
  if (responseType === 'blob') return (await response.blob()) as T
  return (await response.json()) as T
}

export const api = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  delete: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'DELETE', body }),
}

/** Fetch an authenticated file (e.g. a PDF report) and hand it to the browser as a download. */
export async function downloadFile(path: string, filename: string, query?: RequestOptions['query']): Promise<void> {
  const blob = await apiRequest<Blob>(path, { responseType: 'blob', query })
  const url = URL.createObjectURL(blob)
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
}

export function errorMessage(error: unknown, fallback?: string): string {
  if (error instanceof ApiError) {
    if (error.code === 'rate_limited') return translate(commonMessages, 'errors.rateLimited')
    return error.message
  }
  if (error instanceof TypeError) return translate(commonMessages, 'errors.network')
  return fallback ?? translate(commonMessages, 'errors.generic')
}
