/**
 * One-click persona state (teacher, strong student, struggling student). The id is injected as `X-User-Id` by api.ts.
 * The persona list always comes from GET /api/users: there are no built-in personas, so with the public-demo gate on a
 * visitor can only ever act as one of their own sandbox students. A stored persona that is not in the list is dropped.
 * `?demo=<code>` on the landing URL enters the demo and is removed from the address bar before anything else happens.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { User } from '@shared/core'
import { ApiError, enterDemo, getPersonas, getStoredUserId, onGateRequired, resetDemo, setApiUserId, type Personas } from './api'
import { COOKIES_BLOCKED_MESSAGE, describeEnterError, pickStoredUser, takeDemoCode } from './demo-access'
import { UserContext, type UserState } from './user-state'

/** The in-flight `?demo=` entry, shared by every effect run (React StrictMode runs the effect twice). */
let pendingEnter: Promise<{ ok: true } | { ok: false; message: string }> | null = null

export function UserProvider({ children }: { children: ReactNode }) {
  const [users, setUsers] = useState<User[]>([])
  const [demo, setDemo] = useState<Personas['demo']>(null)
  const [status, setStatus] = useState<UserState['status']>('loading')
  const [userId, setId] = useState<string | null>(() => getStoredUserId())
  const [attempt, setAttempt] = useState(0)
  const [gate, setGate] = useState<UserState['gate']>(null)
  /** An entry (link or gate form) succeeded and its cookie has not been seen working yet. */
  const entered = useRef(false)

  useEffect(() => {
    let alive = true
    void (async () => {
      const { code, cleanHref } = takeDemoCode(window.location.href)
      if (code !== null) {
        window.history.replaceState(window.history.state, '', cleanHref) // the code never stays in the URL or history
        pendingEnter = enterDemo(code).then(
          () => ({ ok: true as const }),
          (e: unknown) => ({ ok: false as const, message: describeEnterError(e) }), // lands on the gate page below, with this message
        )
      }
      let linkError: string | null = null
      if (attempt === 0) {
        const entry = await pendingEnter
        if (entry?.ok) entered.current = true
        else if (entry) linkError = entry.message
      }
      try {
        const p = await getPersonas()
        if (!alive) return
        entered.current = false
        setGate(null)
        setUsers(p.users)
        setDemo(p.demo)
        const kept = pickStoredUser(getStoredUserId(), p.users)
        if (kept === null) setApiUserId(null)
        setId(kept)
        setStatus('ready')
      } catch (e) {
        if (!alive) return
        setUsers([])
        const gated = e instanceof ApiError && e.code === 'demo_access_required'
        // Entering worked but the very next request has no cookie: the browser is dropping it (blocked, or an embedded frame).
        if (gated) setGate(entered.current ? { message: COOKIES_BLOCKED_MESSAGE, newTab: true } : linkError ? { message: linkError } : null)
        entered.current = false
        setStatus(gated ? 'gated' : 'error')
      }
    })()
    return () => {
      alive = false
    }
  }, [attempt])

  // The cookie expired (or was cleared) while the app was open: back to the gate page.
  useEffect(() => onGateRequired(() => setStatus('gated')), [])

  const setUserId = useCallback((id: string) => {
    setApiUserId(id) // before the state update, so requests fired by the re-render already use it
    setId(id)
  }, [])

  const enter = useCallback(async (code: string) => {
    await enterDemo(code)
    entered.current = true
    setStatus('loading')
    setAttempt((n) => n + 1)
  }, [])

  const reset = useCallback(async () => {
    await resetDemo()
    setApiUserId(null)
    window.location.assign('/') // a clean reload: no session or roadmap of the old sandbox stays in memory
  }, [])

  const reload = useCallback(() => {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }, [])

  const user = useMemo(() => users.find((u) => u.id === userId) ?? null, [users, userId])
  const value = useMemo<UserState>(() => ({ user, users, status, demo, gate, setUserId, enter, reset, reload }), [user, users, status, demo, gate, setUserId, enter, reset, reload])
  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}
