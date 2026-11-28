import { randomUUID } from 'node:crypto'
import type { DataStore } from '../../db/ports'
import type { SessionId } from '../../../shared/core'
import { TurnError } from './contracts'

/** A lock not renewed for this long is considered abandoned (a crashed turn) and may be taken over. */
export const LOCK_TTL_MS = 120_000
/** While a turn runs its lock is renewed this often, so a long turn (queued behind the model, several calls) keeps it. */
export const LOCK_RENEW_MS = 30_000

/**
 * Take the session's turn lock or fail with a `locked` TurnError. The returned function releases it, but only
 * while this acquisition still owns it: a turn that outlived the TTL must not free a lock another turn now holds.
 */
export async function acquireSessionLock(store: DataStore, sessionId: SessionId): Promise<() => Promise<void>> {
  const token = randomUUID()
  if (!(await store.tryLockSession(sessionId, LOCK_TTL_MS, token))) {
    throw new TurnError('locked', 'A turn is already running for this session. Wait for it to finish.')
  }
  // The holder renews its own lock (`tryLockSession` accepts the same token). A turn that lost the lock stops renewing.
  const timer = setInterval(() => {
    store.tryLockSession(sessionId, LOCK_TTL_MS, token).then(
      (held) => {
        if (!held) clearInterval(timer)
      },
      () => {}, // a failed renewal is retried on the next tick; the TTL is four renewals long
    )
  }, LOCK_RENEW_MS)
  timer.unref()
  return () => {
    clearInterval(timer)
    return store.unlockSession(sessionId, token)
  }
}
