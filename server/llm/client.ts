/**
 * The one seam to the LLM in dev and prod: `ModelFn` over `messages.stream` of `AnthropicBedrock` (or `Anthropic`).
 * Cache breakpoints: last system block, last tool, the last two messages (so the 16K+ token prefix stays warm). The
 * transcript arrives append-only, with the turn's notes as system messages. A semaphore caps concurrent calls, 429/5xx
 * retry with jitter, and every call logs tokens, cache reads and an estimated cost.
 */
import type { ContentBlock, ContentBlockParam, MessageParam, TextBlockParam, Tool } from '@anthropic-ai/sdk/resources/messages'
import type { ApiMessage, ModelFn, ModelRequest, ModelResponse, ModelUsage } from '../agent/core/contracts'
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
  /** Use this pool instead of a private one made from `concurrency` (see `sharedSemaphore`). */
  semaphore?: Semaphore
  /** Callers allowed to wait for a free slot; beyond it a call fails with `ModelQueueFullError`. Default: unbounded. */
  maxQueue?: number
  maxRetries?: number
  /** Base backoff in ms (doubles per attempt, plus jitter). Tests set 0. */
  backoffMs?: number
  /** Per-call cost log; default prints one JSON line. */
  log?: (entry: CallLog) => void
}

// --- semaphore -------------------------------------------------------------------
export type Semaphore = ReturnType<typeof createSemaphore>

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
 * A waiter whose `signal` aborts leaves the queue at once and rejects with an `AbortError`; it never holds a slot.
 */
export function createSemaphore(max: number, maxWaiting: number = Number.POSITIVE_INFINITY) {
  let active = 0
  const waiting: Array<() => void> = []
  // A released slot is handed straight to the next waiter (active stays constant), else freed. Once only.
  const releaser = () => {
    let done = false
    return () => {
      if (done) return
      done = true
      const next = waiting.shift()
      if (next) next()
      else active--
    }
  }
  return {
    get waiting(): number {
      return waiting.length
    },
    get full(): boolean {
      return active >= max && waiting.length >= maxWaiting
    },
    /** `priority`: ignores the wait cap and is served before the waiters ahead of it (never refused with `ModelQueueFullError`). */
    async acquire(signal?: AbortSignal, opts: { priority?: boolean } = {}): Promise<() => void> {
      if (signal?.aborted) throw signal.reason ?? abortError()
      if (active < max) {
        active++
        return releaser()
      }
      if (waiting.length >= maxWaiting && !opts.priority) throw new ModelQueueFullError()
      return new Promise<() => void>((resolve, reject) => {
        const turn = () => {
          signal?.removeEventListener('abort', onAbort)
          resolve(releaser())
        }
        const onAbort = () => {
          const i = waiting.indexOf(turn)
          if (i >= 0) waiting.splice(i, 1)
          reject(signal?.reason ?? abortError())
        }
        if (opts.priority) waiting.unshift(turn)
        else waiting.push(turn)
        signal?.addEventListener('abort', onAbort, { once: true })
      })
    },
  }
}

const abortError = () => Object.assign(new Error('aborted while waiting for a model slot'), { name: 'AbortError' })

/**
 * The process-wide pool: the tutor loop and the Socratic mode's side calls (server/llm/structured.ts) draw from it, so
 * together they never exceed one cap on in-flight Bedrock calls. The first caller sets the size.
 */
let shared: Semaphore | null = null
export function sharedSemaphore(max: number, maxWaiting?: number): Semaphore {
  return (shared ??= createSemaphore(max, maxWaiting))
}

// --- request building ---------------------------------------------------------------
const CACHE = { type: 'ephemeral' } as const

function withCacheOnLastBlock(message: ApiMessage): ApiMessage {
  if (message.role === 'system') return message
  const blocks: ContentBlockParam[] =
    typeof message.content === 'string' ? [{ type: 'text', text: message.content }] : [...message.content]
  const last = blocks[blocks.length - 1]
  if (!last || (last.type === 'text' && last.text.length === 0)) return { ...message, content: blocks } as MessageParam
  if (last.type === 'thinking' || last.type === 'redacted_thinking') return { ...message, content: blocks } as MessageParam
  blocks[blocks.length - 1] = { ...last, cache_control: CACHE } as ContentBlockParam
  return { ...message, content: blocks } as MessageParam
}

/** For a model without mid-conversation system messages: each note becomes text at the end of the user message before it. */
function notesIntoUserText(messages: readonly ApiMessage[]): ApiMessage[] {
  const out: ApiMessage[] = []
  for (const m of messages) {
    const prev = out[out.length - 1]
    if (m.role !== 'system') {
      out.push(m)
      continue
    }
    const note: ContentBlockParam[] = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : [...(m.content as ContentBlockParam[])]
    if (prev && prev.role === 'user') {
      const blocks: ContentBlockParam[] = typeof prev.content === 'string' ? [{ type: 'text', text: prev.content }] : [...(prev.content as ContentBlockParam[])]
      out[out.length - 1] = { role: 'user', content: [...blocks, ...note] }
    } else out.push({ role: 'user', content: note })
  }
  return out
}

/** Exported for tests: the exact params sent for a ModelRequest. */
export function buildParams(req: ModelRequest, profile: ModelProfile): Record<string, unknown> {
  const system: TextBlockParam[] = req.system.map((b, i) => (i === req.system.length - 1 ? { ...b, cache_control: CACHE } : b))
  const tools: Tool[] = req.tools.map((t, i) => (i === req.tools.length - 1 ? ({ ...t, cache_control: CACHE } as Tool) : t))
  // The transcript is append-only (transcript.ts), so replayed thinking blocks stay valid and are sent back as stored.
  const messages: ApiMessage[] = profile.supportsMidConvoSystem ? [...req.messages] : notesIntoUserText(req.messages)
  // Breakpoints (max 4): system, last tool, and the last two messages (a system note carries none), so earlier turns
  // stay warm and later calls of the tool loop hit. Moving them between calls is not a prefix edit (live probe 20:40).
  if (messages.length > 1) messages[messages.length - 2] = withCacheOnLastBlock(messages[messages.length - 2]!)
  if (messages.length > 0) messages[messages.length - 1] = withCacheOnLastBlock(messages[messages.length - 1]!)
  return {
    model: req.modelId,
    max_tokens: req.maxTokens,
    system,
    messages,
    ...(tools.length > 0 ? { tools } : {}),
    ...(profile.thinking ? { thinking: profile.thinking } : {}),
    ...(profile.effort ? { output_config: { effort: profile.effort } } : {}),
  }
}

/** SDK response blocks -> the persisted/replayable param shape (drops SDK-only fields such as `citations: null`). */
export function toParamBlocks(content: ContentBlock[]): ContentBlockParam[] {
  const out: ContentBlockParam[] = []
  for (const b of content) {
    if (b.type === 'text') {
      // Same rule as the replay (transcript.ts isBlankText): a whitespace-only block is never kept, so in-memory = replayed.
      if (b.text.trim() !== '') out.push({ type: 'text', text: b.text })
    }
    else if (b.type === 'tool_use') out.push({ type: 'tool_use', id: b.id, name: b.name, input: b.input })
    // A thinking block without a signature (cut off by max_tokens) can never be replayed: drop it.
    else if (b.type === 'thinking') {
      if (b.signature) out.push({ type: 'thinking', thinking: b.thinking, signature: b.signature })
    }
    else if (b.type === 'redacted_thinking') out.push({ type: 'redacted_thinking', data: b.data })
  }
  return out
}

function withoutThinking(message: ApiMessage): ApiMessage {
  if (message.role !== 'assistant' || typeof message.content === 'string') return message
  return { ...message, content: message.content.filter((b) => b.type !== 'thinking' && b.type !== 'redacted_thinking') } as ApiMessage
}

function isThinkingRejection(err: unknown): boolean {
  const e = err as { status?: number; message?: string } | null
  return e?.status === 400 && /thinking|signature|cannot be modified/i.test(String(e.message ?? ''))
}

export function isRetryable(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status
  if (status === 429 || status === 529 || (typeof status === 'number' && status >= 500)) return true
  const name = String((err as { name?: string; error?: { type?: string } } | null)?.error?.type ?? (err as { name?: string } | null)?.name ?? '')
  return /throttl|overloaded|ServiceUnavailable/i.test(name)
}

export const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? new Error('aborted'))
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => (clearTimeout(t), reject(signal.reason ?? new Error('aborted'))), { once: true })
  })

export function costUsd(profile: ModelProfile, u: ModelUsage): number {
  const p = profile.price
  return (u.inputTokens * p.input + u.outputTokens * p.output + u.cacheReadTokens * p.cacheRead + u.cacheWriteTokens * p.cacheWrite) / 1_000_000
}

export const defaultLog = (e: CallLog) =>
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
  const sem = opts.semaphore ?? createSemaphore(opts.concurrency ?? 4, opts.maxQueue)
  const maxRetries = opts.maxRetries ?? 4
  const backoffMs = opts.backoffMs ?? 600
  const log = opts.log ?? defaultLog

  const fn: ModelFn = async (req) => {
    let params = buildParams(req, profile)
    let strippedThinking = false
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
          // Replayed reasoning refused (the prompt, tools or model changed since it was produced, or a block lost its
          // signature): retry once without any thinking blocks rather than leave the session unusable.
          if (!streamedText && !strippedThinking && isThinkingRejection(err)) {
            strippedThinking = true
            params = { ...params, messages: (params.messages as ApiMessage[]).map(withoutThinking) }
            console.warn(JSON.stringify({ llm: req.modelId, event: 'replayed_thinking_rejected', retry: 'without_thinking' }))
            continue
          }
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
