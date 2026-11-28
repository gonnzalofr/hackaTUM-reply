/**
 * Abuse limits for the public demo: in-memory sliding-window counters (one container, so no shared store), keyed by
 * visitor id, client IP or session id. Burst and count limits only: there is deliberately no spend cap.
 * Every limiter takes an injectable clock so tests do not sleep.
 */

export interface LimitResult {
  ok: boolean
  /** Seconds until the oldest counted hit leaves the window (0 when ok). */
  retryAfterSec: number
}

export interface LimiterOptions {
  windowMs: number
  max: number
  now?: () => number
  /** Most distinct keys kept; past it the oldest are evicted (a flood of distinct keys cannot grow the map). */
  maxKeys?: number
}

/** Sliding-window counter: `max` hits per key within `windowMs`. `check` only reads, `record` counts. */
export function createLimiter({ windowMs, max, now = Date.now, maxKeys = 20_000 }: LimiterOptions) {
  const hits = new Map<string, number[]>()
  const SWEEP_EVERY_MS = 30_000
  let lastSweep = -SWEEP_EVERY_MS // so the first sweep prunes, whatever the clock's origin

  const live = (key: string, t: number): number[] => {
    const list = (hits.get(key) ?? []).filter((x) => x > t - windowMs)
    if (list.length === 0) hits.delete(key)
    else hits.set(key, list)
    return list
  }

  /**
   * At the cap: drop keys whose hits have all expired (a full scan, at most once per 30 s), then evict the oldest keys
   * until under the cap. Map order is insertion order and `record` re-inserts, so the first key is the least recently hit.
   */
  const sweep = (t: number) => {
    if (hits.size < maxKeys) return
    if (t - lastSweep >= SWEEP_EVERY_MS) {
      lastSweep = t
      for (const key of [...hits.keys()]) live(key, t)
    }
    for (const key of hits.keys()) {
      if (hits.size < maxKeys) break
      hits.delete(key)
    }
  }

  const check = (key: string): LimitResult => {
    const t = now()
    const list = live(key, t)
    return list.length < max ? { ok: true, retryAfterSec: 0 } : { ok: false, retryAfterSec: Math.max(1, Math.ceil((list[0]! + windowMs - t) / 1000)) }
  }
  const record = (key: string): void => {
    const t = now()
    if (!hits.has(key)) sweep(t) // a key already held is re-inserted below, so it never needs room made for it
    const list = [...live(key, t), t]
    hits.delete(key)
    hits.set(key, list)
  }
  return {
    check,
    get size(): number {
      return hits.size
    },
    record,
    /** Counts the hit when it is allowed; a refused hit does not extend the window. */
    hit(key: string): LimitResult {
      const r = check(key)
      if (r.ok) record(key)
      return r
    },
  }
}

export interface TurnLimitConfig {
  visitorTurnsPerMin: number
  visitorTurnsPerDay: number
  sessionTurns: number
  ipTurnsPerMin: number
  ipTurnsPerDay: number
  enterFailuresPer15Min: number
  sandboxesPerHour: number
}

export interface LimitRefusal {
  /** Which limit refused the call: logged as `scope`. */
  scope: 'visitor_min' | 'visitor_day' | 'session' | 'ip_min' | 'ip_day' | 'enter_failures' | 'sandboxes'
  retryAfterSec: number
}

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

/** Entries kept per in-memory table before the oldest are evicted. */
const MAX_KEYS = 20_000

export function createLimits(cfg: TurnLimitConfig, now: () => number = Date.now, { maxKeys = MAX_KEYS }: { maxKeys?: number } = {}) {
  const visitorMin = createLimiter({ windowMs: MIN, max: cfg.visitorTurnsPerMin, now, maxKeys })
  const visitorDay = createLimiter({ windowMs: DAY, max: cfg.visitorTurnsPerDay, now, maxKeys })
  const ipMin = createLimiter({ windowMs: MIN, max: cfg.ipTurnsPerMin, now, maxKeys })
  const ipDay = createLimiter({ windowMs: DAY, max: cfg.ipTurnsPerDay, now, maxKeys })
  const enterFailures = createLimiter({ windowMs: 15 * MIN, max: cfg.enterFailuresPer15Min, now, maxKeys })
  const sandboxes = createLimiter({ windowMs: HOUR, max: cfg.sandboxesPerHour, now, maxKeys })
  const sessionTurns = new Map<string, number>()
  const ok: LimitResult = { ok: true, retryAfterSec: 0 }

  return {
    /**
     * Admit one turn or name the limit that refuses it. Every check runs before anything is counted, so a refused turn
     * uses up no allowance. `presenter` skips the per-IP, daily and per-session limits (the team on stage must never be
     * throttled by a shared venue address) but keeps the per-visitor burst limit.
     */
    admitTurn(args: { vid: string; ip: string; sessionId: string; presenter: boolean }): LimitRefusal | null {
      const { vid, ip, sessionId, presenter } = args
      const checks: Array<[LimitRefusal['scope'], LimitResult]> = [['visitor_min', visitorMin.check(vid)]]
      if (!presenter) {
        checks.push(
          ['visitor_day', visitorDay.check(vid)],
          ['ip_min', ipMin.check(ip)],
          ['ip_day', ipDay.check(ip)],
          ['session', (sessionTurns.get(sessionId) ?? 0) < cfg.sessionTurns ? ok : { ok: false, retryAfterSec: 0 }],
        )
      }
      for (const [scope, r] of checks) if (!r.ok) return { scope, retryAfterSec: r.retryAfterSec }
      visitorMin.record(vid)
      if (!presenter) {
        visitorDay.record(vid)
        ipMin.record(ip)
        ipDay.record(ip)
        const n = (sessionTurns.get(sessionId) ?? 0) + 1
        sessionTurns.delete(sessionId)
        sessionTurns.set(sessionId, n) // re-inserted: the first key is the least recently counted
        for (const key of sessionTurns.keys()) {
          if (sessionTurns.size <= maxKeys) break
          sessionTurns.delete(key)
        }
      }
      return null
    },
    /** Entry attempts: blocked once the IP has `enterFailuresPer15Min` failures in the window. */
    enterBlocked: (ip: string): LimitResult => enterFailures.check(ip),
    recordEnterFailure: (ip: string): void => enterFailures.record(ip),
    /** A new sandbox (a fresh visitor id) for this IP; refused past `sandboxesPerHour`. */
    admitSandbox: (ip: string): LimitResult => sandboxes.hit(ip),
  }
}

export type Limits = ReturnType<typeof createLimits>
