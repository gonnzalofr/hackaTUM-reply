import type { TurnCtx } from '../../core/contracts'
import type { StoredMessage } from '../../../db/ports'
import { repairLatexDeep } from '../../core/latex'
import { NEXT_PROBLEM_TEXT } from '../../core/transcript'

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

const GATE_SCRATCH_KEY = 'practice.gate'

interface Call {
  name: string
  input: Record<string, unknown>
}

/** A row that tells the replay something: a call that went through, or a switch out of the mode. */
type Event = { kind: 'call'; call: Call } | { kind: 'switch' }

const isModeSwitch = (row: StoredMessage): boolean =>
  row.role === 'marker' && row.content.some((b) => b.type === 'text' && b.text.startsWith('[MODE SWITCH'))

/** Calls whose tool_result exists and is not an error (a call the tool rejected never happened), and mode switches, in order. */
function events(messages: readonly StoredMessage[]): Event[] {
  const failed = new Set<string>()
  const answered = new Set<string>()
  for (const row of messages) {
    for (const block of row.content) {
      if (block.type !== 'tool_result') continue
      answered.add(block.tool_use_id)
      if (block.is_error) failed.add(block.tool_use_id)
    }
  }
  const out: Event[] = []
  for (const row of messages) {
    if (isModeSwitch(row)) out.push({ kind: 'switch' })
    if (row.role !== 'assistant') continue
    for (const block of row.content) {
      if (block.type === 'tool_use' && answered.has(block.id) && !failed.has(block.id)) {
        // The repaired copy: the solution revealed on conclude must render (latex.ts); the stored call stays raw.
        out.push({ kind: 'call', call: { name: block.name, input: repairLatexDeep(block.input ?? {}) as Record<string, unknown> } })
      }
    }
  }
  return out
}

const textOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null)

/**
 * Replay the practice calls in the transcript: which problem is open now, and how each finished one went. Pure.
 * Leaving the mode closes an open problem as `dismissed`: the problem's result was stored when it was posed, so no
 * later answer can close it, and the student must find practice free when they come back.
 */
export function foldPractice(messages: readonly StoredMessage[]): { active: ActiveProblem | null; history: PracticeHistoryItem[] } {
  let active: ActiveProblem | null = null
  const history: PracticeHistoryItem[] = []
  for (const event of events(messages)) {
    if (event.kind === 'switch') {
      if (active) history.push({ examQuestionId: active.examQuestionId, outcome: 'dismissed', rung: null, missClass: null, retest: false })
      active = null
      continue
    }
    const { call } = event
    if (call.name === 'pose_exam_problem') {
      active = {
        examQuestionId: String(call.input.examQuestionId),
        mode: String(call.input.mode),
        ...(typeof call.input.nodeId === 'string' ? { nodeId: call.input.nodeId } : {}),
        modelSolution: String(call.input.modelSolution),
      }
    } else if (call.name === 'conclude_problem' && active) {
      history.push({
        examQuestionId: active.examQuestionId,
        outcome: String(call.input.outcome),
        rung: textOrNull(call.input.rung),
        missClass: textOrNull(call.input.missClass),
        retest: call.input.retest === true,
      })
      active = null
    }
  }
  return { active, history }
}

/** The gate for this turn: loaded from the transcript on first use, then shared by every practice tool call. */
export async function getGate(ctx: TurnCtx): Promise<PracticeGate> {
  const existing = ctx.scratch.get(GATE_SCRATCH_KEY) as PracticeGate | undefined
  if (existing) return existing
  const gate: PracticeGate = { active: foldPractice(await ctx.store.listMessages(ctx.session.id)).active }
  ctx.scratch.set(GATE_SCRATCH_KEY, gate)
  return gate
}

/** Has the student written anything (other than the automatic go-ahead) since the latest problem was posed? */
export function learnerRepliedSincePose(messages: readonly StoredMessage[]): boolean {
  // A pose the tool rejected never opened a problem, so it is not "the latest pose".
  const rejected = new Set(messages.flatMap((row) => row.content.flatMap((b) => (b.type === 'tool_result' && b.is_error ? [b.tool_use_id] : []))))
  const lastPose = messages.findLastIndex((row) => row.role === 'assistant' && row.content.some((b) => b.type === 'tool_use' && b.name === 'pose_exam_problem' && !rejected.has(b.id)))
  if (lastPose === -1) return false
  return messages.slice(lastPose + 1).some(
    (row) => row.role === 'user' && row.content.some((b) => b.type === 'text' && b.text.trim() !== '' && b.text !== NEXT_PROBLEM_TEXT),
  )
}
