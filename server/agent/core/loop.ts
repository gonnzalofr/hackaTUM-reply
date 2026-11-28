/**
 * The tool loop: our ~120-line replacement for LearnHarness's `pi-agent-core` Agent loop. Semantics kept from
 * LearnHarness `src/agent/teacher-agent.ts` `makeQuestionStopper` (a terminal question/problem tool that RESOLVED
 * stops the turn, including in a mixed batch; one that FAILED validation does not, the model retries in the same
 * turn) and `src/agent/tool-execute.ts` (`questionResult` placeholder never persisted, `problemResult` ack persisted).
 * Added: `MAX_ITERATIONS`, a `max_tokens` stop fails every tool call of that message (a truncated tool_use has partial
 * JSON), sequential execution, mode allowlist and prose guards (guards.ts).
 */
import type { ContentBlockParam, ToolResultBlockParam, ToolUseBlockParam } from '@anthropic-ai/sdk/resources/messages'
import type { MessageParam } from '@anthropic-ai/sdk/resources/messages'
import type { SSEEvent } from '../../../shared/core'
import type { ModelFn, ModelUsage, ToolDef, ToolRunResult, TurnCtx } from './contracts'
import { createProseGuard, isAllowedTool, notAllowedMessage, PROSE_BLOCK_MESSAGE, SECOND_TERMINAL_MESSAGE } from './guards'
import { executeTool, toApiTools } from './registry'

export const MAX_ITERATIONS = 6

export const TRUNCATED_TOOL_MESSAGE =
  'Your response was cut off (max_tokens) before this tool call finished, so it was not run. Retry with a shorter response.'

export type LoopStop = 'end_turn' | 'question' | 'problem' | 'max_iterations' | 'truncated'

export interface LoopParams {
  model: ModelFn
  modelId: string
  system: Parameters<ModelFn>[0]['system']
  maxTokens: number
  /** The API transcript so far (already projected); the loop appends its own assistant/result messages in memory. */
  messages: MessageParam[]
  tools: ToolDef[]
  mode: string
  /** Transient `<state_update>`/`<tutor_directive>`/context notes for every call of this turn. */
  tail: string[]
  ctx: TurnCtx
  /** Queue priority for every model call of the turn. */
  priority?: boolean
  /** The turn input type: the prose guard only applies when the learner just said or answered something. */
  proseGuard: boolean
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

export async function runLoop(p: LoopParams): Promise<LoopResult> {
  const apiTools = toApiTools(p.tools)
  const prose = createProseGuard({ enabled: p.proseGuard })
  const result: LoopResult = {
    stop: 'max_iterations',
    lastAssistantId: null,
    usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
    toolCalls: [],
    toolErrors: [],
    guardBlocks: [],
    visualIds: [],
    iterations: 0,
  }
  let textThisTurn = false

  for (let iteration = 1; iteration <= MAX_ITERATIONS; iteration++) {
    result.iterations = iteration
    if (p.ctx.signal.aborted) throw new Error('Operation aborted')
    const response = await p.model({
      modelId: p.modelId,
      system: p.system,
      messages: p.messages,
      tools: apiTools,
      maxTokens: p.maxTokens,
      tail: p.tail,
      signal: p.ctx.signal,
      ...(p.priority ? { priority: true } : {}),
      onTextDelta: (text) => p.emit({ type: 'text_delta', text }),
    })
    for (const k of ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens'] as const) result.usage[k] += response.usage[k]
    if (response.content.some((b) => b.type === 'text' && b.text.trim().length > 0)) textThisTurn = true
    p.messages.push({ role: 'assistant', content: response.content })

    const calls = response.content.filter((b): b is ToolUseBlockParam => b.type === 'tool_use')
    const truncated = response.stopReason === 'max_tokens'
    if (calls.length === 0) {
      result.lastAssistantId = await p.persistAssistant(response.content, null, truncated ? 'partial' : 'ok')
      result.stop = truncated ? 'truncated' : 'end_turn'
      return result
    }

    const results: ToolResultBlockParam[] = []
    const dangling = new Set<string>()
    const cards: Record<string, unknown> = {}
    let terminal = null as ToolDef | null
    for (const call of calls) {
      const tool = p.tools.find((t) => t.name === call.name)
      let outcome: ToolRunResult
      if (truncated) {
        outcome = { model: TRUNCATED_TOOL_MESSAGE, isError: true }
        result.guardBlocks.push({ kind: 'max_tokens', tool: call.name })
      } else if (!tool || !isAllowedTool(p.tools, call.name)) {
        outcome = { model: notAllowedMessage(call.name, p.tools, p.mode), isError: true }
        result.guardBlocks.push({ kind: 'not_allowed', tool: call.name })
      } else if (terminal) {
        // Everything after a terminal tool is refused, not only a second terminal one: a later `conclude_problem` in the
        // same batch as `pose_exam_problem` would reveal the solution before the learner saw the problem.
        outcome = { model: SECOND_TERMINAL_MESSAGE, isError: true }
        result.guardBlocks.push({ kind: 'second_terminal', tool: call.name })
      } else if (prose.shouldBlock(tool, textThisTurn)) {
        outcome = { model: PROSE_BLOCK_MESSAGE, isError: true }
        result.guardBlocks.push({ kind: 'prose_before_question', tool: call.name })
      } else {
        outcome = await executeTool(tool, call.input, p.ctx)
        if (tool.endsTurn && !outcome.isError) terminal = tool
      }
      const ok = !outcome.isError
      result.toolCalls.push({ name: call.name, id: call.id, ok })
      if (!ok) result.toolErrors.push({ name: call.name, id: call.id, error: outcome.model.slice(0, 500) })
      result.visualIds.push(...(outcome.log?.visualIds ?? []))
      if (ok && outcome.roadmapChanged) await p.reloadRoadmap()
      if (ok && outcome.ui !== undefined) {
        cards[call.id] = outcome.ui
        p.emit({ type: 'tool_card', toolUseId: call.id, name: call.name, ui: outcome.ui })
      }
      if (ok && tool && tool.endsTurn && !tool.persistResult) {
        // LearnHarness questionResult: the placeholder is never persisted; the record ends at the dangling tool_use
        // and the learner's answer becomes the real tool_result.
        dangling.add(call.id)
      } else {
        results.push({ type: 'tool_result', tool_use_id: call.id, content: outcome.model, ...(ok ? {} : { is_error: true }) })
      }
    }
    // The in-memory transcript carries every result (including the placeholder) so the batch stays valid for the API.
    const memory: ToolResultBlockParam[] = calls.map(
      (c) =>
        results.find((r) => r.tool_use_id === c.id) ?? {
          type: 'tool_result',
          tool_use_id: c.id,
          content: 'Question posed: the turn ends here; the learner\'s graded answer arrives as this call\'s result.',
        },
    )
    p.messages.push({ role: 'user', content: memory })

    const ui = Object.keys(cards).length > 0 ? cards : null
    result.lastAssistantId = await p.persistAssistant(response.content, ui, 'ok')
    if (results.length > 0) await p.persistResults(results, null)

    if (terminal) {
      result.stop = terminal.persistResult ? 'problem' : 'question'
      return result
    }
  }
  return result
}
