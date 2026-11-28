/**
 * The practice gate: one active problem at a time. Ported from LearnHarness `PracticeGate` / `activeProblemOf`
 * (src/agent/tools/practice.ts, src/core/native-messages.ts, AGPL-3.0). Turn-scoped: seeded ONCE per turn from the
 * stored transcript (result-aware: a call counts only through a clean result, an errored or dangling call is skipped),
 * then flipped by the tools themselves, so a conclude -> pose pair inside one turn sees its own effects.
 */
import type { TurnCtx } from '../../core/contracts'
import type { StoredMessage } from '../../../db/ports'

export interface ActiveProblem {
  examQuestionId: string
  mode: string
  nodeId?: string
  modelSolution: string
}

export interface PracticeGate {
  active: ActiveProblem | null
}

export interface PracticeHistoryItem {
  examQuestionId: string
  outcome: string
  rung: string | null
  missClass: string | null
  retest: boolean
}

const GATE_KEY = 'practice.gate'

/** Fold the stored transcript into the active problem and the concluded history. Pure. */
export function foldPractice(messages: readonly StoredMessage[]): { active: ActiveProblem | null; history: PracticeHistoryItem[] } {
  const clean = new Set<string>()
  for (const m of messages) {
    if (m.role !== 'user') continue
    for (const b of m.content) if (b.type === 'tool_result' && !b.is_error) clean.add(b.tool_use_id)
  }
  let active: ActiveProblem | null = null
  const history: PracticeHistoryItem[] = []
  for (const m of messages) {
    if (m.role !== 'assistant') continue
    for (const b of m.content) {
      if (b.type !== 'tool_use' || !clean.has(b.id)) continue
      const input = (b.input ?? {}) as Record<string, unknown>
      if (b.name === 'pose_exam_problem') {
        active = {
          examQuestionId: String(input.examQuestionId),
          mode: String(input.mode),
          ...(typeof input.nodeId === 'string' ? { nodeId: input.nodeId } : {}),
          modelSolution: String(input.modelSolution),
        }
      } else if (b.name === 'conclude_problem' && active) {
        history.push({
          examQuestionId: active.examQuestionId,
          outcome: String(input.outcome),
          rung: typeof input.rung === 'string' ? input.rung : null,
          missClass: typeof input.missClass === 'string' ? input.missClass : null,
          retest: input.retest === true,
        })
        active = null
      }
    }
  }
  return { active, history }
}

/** The turn's gate: seeded from the record on first use, then kept in `ctx.scratch`. */
export async function getGate(ctx: TurnCtx): Promise<PracticeGate> {
  const existing = ctx.scratch.get(GATE_KEY) as PracticeGate | undefined
  if (existing) return existing
  const gate: PracticeGate = { active: foldPractice(await ctx.store.listMessages(ctx.session.id)).active }
  ctx.scratch.set(GATE_KEY, gate)
  return gate
}
