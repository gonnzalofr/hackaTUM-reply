/** One-click persona state (teacher, strong student, struggling student). The id is injected as `X-User-Id` by api.ts. */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { User } from '@shared/core'
import { getStoredUserId, listUsers, setApiUserId } from './api'
import { FALLBACK_PERSONAS, UserContext, type UserState } from './user-state'

export function UserProvider({ children }: { children: ReactNode }) {
  const [users, setUsers] = useState<User[]>(FALLBACK_PERSONAS)
  const [userId, setId] = useState<string | null>(() => getStoredUserId())

  useEffect(() => {
    let alive = true
    listUsers().then(
      (u) => {
        if (alive && u.length > 0) setUsers(u)
      },
      () => {
        /* keep the fallback personas */
      },
    )
    return () => {
      alive = false
    }
  }, [])

  const setUserId = useCallback((id: string) => {
    setApiUserId(id) // before the state update, so requests fired by the re-render already use it
    setId(id)
  }, [])

  const user = useMemo(() => users.find((u) => u.id === userId) ?? null, [users, userId])
  const value = useMemo<UserState>(() => ({ user, users, setUserId }), [user, users, setUserId])
  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}
