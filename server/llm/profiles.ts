/**
 * Model profiles: per-model facts live here (output cap, whether a mid-conversation `role: "system"` message is
 * accepted, thinking config, price for the cost log), so swapping the model is a config change, not a code change.
 */
import Anthropic from '@anthropic-ai/sdk'
import { AnthropicBedrock } from '@anthropic-ai/bedrock-sdk'
import { bedrockModelFn, sharedSemaphore, type QueuedModelFn } from './client'

/** USD per million tokens, for the per-call cost log only (an estimate, never billing). */
export interface ModelPrice {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

export interface ModelProfile {
  id: string
  maxTokens: number
  /** true: `ModelRequest.tail` goes out as a mid-conversation `role: "system"` message; false: inside the last user message. */
  supportsMidConvoSystem: boolean
  /** Thinking request config (Haiku 5.5 rejects `type: "enabled"`: only adaptive); `null` = do not request thinking. */
  thinking: { type: 'adaptive' } | null
  /** `output_config.effort` on every call; `null` = the model's default. High everywhere (decision A4, 2026-11-28). */
  effort: 'low' | 'medium' | 'high' | 'xhigh' | 'max' | null
  price: ModelPrice
}

export const DEFAULT_PROFILE: ModelProfile = {
  id: 'eu.anthropic.claude-haiku-5-5',
  maxTokens: 16000,
  supportsMidConvoSystem: true,
  thinking: { type: 'adaptive' },
  effort: 'high',
  // USD per million tokens: Anthropic's first-party list price for Haiku 5.5 (prompts up to 100K); cache read/write
  // estimated at 0.1x / 1.25x input. Bedrock billing may differ. Only used to print a cost per call.
  price: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
}

/** A Sonnet entry for later (the event's account denies it today; see docs/decisions.md). */
const SONNET_PROFILE: ModelProfile = {
  id: 'eu.anthropic.claude-sonnet-5-5',
  maxTokens: 16000,
  supportsMidConvoSystem: true,
  thinking: { type: 'adaptive' },
  effort: 'high',
  // Sonnet 5.5 first-party list price (cache read 0.10; write estimated at 1.25x input).
  price: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
}

export const PROFILES: Record<string, ModelProfile> = {
  [DEFAULT_PROFILE.id]: DEFAULT_PROFILE,
  [SONNET_PROFILE.id]: SONNET_PROFILE,
}

/** Unknown model ids (a new Bedrock profile in `LLM_MODEL`) run with the default profile's capabilities. */
export function profileFor(modelId: string): ModelProfile {
  return PROFILES[modelId] ?? { ...DEFAULT_PROFILE, id: modelId }
}

export interface ModelClientEnv {
  provider: string
  model: string
  region: string
  /** Max concurrent calls per process (env BEDROCK_CONCURRENCY). */
  concurrency?: number
  /** `"shared"` (default): the process-wide pool, also used by the Socratic side calls. `"own"`: a private pool of `concurrency`. */
  pool?: 'shared' | 'own'
  /** Callers allowed to wait for a free slot (env MODEL_QUEUE_MAX). */
  maxQueue?: number
}

/** Credentials come from the AWS default chain (env vars, profile, instance role); region must be eu-west-1. */
export function createModelClient(env: ModelClientEnv): QueuedModelFn {
  const profile = profileFor(env.model)
  const concurrency = env.concurrency ?? 4
  const pool = env.pool === 'own' ? { concurrency, maxQueue: env.maxQueue } : { semaphore: sharedSemaphore(concurrency, env.maxQueue) }
  if (env.provider === 'bedrock') {
    return bedrockModelFn(new AnthropicBedrock({ awsRegion: env.region }), { profile, ...pool })
  }
  if (env.provider === 'anthropic') {
    // Reads ANTHROPIC_API_KEY. Same wire shape as Bedrock, so the same ModelFn wraps it.
    return bedrockModelFn(new Anthropic(), { profile, ...pool })
  }
  throw new Error(`unknown LLM_PROVIDER "${env.provider}" (expected "bedrock" or "anthropic")`)
}
