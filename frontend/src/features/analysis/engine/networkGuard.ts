/**
 * Same-origin network guard for the vision worker.
 *
 * MediaPipe Tasks Vision (1.1.1) starts a usage logger that periodically POSTs
 * to a Google endpoint (odml.pa.googleapis.com) and offers no option to turn
 * it off. The production Content-Security-Policy (`connect-src 'self'`) already
 * blocks it; this guard enforces the same rule inside the worker in every
 * environment, so the analysis engine can only load its self-hosted runtime and
 * model and never contacts a third party.
 */

interface FetchScope {
  fetch: typeof fetch
  location: { href: string; origin: string }
}

export const BLOCKED_MESSAGE = 'the analysis engine may only contact this site'

export function isAllowedUrl(url: URL, origin: string): boolean {
  return url.protocol === 'blob:' || url.protocol === 'data:' || url.origin === origin
}

export function restrictFetchToSameOrigin(scope: FetchScope): void {
  const original = scope.fetch.bind(scope)
  scope.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const raw = input instanceof Request ? input.url : input instanceof URL ? input.href : String(input)
    const url = new URL(raw, scope.location.href)
    if (isAllowedUrl(url, scope.location.origin)) return original(input, init)
    return Promise.reject(new TypeError(`Blocked request to ${url.origin}: ${BLOCKED_MESSAGE}.`))
  }) as typeof fetch
}
