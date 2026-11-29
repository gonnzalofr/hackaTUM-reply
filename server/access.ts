/**
 * Access control of the public demo (the gate). Everything here is off when `DEMO_CODE` is unset (dev, tests, CI):
 * no cookie is asked for, no limit applies, `X-User-Id` works as before.
 *
 * When on:
 *  - `POST /api/demo/enter {code}` swaps a demo or presenter code for an HMAC-signed HttpOnly cookie `{vid, tier, exp}`.
 *  - Every other /api route (except /api/health) needs that cookie. `X-User-Id` is then restricted to the visitor's
 *    allowed set: the teacher plus the visitor's own two sandbox students (demo tier), or the canonical seed users
 *    (presenter tier). Two visitors therefore never share a session, a roadmap overlay, a note or a turn lock.
 *  - The demo tier is read-only for the teacher (uploads, publishing, teacher-roadmap turns); the presenter tier writes.
 *  - Turns are rate limited per visitor, per IP and per session (server/limits.ts). There is no spend cap by decision.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { getConnInfo } from '@hono/node-server/conninfo'
import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { User } from '../shared/core'
import type { DataStore } from './db/ports'
import { DEMO_USERS, SEED_IDS, notesFor } from './db/seed'
import { extraNotesFor } from './db/seed-extra'
import { env } from './env'
import { createLimits, type Limits, type TurnLimitConfig } from './limits'
import type { AppEnv } from './routes'

export const COOKIE_NAME = 'vitruvian_demo'
export const COOKIE_TTL_SEC = 24 * 60 * 60
export type Tier = 'demo' | 'presenter'
export interface Visitor {
  vid: string
  tier: Tier
}

// --- the signed cookie -------------------------------------------------------------------------------------------
interface TokenPayload extends Visitor {
  /** Expiry, unix seconds. */
  exp: number
  /** Which code issued it (`codeBinding`): rotating the code invalidates every cookie minted under the old one. */
  ch?: string
}

const b64 = (buf: Buffer | string) => Buffer.from(buf).toString('base64url')
const mac = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest()

/** `base64url(json).base64url(hmac-sha256)`. */
export function signToken(payload: TokenPayload, secret: string): string {
  const body = b64(JSON.stringify(payload))
  return `${body}.${b64(mac(body, secret))}`
}

/** The payload when the signature matches and the token has not expired; null otherwise (never throws). */
export function verifyToken(token: string | undefined, secret: string, nowSec: number = Math.floor(Date.now() / 1000)): TokenPayload | null {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [body, sig] = parts as [string, string]
  const given = Buffer.from(sig, 'base64url')
  const expected = mac(body, secret)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<TokenPayload>
    if (typeof p.vid !== 'string' || !p.vid || (p.tier !== 'demo' && p.tier !== 'presenter') || typeof p.exp !== 'number' || p.exp <= nowSec) return null
    return { vid: p.vid, tier: p.tier, exp: p.exp, ...(p.ch !== undefined ? { ch: p.ch } : {}) }
  } catch {
    return null
  }
}

/** Constant-time string comparison (both sides hashed first, so lengths never leak). */
function sameSecret(a: string, b: string): boolean {
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())
}

// --- client address ----------------------------------------------------------------------------------------------
/**
 * Which socket peers count as the reverse proxy: loopback (dev: Vite's proxy) and the exact addresses listed
 * (`TRUSTED_PROXIES`; in compose, Caddy's pinned address). Any other private peer is not trusted, so another
 * client on the same network cannot set `X-Real-IP` and dodge the per-IP limits.
 */
export function trustedProxy(addresses: readonly string[]): (remote: string | undefined) => boolean {
  const listed = new Set(addresses.map((a) => a.trim().replace(/^::ffff:/i, '').toLowerCase()).filter(Boolean))
  return (remote) => {
    if (!remote) return false
    const a = remote.replace(/^::ffff:/i, '').toLowerCase()
    return a === '::1' || /^127\.\d+\.\d+\.\d+$/.test(a) || listed.has(a)
  }
}

/**
 * The visitor's address: `X-Real-IP` (set by Caddy from the real peer) only when the socket peer is the proxy, never
 * from an arbitrary client; else the socket address. `trust` says which socket peers count as the proxy.
 */
export function clientIp(c: Context, trust: (remote: string | undefined) => boolean = trustedProxy([])): string {
  let remote: string | undefined
  try {
    remote = getConnInfo(c).remote.address
  } catch {
    remote = undefined // no socket (app.request in tests)
  }
  const real = c.req.header('x-real-ip')?.trim()
  if (real && trust(remote)) return real.slice(0, 64)
  return remote?.replace(/^::ffff:/i, '') ?? 'unknown'
}

// --- sandbox students --------------------------------------------------------------------------------------------
export const sandboxId = (vid: string, persona: 'alex' | 'sam') => `demo:${vid}:${persona}`

/** The visitor's own copies of the two seeded students (same name and persona, their own ids). */
export function sandboxUsers(vid: string): User[] {
  return DEMO_USERS.filter((u) => u.role === 'student').map((u) => ({
    ...u,
    id: sandboxId(vid, u.id === SEED_IDS.sam ? 'sam' : 'alex'),
    profile: { ...u.profile, sandboxId: vid },
  }))
}

/** The `X-User-Id` values a visitor may act as. */
export function allowedUserIds(v: Visitor): string[] {
  return v.tier === 'presenter'
    ? [SEED_IDS.teacher, SEED_IDS.alex, SEED_IDS.sam]
    : [SEED_IDS.teacher, sandboxId(v.vid, 'alex'), sandboxId(v.vid, 'sam')]
}

/** Students the teacher's readiness overview lists: the visitor's own sandbox (demo) or the canonical students (presenter). */
export function readinessRoster(users: readonly User[], visitor: Visitor | undefined): User[] {
  const students = users.filter((u) => u.role === 'student')
  if (!visitor) return students
  const allowed = new Set(allowedUserIds(visitor))
  return students.filter((u) => allowed.has(u.id))
}

// --- the gate ----------------------------------------------------------------------------------------------------
export interface AccessOptions {
  /** Empty = gate off. */
  demoCode: string
  presenterCode?: string
  /** HMAC key; empty while the gate is on = a random per-process key. */
  cookieSecret?: string
  limits?: TurnLimitConfig
  /** Which socket peers are the reverse proxy (their `X-Real-IP` is believed). Default: loopback plus `TRUSTED_PROXIES`. */
  trustProxy?: (remote: string | undefined) => boolean
  /** True while the model-call queue is full: demo-tier turns are refused with 503. */
  modelQueueFull?: () => boolean
  /** Visitors whose sandbox is remembered as provisioned (oldest evicted first). Default 5000. */
  maxProvisioned?: number
  now?: () => number
  log?: (entry: Record<string, unknown>) => void
}

export const accessFromEnv = (modelQueueFull?: () => boolean): AccessOptions => ({
  demoCode: env.demoCode,
  presenterCode: env.presenterCode,
  cookieSecret: env.demoCookieSecret,
  limits: env.limits,
  modelQueueFull,
})

const defaultLog = (entry: Record<string, unknown>) => console.log(JSON.stringify({ ts: new Date().toISOString(), ...entry }))

export type Access = ReturnType<typeof createAccess>

export function createAccess(store: DataStore, opts: AccessOptions) {
  const demoCode = opts.demoCode.trim()
  const presenterCode = (opts.presenterCode ?? '').trim()
  const enabled = demoCode !== ''
  const log = opts.log ?? defaultLog
  const now = opts.now ?? Date.now
  const trust = opts.trustProxy ?? trustedProxy(env.trustedProxies)
  const limits: Limits = createLimits(opts.limits ?? env.limits, now)
  if (enabled && opts.cookieSecret && opts.cookieSecret.length < 16) throw new Error('DEMO_COOKIE_SECRET must be at least 16 characters')
  const secret = opts.cookieSecret || randomBytes(32).toString('hex')
  if (enabled && !opts.cookieSecret) log({ event: 'demo_cookie_secret_missing', note: 'DEMO_COOKIE_SECRET unset: using a random key, visitors lose access on every restart' })

  if (!enabled && presenterCode) log({ event: 'presenter_code_without_demo_code', note: 'PRESENTER_CODE is set but DEMO_CODE is not: the gate is off and the presenter code does nothing' })

  /** Binds a cookie to the code that issued it, without putting anything guessable in the (readable) cookie. */
  const codeBinding = (tier: Tier) => createHmac('sha256', secret).update(`${tier}:${tier === 'presenter' ? presenterCode : demoCode}`).digest('base64url').slice(0, 16)

  const ip = (c: Context) => clientIp(c, trust)
  const ua = (c: Context) => (c.req.header('user-agent') ?? '').slice(0, 120)
  const visitorOf = (c: Context<AppEnv>): Visitor | undefined => c.get('visitor')

  const tooMany = (c: Context, retryAfterSec: number, message: string) => {
    if (retryAfterSec > 0) c.header('Retry-After', String(retryAfterSec))
    return c.json({ error: 'rate_limited', message, retryAfterSec }, 429)
  }

  // Sandbox rows are created once per visitor per process (the newest `maxProvisioned` are remembered; an evicted
  // visitor is simply checked again on their next request).
  const maxProvisioned = opts.maxProvisioned ?? 5000
  const provisioned = new Map<string, Promise<void>>()
  function ensureSandbox(vid: string): Promise<void> {
    let p = provisioned.get(vid)
    if (!p) {
      p = (async () => {
        for (const u of sandboxUsers(vid)) {
          // A sandbox that already exists (a restart, an evicted entry) keeps its rows: a visitor's note edits survive.
          if (await store.getUser(u.id)) continue
          await store.upsertUser(u)
          for (const note of notesFor(u.id, u.profile.persona === 'struggling')) await store.upsertConceptNote(note)
          // A database seeded before the extra courses has no such lecture: skip those notes rather than fail the visitor's entry.
          for (const note of extraNotesFor(u.id, u.profile.persona)) {
            if (await store.getLecture(String(note.meta.sourceLectureId))) await store.upsertConceptNote(note)
          }
        }
      })()
      provisioned.set(vid, p)
      for (const key of provisioned.keys()) {
        if (provisioned.size <= maxProvisioned) break
        provisioned.delete(key)
      }
      p.catch(() => provisioned.delete(vid))
    }
    return p
  }

  const isSecure = (c: Context) => c.req.header('x-forwarded-proto')?.split(',')[0]?.trim() === 'https' || new URL(c.req.url).protocol === 'https:'
  const cookieAttrs = (c: Context) => ({ httpOnly: true, secure: isSecure(c), sameSite: 'Lax' as const, path: '/' })

  function issue(c: Context, visitor: Visitor): void {
    const exp = Math.floor(now() / 1000) + COOKIE_TTL_SEC
    setCookie(c, COOKIE_NAME, signToken({ ...visitor, exp, ch: codeBinding(visitor.tier) }, secret), { ...cookieAttrs(c), maxAge: COOKIE_TTL_SEC })
  }

  /** The visitor behind a valid cookie, and when under half its life is left, the expiry it has (for sliding renewal). */
  const cookieVisitor = (c: Context): (Visitor & { exp: number }) | null => {
    const p = verifyToken(getCookie(c, COOKIE_NAME), secret, Math.floor(now() / 1000))
    if (!p || p.ch !== codeBinding(p.tier)) return null
    return { vid: p.vid, tier: p.tier, exp: p.exp }
  }

  const newVid = () => randomBytes(12).toString('base64url')

  /** Starts a visitor's session: a fresh sandbox for the demo tier, counted against the per-IP hourly allowance. */
  async function admitNewVisitor(c: Context, tier: Tier): Promise<{ visitor: Visitor } | { refused: Response }> {
    if (tier === 'demo') {
      const r = limits.admitSandbox(ip(c))
      if (!r.ok) {
        log({ event: 'rate_limited', scope: 'sandboxes', ip: ip(c), retryAfterSec: r.retryAfterSec })
        return { refused: tooMany(c, r.retryAfterSec, 'Too many new demo sandboxes from this address.') }
      }
    }
    const visitor: Visitor = { vid: newVid(), tier }
    if (tier === 'demo') await ensureSandbox(visitor.vid)
    return { visitor }
  }

  const routes = new Hono<AppEnv>()

  routes.post('/demo/enter', async (c) => {
    if (!enabled) return c.json({ gate: false })
    const addr = ip(c)
    // Parse first: the check, the comparison and the failure record below then run in one synchronous step, so
    // concurrent wrong codes cannot all pass the block before any of them is counted.
    const body = (await c.req.json().catch(() => null)) as { code?: unknown } | null
    const code = typeof body?.code === 'string' ? body.code.trim().slice(0, 200) : ''
    const blocked = limits.enterBlocked(addr)
    if (!blocked.ok) {
      log({ event: 'rate_limited', scope: 'enter_failures', ip: addr, retryAfterSec: blocked.retryAfterSec })
      return tooMany(c, blocked.retryAfterSec, 'Too many wrong codes. Wait a few minutes.')
    }
    const tier: Tier | null = code && presenterCode && sameSecret(code, presenterCode) ? 'presenter' : code && sameSecret(code, demoCode) ? 'demo' : null
    if (!tier) {
      limits.recordEnterFailure(addr)
      log({ event: 'demo_enter_failed', ip: addr, ua: ua(c) }) // never the submitted code
      return c.json({ error: 'invalid_code', message: 'That code is not valid.' }, 401)
    }
    // A visitor who already holds a cookie of the same tier keeps their sandbox; a new one is a new sandbox.
    const existing = cookieVisitor(c)
    let visitor: Visitor
    if (existing && existing.tier === tier) {
      visitor = existing
      if (tier === 'demo') await ensureSandbox(visitor.vid)
    } else {
      const admitted = await admitNewVisitor(c, tier)
      if ('refused' in admitted) return admitted.refused
      visitor = admitted.visitor
    }
    issue(c, visitor)
    log({ event: 'demo_enter_ok', ip: addr, tier: visitor.tier, vid: visitor.vid, ua: ua(c) })
    return c.json({ ok: true, tier: visitor.tier })
  })

  /** Reset demo: the same tier with a fresh visitor id, so a new empty sandbox (the old rows are simply abandoned). */
  routes.post('/demo/reset', async (c) => {
    const existing = enabled ? cookieVisitor(c) : null
    if (!existing) return c.json({ error: 'demo_access_required', message: 'Enter the demo code first.' }, 401)
    const admitted = await admitNewVisitor(c, existing.tier)
    if ('refused' in admitted) return admitted.refused
    issue(c, admitted.visitor)
    log({ event: 'demo_reset', ip: ip(c), tier: existing.tier, vid: admitted.visitor.vid, previousVid: existing.vid })
    return c.json({ ok: true, tier: admitted.visitor.tier })
  })

  routes.post('/demo/logout', (c) => {
    deleteCookie(c, COOKIE_NAME, cookieAttrs(c))
    return c.json({ ok: true })
  })

  /** Cookie check, then the sandbox for a demo visitor. No-op when the gate is off. */
  const guard: MiddlewareHandler<AppEnv> = async (c, next) => {
    if (!enabled) return next()
    const visitor = cookieVisitor(c)
    if (!visitor) {
      log({ event: 'auth_rejected', ip: ip(c), path: c.req.path, reason: getCookie(c, COOKIE_NAME) ? 'bad_or_expired_cookie' : 'no_cookie' })
      return c.json({ error: 'demo_access_required', message: 'Enter the demo code to continue.' }, 401)
    }
    c.set('visitor', { vid: visitor.vid, tier: visitor.tier })
    if (visitor.tier === 'demo') await ensureSandbox(visitor.vid)
    // Sliding renewal: a visitor in the middle of a session never has the cookie expire under them.
    if (visitor.exp - Math.floor(now() / 1000) < COOKIE_TTL_SEC / 2) issue(c, { vid: visitor.vid, tier: visitor.tier })
    return next()
  }

  /** After the user is loaded: a visitor may only act as a member of their allowed set. Returns the refusal or null. */
  function checkUser(c: Context<AppEnv>, userId: string): Response | null {
    const visitor = visitorOf(c)
    if (!visitor || allowedUserIds(visitor).includes(userId)) return null
    log({ event: 'auth_rejected', ip: ip(c), path: c.req.path, vid: visitor.vid, reason: 'user_not_allowed' })
    return c.json({ error: 'forbidden', message: 'That user is not part of your demo.' }, 403)
  }

  /** `POST /sessions/:id/turn`: queue pressure, teacher read-only and the turn limits, before the route runs. */
  const turnGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
    // The team on stage is never turned away by queue pressure (the demo tier is; a turn then fails with `busy` in-stream).
    if (visitorOf(c)?.tier !== 'presenter' && opts.modelQueueFull?.()) {
      log({ event: 'rate_limited', scope: 'model_queue', ip: ip(c) })
      c.header('Retry-After', '5')
      return c.json({ error: 'busy', message: 'The tutor is busy right now.', retryAfterSec: 5 }, 503)
    }
    const visitor = visitorOf(c)
    if (!visitor) return next()
    const sessionId = c.req.param('id') ?? ''
    const session = await store.getSession(sessionId)
    // Not the caller's session: the route answers 404/403, and nothing is counted against someone else's session.
    if (!session || session.userId !== c.get('user').id) return next()
    if (session.kind === 'teacher_roadmap' && visitor.tier === 'demo') return blockTeacherWrite(c)
    const refusal = limits.admitTurn({ vid: visitor.vid, ip: ip(c), sessionId, presenter: visitor.tier === 'presenter' })
    if (!refusal) return next()
    log({ event: 'rate_limited', scope: refusal.scope, ip: ip(c), vid: visitor.vid, sessionId, retryAfterSec: refusal.retryAfterSec })
    return tooMany(
      c,
      refusal.retryAfterSec,
      refusal.scope === 'session' ? 'This conversation reached its turn limit for the demo. Use "Reset demo" for a fresh one.' : 'You are going a little fast. Wait a moment.',
    )
  }

  /**
   * `POST /lectures/:id/socratic-report/questions/:questionId/suggestion`: one live model call, open to the demo tier
   * (judges click it on the simulated report), so it gets a turn's queue check and per-visitor and per-IP limits. The
   * counter key carries the visitor, so the per-session cap is per visitor and question, never shared between visitors.
   */
  const suggestionGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
    const visitor = visitorOf(c)
    if (visitor?.tier !== 'presenter' && opts.modelQueueFull?.()) {
      log({ event: 'rate_limited', scope: 'model_queue', ip: ip(c) })
      c.header('Retry-After', '5')
      return c.json({ error: 'busy', message: 'The assistant is busy right now.', retryAfterSec: 5 }, 503)
    }
    // Students pass through for the route's own 403, as in uploadGuard: only a teacher's call can reach the model.
    if (!visitor || c.get('user').role !== 'teacher') return next()
    const key = `suggestion:${visitor.vid}:${(c.req.param('id') ?? '').slice(0, 80)}:${(c.req.param('questionId') ?? '').slice(0, 80)}`
    const refusal = limits.admitTurn({ vid: visitor.vid, ip: ip(c), sessionId: key, presenter: visitor.tier === 'presenter' })
    if (!refusal) return next()
    log({ event: 'rate_limited', scope: refusal.scope, ip: ip(c), vid: visitor.vid, path: c.req.path, retryAfterSec: refusal.retryAfterSec })
    return tooMany(c, refusal.retryAfterSec, 'You are going a little fast. Wait a moment.')
  }

  function blockTeacherWrite(c: Context<AppEnv>, message = 'Teacher editing is read-only in the public demo.'): Response {
    log({ event: 'teacher_write_blocked', ip: ip(c), vid: visitorOf(c)?.vid, path: c.req.path })
    return c.json({ error: 'demo_read_only', message }, 403)
  }

  /**
   * `GET /sessions/:id`: the demo tier never reads a teacher_roadmap conversation. Those sessions belong to the one
   * canonical teacher user, which every visitor may act as, so the presenter's co-design transcript would be visible.
   */
  const guardSessionRead: MiddlewareHandler<AppEnv> = async (c, next) => {
    if (visitorOf(c)?.tier !== 'demo') return next()
    const session = await store.getSession(c.req.param('id') ?? '')
    return session?.kind === 'teacher_roadmap' ? blockTeacherWrite(c, 'The teacher co-design conversation is not available in the public demo.') : next()
  }

  /**
   * Teacher writes (upload, publish), mounted by app.ts ahead of the route: the demo tier may not, the presenter tier and
   * the open (gate off) mode may. Students pass through so the route's own teachers-only check still answers them.
   */
  const requireTeacherWrite: MiddlewareHandler<AppEnv> = async (c, next) =>
    visitorOf(c)?.tier === 'demo' && c.get('user').role === 'teacher' ? blockTeacherWrite(c) : next()

  /**
   * Teacher upload, which may call the model (an exam PDF is segmented by one call, retried once). Mounted after
   * `requireTeacherWrite`, which already stops the demo tier, so only the presenter tier (and the open mode, where
   * nothing is limited) gets here. The upload counts against the visitor burst limit like a turn does (keyed by the
   * lecture instead of a session); the model call itself asks for queue priority, so a full queue never refuses the
   * team on stage. Students and other non-teachers pass through for the route's own 403.
   */
  const uploadGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
    const visitor = visitorOf(c)
    if (!visitor || c.get('user').role !== 'teacher') return next()
    if (visitor.tier === 'demo') return blockTeacherWrite(c)
    const refusal = limits.admitTurn({ vid: visitor.vid, ip: ip(c), sessionId: `upload:${c.req.param('id') ?? ''}`, presenter: true })
    if (!refusal) return next()
    log({ event: 'rate_limited', scope: refusal.scope, ip: ip(c), vid: visitor.vid, path: c.req.path, retryAfterSec: refusal.retryAfterSec })
    return tooMany(c, refusal.retryAfterSec, 'You are going a little fast. Wait a moment.')
  }

  return { enabled, routes, guard, checkUser, turnGuard, suggestionGuard, requireTeacherWrite, uploadGuard, guardSessionRead, ip }
}
