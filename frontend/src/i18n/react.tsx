import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { api } from '@/lib/api'
import { useOptionalAuth } from '@/lib/auth'
import type { User } from '@/types/api'

import {
  DEFAULT_LOCALE,
  getLocale,
  intlLocale,
  isLocale,
  isRtl,
  matchLocale,
  messagesFor,
  setCurrentLocale,
  translate,
  type Locale,
  type Localized,
  type MessageKey,
  type Messages,
  type Translator,
  type Vars,
} from './core'

const STORAGE_KEY = 'bvp.locale'

function storedLocale(): Locale | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return isLocale(value) ? value : null
  } catch {
    return null
  }
}

function initialLocale(): Locale {
  if (typeof navigator === 'undefined') return DEFAULT_LOCALE
  return storedLocale() ?? matchLocale(navigator.languages ?? [navigator.language]) ?? DEFAULT_LOCALE
}

interface I18nContextValue {
  locale: Locale
  setLocale: (locale: Locale) => void
}

const I18nContext = createContext<I18nContextValue | null>(null)

/**
 * Holds the interface language. Sits inside <AuthProvider>: a signed-in user's account language wins,
 * and choosing a language while signed in saves it to the account.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const auth = useOptionalAuth()
  const user = auth?.user ?? null
  const setUser = auth?.setUser
  const accountLocale = user?.locale
  const [locale, setLocaleState] = useState<Locale>(() => (isLocale(accountLocale) ? accountLocale : initialLocale()))

  // Adopt the account language when a user signs in or updates it from Settings
  // (adjusting state during render, so the page never paints in the previous language).
  const [syncedAccountLocale, setSyncedAccountLocale] = useState(accountLocale)
  if (accountLocale !== syncedAccountLocale) {
    setSyncedAccountLocale(accountLocale)
    if (isLocale(accountLocale)) setLocaleState(accountLocale)
  }

  // Keep non-React helpers (formatters, controller messages) in step before children render.
  setCurrentLocale(locale)

  useEffect(() => {
    const root = document.documentElement
    root.lang = intlLocale(locale)
    root.dir = isRtl(locale) ? 'rtl' : 'ltr'
    try {
      localStorage.setItem(STORAGE_KEY, locale)
    } catch {
      // Storage may be unavailable (private mode); the choice still applies for this visit.
    }
  }, [locale])

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next)
      if (user && user.locale !== next && setUser) {
        api
          .patch<User>('/users/me', { locale: next })
          .then(setUser)
          .catch(() => {
            // Not fatal: the interface already switched; the account keeps its previous language.
          })
      }
    },
    [user, setUser],
  )

  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useLocale(): I18nContextValue {
  return useContext(I18nContext) ?? { locale: getLocale(), setLocale: setCurrentLocale }
}

/** Translator for one message namespace, re-rendering when the language changes. */
export function useT<T>(messages: Messages<T>): Translator<T> {
  const { locale } = useLocale()
  return useCallback((key: MessageKey<T>, vars?: Vars) => translate(messages, key, vars, locale), [messages, locale])
}

/** The whole message tree for the current language (for lists such as FAQ entries). */
export function useMessages<T>(messages: Messages<T>): Localized<T> {
  const { locale } = useLocale()
  return messagesFor(messages, locale)
}

/**
 * Render a translated string containing simple tags, e.g. "Read our <terms>Terms</terms>".
 * Each tag name maps to a function wrapping its inner text.
 */
export function Trans({ text, tags }: { text: string; tags: Record<string, (chunk: string) => ReactNode> }) {
  const parts: ReactNode[] = []
  const pattern = /<(\w+)>(.*?)<\/\1>/g
  let last = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index))
    const render = tags[match[1]]
    parts.push(<Fragment key={match.index}>{render ? render(match[2]) : match[2]}</Fragment>)
    last = pattern.lastIndex
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}
