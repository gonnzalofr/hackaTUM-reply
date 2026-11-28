/**
 * Scripted fake model: UNIT TESTS ONLY (never dev or prod: the new app always calls live Bedrock).
 * Each call consumes the next scripted turn; an `Error` turn is thrown. Every request is recorded (deep-cloned)
 * so tests can assert what the loop sent.
 */
import type { ContentBlockParam } from '@anthropic-ai/sdk/resources/messages'
import type { ModelFn, ModelRequest, ModelResponse, ModelUsage } from '../agent/core/contracts'

export type ScriptedTurn = ModelResponse | Error

export interface ScriptedModel extends ModelFn {
  /** Requests received so far, oldest first. */
  requests: ModelRequest[]
  /** Scripted turns not consumed yet. */
  remaining(): number
}

export const ZERO_USAGE: ModelUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }

export function createScriptedModelFn(turns: ScriptedTurn[]): ScriptedModel {
  const queue = [...turns]
  const requests: ModelRequest[] = []
  const fn = (async (req: ModelRequest) => {
    const { onTextDelta, signal, ...rest } = req
    requests.push(structuredClone(rest) as ModelRequest)
    if (signal?.aborted) throw new Error('aborted')
    const next = queue.shift()
    if (next === undefined) throw new Error('scripted model: no turns left')
    if (next instanceof Error) throw next
    for (const b of next.content) if (b.type === 'text') onTextDelta?.(b.text)
    return next
  }) as ScriptedModel
  fn.requests = requests
  fn.remaining = () => queue.length
  return fn
}

// --- turn builders ---------------------------------------------------------------------
export function reply(
  content: ContentBlockParam[],
  stopReason: ModelResponse['stopReason'] = content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn',
  usage: Partial<ModelUsage> = {},
): ModelResponse {
  return { content, stopReason, usage: { ...ZERO_USAGE, ...usage } }
}
export const textBlock = (text: string): ContentBlockParam => ({ type: 'text', text })
export const thinkingBlock = (thinking: string, signature = 'sig-test'): ContentBlockParam => ({ type: 'thinking', thinking, signature })
export const toolUseBlock = (name: string, input: unknown, id = `toolu_${name}_${Math.random().toString(36).slice(2, 8)}`): ContentBlockParam => ({
  type: 'tool_use',
  id,
  name,
  input,
})
