/**
 * Tool registry: Zod -> `input_schema`, heal, `safeParse`, abort-guarded execution, error-back.
 * Derived from LearnHarness `src/agent/tool-execute.ts`: `runWithAbortGuard` (30 s timeout + 250 ms grace, abort
 * cascade from the turn's signal), `invalidInputResult` (a validation failure is RETURNED as an error result the
 * model can read and self-repair on, never thrown), and `ToolInputError` for refinements no schema can carry
 * (LearnHarness `quizInputProblems`, the live-roadmap nodeId check).
 */
import { z } from 'zod'
import type { Tool as ApiTool } from '@anthropic-ai/sdk/resources/messages'
import type { ToolDef, ToolRunResult, TurnCtx } from './contracts'
import { healEncodedArguments } from './heal'

/** Test seam (LearnHarness `toolTimeoutMs`). */
export const toolTimeoutMs = { current: 30_000 }
/** How long an aborted/timed-out call may take to settle on its own before the hard reject. */
const TOOL_ABORT_GRACE_MS = 250

/** A tool throws this for a refinement the Zod schema cannot carry; the model gets the problems back and retries. */
export class ToolInputError extends Error {
  problems: string[]
  constructor(problems: string[] | string) {
    const list = typeof problems === 'string' ? [problems] : problems
    super(list.join('; '))
    this.name = 'ToolInputError'
    this.problems = list
  }
}

const apiToolCache = new WeakMap<ToolDef, ApiTool>()

export function toApiTools(tools: readonly ToolDef[]): ApiTool[] {
  return tools.map((tool) => {
    const cached = apiToolCache.get(tool)
    if (cached) return cached
    const { $schema: _schema, ...schema } = z.toJSONSchema(tool.input, { io: 'input' }) as Record<string, unknown>
    const api = { name: tool.name, description: tool.description, input_schema: { type: 'object', ...schema } } as ApiTool
    apiToolCache.set(tool, api)
    return api
  })
}

/** LearnHarness `invalidInputResult`: the model sees the retryable problem list. */
export function invalidInputResult(toolName: string, problems: string[]): ToolRunResult {
  return {
    model: `Invalid tool input for tool "${toolName}":\n${problems.map((p) => `- ${p}`).join('\n')}`,
    isError: true,
  }
}

function zodProblems(error: z.ZodError): string[] {
  return error.issues.map((i) => (i.path.length > 0 ? `${i.path.join('.')}: ${i.message}` : i.message))
}

/** LearnHarness `runWithAbortGuard`: race the run against the turn's signal and a timeout. */
function runWithAbortGuard<T>(toolName: string, run: (signal: AbortSignal) => Promise<T>, parent: AbortSignal | undefined): Promise<T> {
  const controller = new AbortController()
  const forwardAbort = () => controller.abort()
  if (parent) {
    if (parent.aborted) controller.abort()
    else parent.addEventListener('abort', forwardAbort, { once: true })
  }
  const timeoutMs = toolTimeoutMs.current
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const human = timeoutMs >= 1000 ? `${Math.round(timeoutMs / 1000)}s` : `${timeoutMs}ms`
  let graceTimer: ReturnType<typeof setTimeout> | undefined
  return new Promise<T>((resolve, reject) => {
    const settle = (fn: () => void) => {
      if (graceTimer) clearTimeout(graceTimer)
      fn()
    }
    const onAbort = () => {
      graceTimer = setTimeout(
        () => reject(new Error(parent?.aborted ? 'Operation aborted' : `Tool "${toolName}" timed out after ${human}: the result was discarded`)),
        TOOL_ABORT_GRACE_MS,
      )
    }
    controller.signal.addEventListener('abort', onAbort, { once: true })
    if (controller.signal.aborted) onAbort()
    Promise.resolve()
      .then(() => run(controller.signal))
      .then(
        (v) => settle(() => resolve(v)),
        (e) => settle(() => reject(e)),
      )
  }).finally(() => {
    clearTimeout(timer)
    if (graceTimer) clearTimeout(graceTimer)
    parent?.removeEventListener('abort', forwardAbort)
  })
}

/**
 * Heal, validate, run. Never throws: every failure is an `isError` result the model can read
 * (validation problems, a tool's own ToolInputError, a thrown error, a timeout).
 */
export async function executeTool(tool: ToolDef, rawInput: unknown, ctx: TurnCtx): Promise<ToolRunResult> {
  const healed = healEncodedArguments(rawInput, tool.input)
  const parsed = tool.input.safeParse(healed)
  if (!parsed.success) return invalidInputResult(tool.name, zodProblems(parsed.error))
  try {
    return await runWithAbortGuard(tool.name, (signal) => tool.run(parsed.data, { ...ctx, signal }), ctx.signal)
  } catch (err) {
    if (err instanceof ToolInputError) return invalidInputResult(tool.name, err.problems)
    return { model: `Tool "${tool.name}" failed: ${err instanceof Error ? err.message : String(err)}`, isError: true }
  }
}
