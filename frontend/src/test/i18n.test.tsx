import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { commonMessages } from '@/i18n/common'
import { interpolate, LOCALES, matchLocale, translate } from '@/i18n/core'

import { anonymousRefresh, jsonResponse, makeUser, mockApi, renderRoute, tokenResponse } from './utils'

describe('i18n core', () => {
  it('matches browser languages to supported locales', () => {
    expect(matchLocale(['fr-CA', 'en'])).toBe('fr')
    expect(matchLocale(['sw', 'pt-BR'])).toBe('pt')
    expect(matchLocale(['sw'])).toBeNull()
    expect(LOCALES.map((l) => l.code)).toEqual(['en', 'fr', 'es', 'de', 'pt', 'it', 'nl', 'ar', 'zh', 'ja'])
  })

  it('interpolates variables and picks plural forms per language', () => {
    expect(interpolate('Hello {name}', { name: 'Ada' })).toBe('Hello Ada')
    expect(translate(commonMessages, 'trend.sessions', { count: 1 }, 'en')).toBe('1 session')
    expect(translate(commonMessages, 'trend.sessions', { count: 3 }, 'en')).toBe('3 sessions')
    expect(translate(commonMessages, 'trend.sessions', { count: 2 }, 'ar')).toBe('جلستان')
    expect(translate(commonMessages, 'trend.sessions', { count: 4 }, 'zh')).toBe('4 次会话')
  })
})

describe('Language selector', () => {
  it('switches the public site to French, then Arabic (right to left)', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': anonymousRefresh,
      'GET /api/v1/plans': () => jsonResponse([]),
    })
    renderRoute('/')
    const select = (await screen.findAllByLabelText('Choose language'))[0]
    await userEvent.selectOptions(select, 'fr')
    expect(await screen.findByRole('heading', { level: 1, name: /Comprenez vos signaux physiologiques/ })).toBeInTheDocument()
    await waitFor(() => expect(document.documentElement.lang).toBe('fr'))
    expect(document.documentElement.dir).toBe('ltr')

    await userEvent.selectOptions((await screen.findAllByLabelText('Choisir la langue'))[0], 'ar')
    expect(await screen.findByRole('heading', { level: 1, name: /افهم إشاراتك الفسيولوجية/ })).toBeInTheDocument()
    await waitFor(() => expect(document.documentElement.dir).toBe('rtl'))
  })

  it('saves the chosen language to the signed-in account', async () => {
    let saved: unknown
    mockApi({
      'POST /api/v1/auth/refresh': () => jsonResponse(tokenResponse(makeUser())),
      'GET /api/v1/measurements/summary': () => jsonResponse({}, 500),
      'GET /api/v1/measurements': () => jsonResponse({ items: [], total: 0 }),
      'PATCH /api/v1/users/me': ({ body }) => {
        saved = body
        return jsonResponse(makeUser({ locale: 'de' }))
      },
    })
    renderRoute('/app')
    const select = (await screen.findAllByLabelText('Choose language'))[0]
    await userEvent.selectOptions(select, 'de')
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(await screen.findAllByText('Einstellungen')).not.toHaveLength(0)
    expect(saved).toEqual({ locale: 'de' })
  })
})
