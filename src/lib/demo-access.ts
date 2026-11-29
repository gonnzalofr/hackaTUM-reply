/** Pure helpers of the public-demo access flow (no DOM, unit-tested in tests/ui-demo-access.test.ts). */

/** `?demo=<code>` on the landing URL: the code, and the same URL without it (for `history.replaceState`). */
export function takeDemoCode(href: string): { code: string | null; cleanHref: string } {
  const url = new URL(href)
  const code = url.searchParams.get('demo')
  if (code === null) return { code: null, cleanHref: href }
  url.searchParams.delete('demo')
  return { code: code.trim() || null, cleanHref: `${url.pathname}${url.search}${url.hash}` }
}

/** The stored persona id, kept only when the server's list still contains it (a stale or foreign id is dropped). */
export function pickStoredUser(stored: string | null, users: ReadonlyArray<{ id: string }>): string | null {
  return stored !== null && users.some((u) => u.id === stored) ? stored : null
}

/** What the learner reads for a rate-limit (429) or busy (503) answer; null for every other error. */
export function limitMessage(err: { status: number; message: string; retryAfterSec?: number }): string | null {
  if (err.status !== 429 && err.status !== 503) return null
  const wait = err.retryAfterSec && err.retryAfterSec > 0 ? ` Try again in ${err.retryAfterSec >= 90 ? `${Math.ceil(err.retryAfterSec / 60)} min` : `${err.retryAfterSec} s`}.` : ''
  return `${err.message.replace(/\s+$/, '')}${wait}`
}

/** Shown on the gate page when entering worked (200) but the next request had no cookie: the browser dropped it. */
export const COOKIES_BLOCKED_MESSAGE = 'Cookies seem blocked (for example in an embedded frame).'

/** What the gate page shows when entering the demo failed: the server's wording (with the wait for 429), or a network line. */
export function describeEnterError(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status: unknown }).status === 'number') {
    const e = err as { status: number; message: string; retryAfterSec?: number }
    return limitMessage(e) ?? e.message
  }
  return 'Could not reach the server. Try again.'
}

/**
 * The persona a route needs when none is chosen yet (a deep link such as /student/lecture/<id>?demo=<code>): the first
 * persona of the route's role, `home` when the list has none, null when the route needs nothing or the chosen persona already has the route's role (a stored teacher on /student is switched).
 * `lastJudgedPath` is the path the guard last judged with a persona chosen; the same path is not judged again, only a new path or the first judgement.
 */
export function personaForRoute(
  pathname: string,
  users: ReadonlyArray<{ id: string; role: string }>,
  current: { id: string; role: string } | null,
  lastJudgedPath: string | null = null,
): { select: string } | { home: true } | null {
  // The persona changed while the path did not: the top bar sets the persona (urgent render) and then navigates (a transition),
  // so the guard sees the new persona on the old path. Judging that pair would switch back to the old page's role.
  if (current !== null && lastJudgedPath === pathname) return null
  const role = /^\/student(\/|$)/.test(pathname) ? 'student' : /^\/teacher(\/|$)/.test(pathname) ? 'teacher' : null
  if (role === null || current?.role === role) return null
  const first = users.find((u) => u.role === role)
  return first ? { select: first.id } : { home: true }
}
