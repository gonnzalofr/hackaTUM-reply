/**
 * Per-session turn lock on top of `DataStore.tryLockSession` (the port takes the lock atomically).
 * Derived from LearnHarness `src/server/chat-handler.ts` (a turn already running for the chat -> 409): the learner
 * cannot answer or send while a turn is in flight. A lock older than the TTL is treated as stale (crashed process).
 */
import type { SessionId } from '../../../shared/core'
import type { DataStore } from '../../db/ports'
import { TurnError } from './contracts'

export const LOCK_TTL_MS = 120_000

/** Takes the lock or throws `TurnError('locked')`. The caller MUST call the returned release (in `finally`). */
export async function acquireSessionLock(store: DataStore, sessionId: SessionId): Promise<() => Promise<void>> {
  if (!(await store.tryLockSession(sessionId, LOCK_TTL_MS))) {
    throw new TurnError('locked', 'A turn is already running for this session')
  }
  let released = false
  return async () => {
    if (released) return
    released = true
    await store.unlockSession(sessionId)
  }
}
