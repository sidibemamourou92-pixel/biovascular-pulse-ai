// Mirrors backend `validate_password_strength` (app/core/security.py).
export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_MAX_LENGTH = 128

export interface PasswordRule {
  id: string
  label: string
  test: (password: string) => boolean
}

export const PASSWORD_RULES: PasswordRule[] = [
  {
    id: 'length',
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    test: (p) => p.length >= PASSWORD_MIN_LENGTH && p.length <= PASSWORD_MAX_LENGTH,
  },
  {
    id: 'mix',
    label: 'Letters plus a number or symbol',
    test: (p) => /\p{L}/u.test(p) && /[^\p{L}]/u.test(p),
  },
  { id: 'variety', label: 'Not overly repetitive', test: (p) => new Set(p).size >= 4 },
]

export function isPasswordAcceptable(password: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.test(password))
}
