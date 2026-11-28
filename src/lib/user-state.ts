import { createContext, useContext } from 'react'
import type { User } from '@shared/core'

export interface UserState {
  /** The persona acting now; null until the persona list has loaded. */
  user: User | null
  /** Demo personas for the one-click switcher. */
  users: User[]
  /** Switch persona; every later API call carries the new id. */
  setUserId: (id: string) => void
}

export const UserContext = createContext<UserState | null>(null)

export function useUser(): UserState {
  const ctx = useContext(UserContext)
  if (!ctx) throw new Error('useUser must be used inside <UserProvider>')
  return ctx
}

/** Used when GET /api/users is unavailable. The ids must match SEED_IDS in server/db/seed.ts. */
export const FALLBACK_PERSONAS: User[] = [
  { id: 'prof-mueller', role: 'teacher', name: 'Prof. Mueller', profile: {} },
  { id: 'student-alex', role: 'student', name: 'Alex (Strong)', profile: {} },
  { id: 'student-sam', role: 'student', name: 'Sam (Struggling)', profile: {} },
]
