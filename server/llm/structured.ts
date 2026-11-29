/**
 * Structured-output calls (`messages.parse`) made outside the tutor loop, today the Socratic mode's judge, solver,
 * generator and report writer. They go through the same guards as `bedrockModelFn`: the process-wide semaphore, a retry
 * with jitter on 429/5xx, and one cost line per call. The SDK's own retries stay off (`maxRetries: 0` at the call site),
 * so a retry never stacks on top of ours.
 */
import { env } from '../env'
import { costUsd, defaultLog, isRetryable, sharedSemaphore, sleep, type CallLog, type Semaphore } from './client'
import { profileFor } from './profiles'

/** The slice of a parsed message the guard reads. */
export interface GuardedResult {
  stop_reason?: string | null
  usage?: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }
}

export interface GuardOptions {
  modelId: string
  maxRetries?: number
  backoffMs?: number
  log?: (entry: CallLog) => void
  /** Cancels the call: leaves the queue for a slot, stops retrying, and is passed to the request. The slot is always released. */
  signal?: AbortSignal
  /** The pool to take a slot from; default the process-wide one. Tests only. */
  semaphore?: Semaphore
}

export async function guardedCall<T extends GuardedResult>(call: (signal?: AbortSignal) => Promise<T>, opts: GuardOptions): Promise<T> {
  const profile = profileFor(opts.modelId)
  const maxRetries = opts.maxRetries ?? 2
  const backoffMs = opts.backoffMs ?? 600
  const log = opts.log ?? defaultLog
  const release = await (opts.semaphore ?? sharedSemaphore(env.bedrockConcurrency)).acquire(opts.signal)
  try {
    const started = Date.now()
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await call(opts.signal)
        const usage = {
          inputTokens: res.usage?.input_tokens ?? 0,
          outputTokens: res.usage?.output_tokens ?? 0,
          cacheReadTokens: res.usage?.cache_read_input_tokens ?? 0,
          cacheWriteTokens: res.usage?.cache_creation_input_tokens ?? 0,
        }
        log({ modelId: opts.modelId, latencyMs: Date.now() - started, attempts: attempt, usage, costUsd: costUsd(profile, usage), stopReason: (res.stop_reason ?? null) as CallLog['stopReason'] })
        return res
      } catch (err) {
        if (opts.signal?.aborted || attempt > maxRetries || !isRetryable(err)) throw err
        await sleep(backoffMs * 2 ** (attempt - 1) * (0.5 + Math.random()), opts.signal)
      }
    }
  } finally {
    release()
  }
}
