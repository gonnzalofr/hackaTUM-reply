/**
 * Loop guards, all enforced in code (we never rely on forced `tool_choice`).
 * - mode tool allowlist (a tool outside the mode's list is refused with a message that names the allowed ones)
 * - nothing after a terminal tool in a batch (a second question, or any later call, in the same message is refused)
 * - prose-before-question: derived from LearnHarness `src/agent/narration-guard.ts` (`makeNarrationGuard`,
 *   `NARRATION_GUARD_MAX_BLOCKS = 2`), simplified: LearnHarness keyed on a "narration" thinking-block signature and
 *   `send_to_user`; here a question tool that arrives with no assistant text in the turn is blocked and the model is
 *   told to write the explanation first. `send_to_user` is deliberately not ported (see the plan, section 2).
 */
import type { ToolDef } from './contracts'

export const PROSE_GUARD_MAX_BLOCKS = 2

export function isAllowedTool(allowed: readonly ToolDef[], name: string): boolean {
  return allowed.some((t) => t.name === name)
}

export function notAllowedMessage(name: string, allowed: readonly ToolDef[], mode: string): string {
  return `Tool "${name}" is not available in ${mode} mode. Available tools: ${allowed.map((t) => t.name).join(', ') || '(none)'}. Continue without it.`
}

export const SECOND_TERMINAL_MESSAGE =
  'Only one question or problem per turn: a question tool was already posed in this message and ends the turn. Do not call any other tool after it; end your turn.'

export const PROSE_BLOCK_MESSAGE =
  'This response calls a question tool but contains no learner-facing text. Write the explanation or commentary the learner needs as plain text, then call the question tool again.'

/** Turn-scoped state: how many times the prose guard has already blocked. */
export function createProseGuard(opts: { enabled: boolean }) {
  let blocked = 0
  return {
    /** true = block this question call. `textThisTurn`: the assistant has written any text so far in this turn. */
    shouldBlock(tool: ToolDef, textThisTurn: boolean): boolean {
      if (!opts.enabled || blocked >= PROSE_GUARD_MAX_BLOCKS) return false
      if (!tool.endsTurn || tool.persistResult || textThisTurn) return false
      blocked++
      return true
    },
  }
}
