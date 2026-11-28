import type { ContentBlockParam, ToolResultBlockParam, ToolUseBlockParam } from '@anthropic-ai/sdk/resources/messages'
import type { SSEEvent } from '../../../shared/core'
import type { ApiMessage, ModelFn, ModelUsage, ToolDef, ToolRunResult, TurnCtx } from './contracts'
import { isAllowedTool, notAllowedMessage, SECOND_TERMINAL_MESSAGE } from './guards'
import { executeTool, toApiTools } from './registry'

/**
 * One turn of the tutor: call the model, run the tools it asks for, feed the results back, repeat until it
 * answers in plain text, poses a question or problem (which ends the turn), is cut off, or hits the call cap.
 */

export const MAX_ITERATIONS = 6

export const TRUNCATED_TOOL_MESSAGE =
  'Your reply hit the output limit before this tool call was complete, so the call was not run. Repeat it with a shorter reply.'

export type LoopStop = 'end_turn' | 'question' | 'problem' | 'max_iterations' | 'truncated'

export interface LoopParams {
  /** Queue priority for every model call of the turn. */
  priority?: boolean
  model: ModelFn
  modelId: string
  system: Parameters<ModelFn>[0]['system']
  maxTokens: number
  /** The API transcript so far (already projected); the loop appends its own assistant/result messages in memory. */
  messages: ApiMessage[]
  tools: ToolDef[]
  mode: string
  ctx: TurnCtx
  emit: (event: SSEEvent) => void
  /** Persist one iteration: the assistant message (with card payloads), then the tool_result row when non-empty. */
  persistAssistant(content: ContentBlockParam[], uiPayload: Record<string, unknown> | null, status: 'ok' | 'partial'): Promise<string>
  /** A tool reported `roadmapChanged`: reload `ctx.roadmap` from the store and emit `roadmap_updated`. */
  reloadRoadmap(): Promise<void>
  persistResults(content: ToolResultBlockParam[], uiPayload: Record<string, unknown> | null): Promise<void>
}

export interface LoopResult {
  stop: LoopStop
  /** Id of the last persisted assistant message. */
  lastAssistantId: string | null
  usage: ModelUsage
  toolCalls: Array<{ name: string; id: string; ok: boolean }>
  toolErrors: Array<{ name: string; id: string; error: string }>
  guardBlocks: Array<{ kind: string; tool: string }>
  visualIds: string[]
  iterations: number
}

/** Anything that went wrong inside the loop, with what had been recorded up to that point. */
export class LoopError extends Error {
  readonly partial: LoopResult
  /** True when the model call itself failed (as opposed to a store or hook failure). */
  readonly fromModel: boolean
  constructor(cause: unknown, partial: LoopResult, fromModel: boolean) {
    super(cause instanceof Error ? cause.message : String(cause), { cause })
    this.name = 'LoopError'
    this.partial = partial
    this.fromModel = fromModel
  }
}

const resultBlock = (call: ToolUseBlockParam, outcome: ToolRunResult): ToolResultBlockParam => ({
  type: 'tool_result',
  tool_use_id: call.id,
  content: outcome.model,
  ...(outcome.isError ? { is_error: true as const } : {}),
})

export async function runLoop(p: LoopParams): Promise<LoopResult> {
  const result: LoopResult = {
    stop: 'end_turn',
    lastAssistantId: null,
    usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
    toolCalls: [],
    toolErrors: [],
    guardBlocks: [],
    visualIds: [],
    iterations: 0,
  }
  const history = [...p.messages]
  const apiTools = toApiTools(p.tools)
  let modelCall = false

  try {
    while (result.iterations < MAX_ITERATIONS) {
      result.iterations += 1
      modelCall = true
      const response = await p.model({
        modelId: p.modelId,
        system: p.system,
        messages: history,
        tools: apiTools,
        maxTokens: p.maxTokens,
        signal: p.ctx.signal,
        ...(p.priority ? { priority: true } : {}),
        onTextDelta: (text) => p.emit({ type: 'text_delta', text }),
      })
      modelCall = false
      for (const key of Object.keys(result.usage) as Array<keyof ModelUsage>) result.usage[key] += response.usage[key]

      const cutOff = response.stopReason === 'max_tokens'
      const calls = response.content.filter((b): b is ToolUseBlockParam => b.type === 'tool_use')
      const results: ToolResultBlockParam[] = []
      const cards: Record<string, unknown> = {}
      let ender: { tool: ToolDef; callId: string } | null = null

      for (const call of calls) {
        const tool = p.tools.find((t) => t.name === call.name)
        let outcome: ToolRunResult
        const block = (kind: string, message: string) => {
          result.guardBlocks.push({ kind, tool: call.name })
          return { model: message, isError: true } satisfies ToolRunResult
        }
        if (ender) outcome = block('second_terminal', SECOND_TERMINAL_MESSAGE)
        else if (cutOff) outcome = block('max_tokens', TRUNCATED_TOOL_MESSAGE)
        else if (!tool || !isAllowedTool(p.tools, call.name)) outcome = block('not_allowed', notAllowedMessage(call.name, p.tools, p.mode))
        else {
          outcome = await executeTool(tool, call.input, p.ctx)
          if (!outcome.isError && tool.endsTurn) ender = { tool, callId: call.id }
          if (outcome.ui !== undefined && !outcome.isError) {
            cards[call.id] = outcome.ui
            p.emit({ type: 'tool_card', toolUseId: call.id, name: call.name, ui: outcome.ui })
          }
          result.visualIds.push(...(outcome.log?.visualIds ?? []))
          if (outcome.roadmapChanged) await p.reloadRoadmap()
        }
        result.toolCalls.push({ name: call.name, id: call.id, ok: !outcome.isError })
        if (outcome.isError) result.toolErrors.push({ name: call.name, id: call.id, error: outcome.model })
        results.push(resultBlock(call, outcome))
      }

      if (response.content.length > 0) {
        result.lastAssistantId = await p.persistAssistant(response.content, Object.keys(cards).length > 0 ? cards : null, cutOff ? 'partial' : 'ok')
      }
      // A question the student has yet to answer keeps no result row: their answer becomes it.
      const toStore = ender && !ender.tool.persistResult ? results.filter((r) => r.tool_use_id !== ender!.callId) : results
      if (toStore.length > 0) await p.persistResults(toStore, null)

      if (ender) {
        result.stop = ender.tool.persistResult ? 'problem' : 'question'
        return result
      }
      if (calls.length === 0) {
        result.stop = cutOff ? 'truncated' : 'end_turn'
        return result
      }
      history.push({ role: 'assistant', content: response.content }, { role: 'user', content: results })
    }
    result.stop = 'max_iterations'
    return result
  } catch (error) {
    throw new LoopError(error, result, modelCall)
  }
}
