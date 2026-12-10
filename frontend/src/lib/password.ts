import { commonMessages } from '@/i18n/common'
import { translate } from '@/i18n/core'

// Mirrors backend `validate_password_strength` (app/core/security.py).
export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_MAX_LENGTH = 128

export interface PasswordRule {
  id: string
  /** Translated on read, in the current interface language. */
  readonly label: string
  test: (password: string) => boolean
}

export const PASSWORD_RULES: PasswordRule[] = [
  {
    id: 'length',
    get label() {
      return translate(commonMessages, 'password.length', { min: PASSWORD_MIN_LENGTH })
    },
    test: (p) => p.length >= PASSWORD_MIN_LENGTH && p.length <= PASSWORD_MAX_LENGTH,
  },
  {
    id: 'mix',
    get label() {
      return translate(commonMessages, 'password.mix')
    },
    test: (p) => /\p{L}/u.test(p) && /[^\p{L}]/u.test(p),
  },
  {
    id: 'variety',
    get label() {
      return translate(commonMessages, 'password.variety')
    },
    test: (p) => new Set(p).size >= 4,
  },
]

export function isPasswordAcceptable(password: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.test(password))
}
