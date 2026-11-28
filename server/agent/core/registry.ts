import { z } from 'zod'
import type { Tool as ApiTool } from '@anthropic-ai/sdk/resources/messages'
import type { ToolDef, ToolRunResult, TurnCtx } from './contracts'
import { healEncodedArguments } from './heal'
import { repairLatexDeep } from './latex'

/** How long one tool call may run. An object so tests can shorten it. */
export const toolTimeoutMs = { current: 30_000 }

/** A tool throws this from `run` when the arguments pass the schema but are wrong for the current state. */
export class ToolInputError extends Error {
  problems: string[]
  constructor(problems: string[] | string) {
    const list = Array.isArray(problems) ? problems : [problems]
    super(list.join('; '))
    this.name = 'ToolInputError'
    this.problems = list
  }
}

/** The tool list in the shape the Messages API wants. */
export function toApiTools(tools: readonly ToolDef[]): ApiTool[] {
  return tools.map((tool) => {
    const { $schema: _dropped, ...schema } = z.toJSONSchema(tool.input, { io: 'input' }) as Record<string, unknown>
    return { name: tool.name, description: tool.description, input_schema: { ...schema, type: 'object' } as ApiTool['input_schema'] }
  })
}

/** The error the model reads when its arguments were rejected: every problem, so it can fix them in one retry. */
export function invalidInputResult(toolName: string, problems: string[]): ToolRunResult {
  const lines = problems.map((p) => `- ${p}`).join('\n')
  return { model: `Invalid tool input for tool "${toolName}":\n${lines}\nCorrect the arguments and call the tool again.`, isError: true }
}

function describeIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const where = issue.path.map(String).join('.')
    return where ? `${where}: ${issue.message}` : issue.message
  })
}

/** Run the tool, but give up on it after the timeout or when the turn is cancelled. */
function runBounded(tool: ToolDef, input: unknown, ctx: TurnCtx): Promise<ToolRunResult> {
  const own = new AbortController()
  const forward = () => own.abort()
  if (ctx.signal.aborted) own.abort()
  else ctx.signal.addEventListener('abort', forward, { once: true })

  return new Promise<ToolRunResult>((resolve, reject) => {
    const timer = setTimeout(() => {
      own.abort()
      resolve({ model: `Tool "${tool.name}" timed out after ${Math.round(toolTimeoutMs.current / 1000)} s. Continue without it or try something simpler.`, isError: true })
    }, toolTimeoutMs.current)
    const cancelled = () => {
      if (!ctx.signal.aborted) return
      clearTimeout(timer)
      resolve({ model: `Tool "${tool.name}" was cancelled.`, isError: true })
    }
    own.signal.addEventListener('abort', cancelled)
    // The turn may have been cancelled before the listener existed (own.abort() already ran above): settle now.
    if (own.signal.aborted) cancelled()
    // Keep a rejection handler attached even after timeout/cancellation has settled the outer promise.
    // Late failures from tools that ignore AbortSignal must not become unhandled rejections.
    Promise.resolve()
      .then(() => tool.run(input, { ...ctx, signal: own.signal }))
      .then(resolve, reject)
      .finally(() => clearTimeout(timer))
  }).finally(() => ctx.signal.removeEventListener('abort', forward))
}

/** Heal, validate and run one tool call. Every failure becomes an error result for the model; nothing throws. */
export async function executeTool(tool: ToolDef, rawInput: unknown, ctx: TurnCtx): Promise<ToolRunResult> {
  const parsed = tool.input.safeParse(repairLatexDeep(healEncodedArguments(rawInput, tool.input)))
  if (!parsed.success) return invalidInputResult(tool.name, describeIssues(parsed.error))
  try {
    return await runBounded(tool, parsed.data, ctx)
  } catch (error) {
    if (error instanceof ToolInputError) return invalidInputResult(tool.name, error.problems)
    return { model: `Tool "${tool.name}" failed: ${error instanceof Error ? error.message : String(error)}`, isError: true }
  }
}
