/**
 * The one seam to the LLM in dev and prod: `ModelFn` over `messages.stream` of `AnthropicBedrock` (or `Anthropic`).
 * Cache breakpoints: last system block, last tool, last history block (so the 16K+ token prefix stays warm and the
 * per-turn `tail` notes, which come after the breakpoint, never bust it). A semaphore caps concurrent calls, 429/5xx
 * retry with jitter, and every call logs tokens, cache reads and an estimated cost.
 */
import type { ContentBlock, ContentBlockParam, MessageParam, TextBlockParam, Tool } from '@anthropic-ai/sdk/resources/messages'
import type { ModelFn, ModelRequest, ModelResponse, ModelUsage } from '../agent/core/contracts'
import { DEFAULT_PROFILE, type ModelProfile } from './profiles'

/** The slice of the SDK client the wrapper uses (AnthropicBedrock and Anthropic both satisfy it). */
export interface StreamingClient {
  messages: {
    stream(params: Record<string, unknown>, options?: { signal?: AbortSignal }): StreamHandle
  }
}
interface StreamHandle {
  on(event: 'text', listener: (delta: string) => void): unknown
  finalMessage(): Promise<{
    content: ContentBlock[]
    stop_reason: ModelResponse['stopReason']
    usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }
  }>
}

export interface CallLog {
  modelId: string
  latencyMs: number
  attempts: number
  usage: ModelUsage
  costUsd: number
  stopReason: ModelResponse['stopReason']
}

export interface BedrockModelOptions {
  profile?: ModelProfile
  /** Max concurrent in-flight calls for this ModelFn. */
  concurrency?: number
  /** Callers allowed to wait for a free slot; beyond it a call fails with `ModelQueueFullError`. Default: unbounded. */
  maxQueue?: number
  maxRetries?: number
  /** Base backoff in ms (doubles per attempt, plus jitter). Tests set 0. */
  backoffMs?: number
  /** Per-call cost log; default prints one JSON line. */
  log?: (entry: CallLog) => void
}

// --- semaphore -------------------------------------------------------------------
/** Thrown when the wait queue is full: the caller maps it to a 503 with `Retry-After`. */
export class ModelQueueFullError extends Error {
  readonly status = 503
  readonly retryAfterSec = 5
  constructor() {
    super('The tutor is busy right now. Try again in a few seconds.')
    this.name = 'ModelQueueFullError'
  }
}

/**
 * Caps concurrent calls at `max`; at most `maxWaiting` callers may queue behind them (more: `ModelQueueFullError`).
 * A waiter whose `signal` aborts leaves the queue at once and rejects, so abandoned requests never pile up.
 */
export function createSemaphore(max: number, maxWaiting: number = Number.POSITIVE_INFINITY) {
  let active = 0
  const waiting: Array<() => void> = []
  return {
    get waiting(): number {
      return waiting.length
    },
    get full(): boolean {
      return active >= max && waiting.length >= maxWaiting
    },
    /** `priority`: ignores the wait cap and is served before the waiters ahead of it (never refused with `ModelQueueFullError`). */
    async acquire(signal?: AbortSignal, opts: { priority?: boolean } = {}): Promise<() => void> {
      if (signal?.aborted) throw signal.reason ?? new Error('aborted')
      if (active >= max) {
        if (waiting.length >= maxWaiting && !opts.priority) throw new ModelQueueFullError()
        await new Promise<void>((resolve, reject) => {
          const grant = () => {
            signal?.removeEventListener('abort', onAbort)
            resolve()
          }
          const onAbort = () => {
            const i = waiting.indexOf(grant)
            if (i >= 0) waiting.splice(i, 1)
            reject(signal?.reason ?? new Error('aborted'))
          }
          if (opts.priority) waiting.unshift(grant)
          else waiting.push(grant)
          signal?.addEventListener('abort', onAbort, { once: true })
        })
      } else active++
      // A released slot is handed straight to the next waiter (active stays constant), else freed.
      let released = false
      return () => {
        if (released) return
        released = true
        const next = waiting.shift()
        if (next) next()
        else active--
      }
    },
  }
}

// --- request building ---------------------------------------------------------------
const CACHE = { type: 'ephemeral' } as const

function withCacheOnLastBlock(message: MessageParam): MessageParam {
  if (message.role === 'system') return message
  const blocks: ContentBlockParam[] =
    typeof message.content === 'string' ? [{ type: 'text', text: message.content }] : [...message.content]
  const last = blocks[blocks.length - 1]
  if (!last || (last.type === 'text' && last.text.length === 0)) return { ...message, content: blocks } as MessageParam
  if (last.type === 'thinking' || last.type === 'redacted_thinking') return { ...message, content: blocks } as MessageParam
  blocks[blocks.length - 1] = { ...last, cache_control: CACHE } as ContentBlockParam
  return { ...message, content: blocks } as MessageParam
}

function withoutThinking(message: MessageParam): MessageParam {
  if (message.role !== 'assistant' || typeof message.content === 'string') return message
  return { ...message, content: message.content.filter((b) => b.type !== 'thinking' && b.type !== 'redacted_thinking') } as MessageParam
}

/** Exported for tests: the exact params sent for a ModelRequest. */
export function buildParams(req: ModelRequest, profile: ModelProfile): Record<string, unknown> {
  const system: TextBlockParam[] = req.system.map((b, i) => (i === req.system.length - 1 ? { ...b, cache_control: CACHE } : b))
  const tools: Tool[] = req.tools.map((t, i) => (i === req.tools.length - 1 ? ({ ...t, cache_control: CACHE } as Tool) : t))
  let messages: MessageParam[] = [...req.messages]
  // Breakpoints (max 4): system, last tool, the last block of the previous persisted message (so history from earlier
  // turns stays warm before this turn's new input), and the final message (so later iterations of the tool loop hit).
  if (messages.length > 1) messages[messages.length - 2] = withCacheOnLastBlock(messages[messages.length - 2]!)
  if (messages.length > 0) messages[messages.length - 1] = withCacheOnLastBlock(messages[messages.length - 1]!)
  const tail = (req.tail ?? []).filter((t) => t.trim().length > 0)
  // A thinking signature is bound to the conversation prefix it was produced under, and the transient tail note sits
  // inside that prefix: it moves (and changes) on every call of the tool loop, so a replayed thinking block is
  // rejected with a 400 on the second call of a turn. Replay history without thinking blocks (Haiku 5.5 does not
  // require them back when no explicit `thinking` config is sent).
  if (tail.length > 0 && !profile.thinking) messages = messages.map(withoutThinking)
  if (tail.length > 0) {
    const text = tail.join('\n\n')
    if (profile.supportsMidConvoSystem) {
      messages = [...messages, { role: 'system', content: [{ type: 'text', text }] }]
    } else {
      // Fallback: inside the final user message, after the cache breakpoint.
      const last = messages[messages.length - 1]
      if (last && last.role === 'user') {
        const blocks = typeof last.content === 'string' ? [{ type: 'text' as const, text: last.content }] : [...last.content]
        messages[messages.length - 1] = { role: 'user', content: [...blocks, { type: 'text', text }] }
      } else {
        messages = [...messages, { role: 'user', content: [{ type: 'text', text }] }]
      }
    }
  }
  return {
    model: req.modelId,
    max_tokens: req.maxTokens,
    system,
    messages,
    ...(tools.length > 0 ? { tools } : {}),
    ...(profile.thinking ? { thinking: profile.thinking } : {}),
  }
}

/** SDK response blocks -> the persisted/replayable param shape (drops SDK-only fields such as `citations: null`). */
export function toParamBlocks(content: ContentBlock[]): ContentBlockParam[] {
  const out: ContentBlockParam[] = []
  for (const b of content) {
    if (b.type === 'text') out.push({ type: 'text', text: b.text })
    else if (b.type === 'tool_use') out.push({ type: 'tool_use', id: b.id, name: b.name, input: b.input })
    else if (b.type === 'thinking') out.push({ type: 'thinking', thinking: b.thinking, signature: b.signature })
    else if (b.type === 'redacted_thinking') out.push({ type: 'redacted_thinking', data: b.data })
  }
  return out
}

function isRetryable(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status
  if (status === 429 || status === 529 || (typeof status === 'number' && status >= 500)) return true
  const name = String((err as { name?: string; error?: { type?: string } } | null)?.error?.type ?? (err as { name?: string } | null)?.name ?? '')
  return /throttl|overloaded|ServiceUnavailable/i.test(name)
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? new Error('aborted'))
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => (clearTimeout(t), reject(signal.reason ?? new Error('aborted'))), { once: true })
  })

export function costUsd(profile: ModelProfile, u: ModelUsage): number {
  const p = profile.price
  return (u.inputTokens * p.input + u.outputTokens * p.output + u.cacheReadTokens * p.cacheRead + u.cacheWriteTokens * p.cacheWrite) / 1_000_000
}

const defaultLog = (e: CallLog) =>
  console.info(
    JSON.stringify({
      llm: e.modelId,
      ms: e.latencyMs,
      attempts: e.attempts,
      in: e.usage.inputTokens,
      out: e.usage.outputTokens,
      cacheRead: e.usage.cacheReadTokens,
      cacheWrite: e.usage.cacheWriteTokens,
      usd: Number(e.costUsd.toFixed(6)),
      stop: e.stopReason,
    }),
  )

/** A `ModelFn` that can say whether its wait queue is full (the HTTP layer answers 503 before starting a turn). */
export type QueuedModelFn = ModelFn & { queueFull: () => boolean }

export function bedrockModelFn(client: StreamingClient, opts: BedrockModelOptions = {}): QueuedModelFn {
  const profile = opts.profile ?? DEFAULT_PROFILE
  const sem = createSemaphore(opts.concurrency ?? 4, opts.maxQueue)
  const maxRetries = opts.maxRetries ?? 4
  const backoffMs = opts.backoffMs ?? 600
  const log = opts.log ?? defaultLog

  const fn: ModelFn = async (req) => {
    const params = buildParams(req, profile)
    const release = await sem.acquire(req.signal, { priority: req.priority })
    try {
      const started = Date.now()
      for (let attempt = 1; ; attempt++) {
        let streamedText = false
        try {
          const stream = client.messages.stream(params, req.signal ? { signal: req.signal } : undefined)
          stream.on('text', (delta) => {
            streamedText = true
            req.onTextDelta?.(delta)
          })
          const msg = await stream.finalMessage()
          const usage: ModelUsage = {
            inputTokens: msg.usage.input_tokens,
            outputTokens: msg.usage.output_tokens,
            cacheReadTokens: msg.usage.cache_read_input_tokens ?? 0,
            cacheWriteTokens: msg.usage.cache_creation_input_tokens ?? 0,
          }
          log({ modelId: req.modelId, latencyMs: Date.now() - started, attempts: attempt, usage, costUsd: costUsd(profile, usage), stopReason: msg.stop_reason })
          return { content: toParamBlocks(msg.content), stopReason: msg.stop_reason, usage }
        } catch (err) {
          // Never retry once text reached the learner (it would be streamed twice).
          if (streamedText || attempt > maxRetries || !isRetryable(err) || req.signal?.aborted) throw err
          await sleep(backoffMs * 2 ** (attempt - 1) * (0.5 + Math.random()), req.signal)
        }
      }
    } finally {
      release()
    }
  }
  return Object.assign(fn, { queueFull: () => sem.full })
}
