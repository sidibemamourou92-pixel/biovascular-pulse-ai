/**
 * Minimal, dependency-free i18n.
 *
 * Messages live in per-feature namespaces (`defineMessages(en, { fr, es, ... })`), so lazily loaded
 * pages carry their own translations. Every locale must provide every key: TypeScript enforces the
 * shape of each translation against the English source.
 */

export const LOCALES = [
  { code: 'en', label: 'English', intl: 'en' },
  { code: 'fr', label: 'Français', intl: 'fr' },
  { code: 'es', label: 'Español', intl: 'es' },
  { code: 'de', label: 'Deutsch', intl: 'de' },
  { code: 'pt', label: 'Português', intl: 'pt' },
  { code: 'it', label: 'Italiano', intl: 'it' },
  { code: 'nl', label: 'Nederlands', intl: 'nl' },
  { code: 'ar', label: 'العربية', intl: 'ar' },
  { code: 'zh', label: '中文', intl: 'zh-CN' },
  { code: 'ja', label: '日本語', intl: 'ja' },
] as const

export type Locale = (typeof LOCALES)[number]['code']
export type OtherLocale = Exclude<Locale, 'en'>

export const DEFAULT_LOCALE: Locale = 'en'
const RTL_LOCALES: ReadonlySet<Locale> = new Set(['ar'])

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && LOCALES.some((l) => l.code === value)
}

export function isRtl(locale: Locale): boolean {
  return RTL_LOCALES.has(locale)
}

/** BCP 47 tag used for Intl formatting (dates, numbers, currencies). */
export function intlLocale(locale: Locale = currentLocale): string {
  return LOCALES.find((l) => l.code === locale)?.intl ?? 'en'
}

/** Pick the best supported locale from a list of browser language tags. */
export function matchLocale(tags: readonly string[]): Locale | null {
  for (const tag of tags) {
    const base = tag.toLowerCase().split('-')[0]
    if (isLocale(base)) return base
  }
  return null
}

// --- current locale (module level, so non-React code can translate and format too) ---------------

let currentLocale: Locale = DEFAULT_LOCALE
const listeners = new Set<(locale: Locale) => void>()

export function getLocale(): Locale {
  return currentLocale
}

export function setCurrentLocale(locale: Locale): void {
  if (locale === currentLocale) return
  currentLocale = locale
  listeners.forEach((fn) => fn(locale))
}

export function onLocaleChange(fn: (locale: Locale) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// --- message trees ----------------------------------------------------------------------------------

export interface PluralForms {
  other: string
  zero?: string
  one?: string
  two?: string
  few?: string
  many?: string
}

/** The shape a translation must have, derived from the English source. */
export type Localized<T> = T extends string
  ? string
  : T extends { other: string }
    ? PluralForms
    : T extends readonly (infer U)[]
      ? readonly Localized<U>[]
      : { readonly [K in keyof T]: Localized<T[K]> }

/** Dot-separated paths to every translatable leaf (strings and plural groups). */
export type MessageKey<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${P}${K}`
    : T[K] extends { other: string }
      ? `${P}${K}`
      : T[K] extends readonly unknown[]
        ? never
        : MessageKey<T[K], `${P}${K}.`>
}[keyof T & string]

export interface Messages<T> {
  readonly en: T
  readonly translations: Record<OtherLocale, Localized<T>>
}

export function defineMessages<T extends object>(
  en: T,
  translations: Record<OtherLocale, Localized<NoInfer<T>>>,
): Messages<T> {
  return { en, translations }
}

export function messagesFor<T>(messages: Messages<T>, locale: Locale = currentLocale): Localized<T> {
  return locale === 'en' ? (messages.en as Localized<T>) : messages.translations[locale]
}

export type Vars = Record<string, string | number>

function lookup(tree: unknown, key: string): unknown {
  let node = tree
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') return undefined
    node = (node as Record<string, unknown>)[part]
  }
  return node
}

const pluralRulesCache = new Map<string, Intl.PluralRules>()
function pluralCategory(locale: Locale, count: number): Intl.LDMLPluralRule {
  const tag = intlLocale(locale)
  let rules = pluralRulesCache.get(tag)
  if (!rules) {
    rules = new Intl.PluralRules(tag)
    pluralRulesCache.set(tag, rules)
  }
  return rules.select(count)
}

export function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  )
}

function resolve(node: unknown, locale: Locale, vars?: Vars): string | undefined {
  if (typeof node === 'string') return interpolate(node, vars)
  if (node && typeof node === 'object' && 'other' in node) {
    const forms = node as PluralForms
    const count = Number(vars?.count ?? 0)
    // An exact zero form wins when provided (e.g. "No sessions"), otherwise CLDR plural rules.
    const form = (count === 0 && forms.zero) || forms[pluralCategory(locale, count)] || forms.other
    return interpolate(form, vars)
  }
  return undefined
}

export function translate<T>(messages: Messages<T>, key: MessageKey<T>, vars?: Vars, locale: Locale = currentLocale) {
  return (
    resolve(lookup(messagesFor(messages, locale), key), locale, vars) ??
    resolve(lookup(messages.en, key), 'en', vars) ??
    key
  )
}

export type Translator<T> = (key: MessageKey<T>, vars?: Vars) => string
