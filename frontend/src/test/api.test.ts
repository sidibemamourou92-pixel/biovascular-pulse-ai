import { describe, expect, it } from 'vitest'

import { ApiError, api, getAccessToken, refreshSession, setAccessToken } from '@/lib/api'

import { jsonResponse, mockApi, tokenResponse } from './utils'

describe('api client', () => {
  it('refreshes the access token once on 401 and retries the request', async () => {
    setAccessToken('expired-token')
    let meCalls = 0
    const fetchMock = mockApi({
      'GET /api/v1/users/me': ({ headers }) => {
        meCalls += 1
        return headers.Authorization === 'Bearer test-access-token'
          ? jsonResponse({ email: 'ada@example.com' })
          : jsonResponse({ error: { code: 'token_expired', message: 'expired' } }, 401)
      },
      'POST /api/v1/auth/refresh': ({ headers }) => {
        expect(headers['X-BVP-Client']).toBe('web')
        return jsonResponse(tokenResponse())
      },
    })

    const me = await api.get<{ email: string }>('/users/me')
    expect(me.email).toBe('ada@example.com')
    expect(meCalls).toBe(2)
    expect(getAccessToken()).toBe('test-access-token')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('shares one refresh request between concurrent callers', async () => {
    const fetchMock = mockApi({ 'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse()) })
    const [a, b] = await Promise.all([refreshSession(), refreshSession()])
    expect(a?.access_token).toBe('test-access-token')
    expect(b).toBe(a)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('parses the error envelope including field errors', async () => {
    mockApi({
      'POST /api/v1/auth/register': () =>
        jsonResponse(
          {
            error: {
              code: 'validation_error',
              message: 'The submitted data is invalid.',
              details: [{ field: 'password', message: 'Value error, Password too short.' }],
            },
            request_id: 'req-123',
          },
          422,
        ),
    })
    const error = await api.post('/auth/register', {}, { auth: false }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    const apiError = error as ApiError
    expect(apiError.status).toBe(422)
    expect(apiError.requestId).toBe('req-123')
    expect(apiError.fieldErrors).toEqual({ password: 'Password too short.' })
  })
})
