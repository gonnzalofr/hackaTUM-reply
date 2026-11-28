import { createContext, useContext } from 'react'
import type { User } from '@shared/core'

export interface UserState {
  /** The persona acting now; null until the persona list has loaded (or none is chosen yet). */
  user: User | null
  /** Personas for the one-click switcher: the server's list, never a built-in one. */
  users: User[]
  /**
   * loading: waiting for the first answer of GET /api/users; ready: the list is in; gated: the demo gate wants a code;
   * error: the server did not answer.
   */
  status: 'loading' | 'ready' | 'gated' | 'error'
  /** Public-demo visitor info (tier), null on an open server. */
  demo: { tier: 'demo' | 'presenter' } | null
  /** Why the gate page is showing beyond "enter a code": a failed `?demo=` link entry, or blocked cookies. null otherwise. */
  gate: { message: string; newTab?: boolean } | null
  /** Switch persona; every later API call carries the new id. */
  setUserId: (id: string) => void
  /** Submit a demo code (the gate page); rejects with ApiError. */
  enter: (code: string) => Promise<void>
  /** Reset demo: a fresh sandbox, then reload the app. */
  reset: () => Promise<void>
  /** Ask the server for the persona list again. */
  reload: () => void
}

export const UserContext = createContext<UserState | null>(null)

export function useUser(): UserState {
  const ctx = useContext(UserContext)
  if (!ctx) throw new Error('useUser must be used inside <UserProvider>')
  return ctx
}
