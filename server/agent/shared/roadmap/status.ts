/**
 * Default `ModeModule.derive`: `{ currentNodeId, nodeStates }` as a pure function of the transcript and the answers.
 * Never set by the model. `currentNodeId` is the latest `nodeId` tag on a tool call; the four states come from the
 * tagged calls and from how the student's answers turned out.
 *
 *   upcoming      no tagged call and no answer on the node
 *   introduced    a scene, question or problem was tagged on it, and the evidence is not yet decisive
 *   struggling    the latest outcome on it is wrong, "I don't know", a surrender, or a problem that needed R3+ hints
 *   consolidated  the last CONSOLIDATION_WINDOW outcomes all held up (none wrong, none "I don't know"), at least one
 *                 was machine-graded or a clean practice solve, and the latest carried confidence >= CONSOLIDATION_MIN_CONFIDENCE.
 *                 Early close (the Socratic prompt's "answers a first question correctly with confidence 70 or more"): a first
 *                 outcome that is a machine-graded right answer at that confidence consolidates at once, and keeps the state
 *                 until the student misses; after a miss the window rule applies again. The check-in round's own answers
 *                 do not count at all: the check-in only routes, and its verdicts seed at most `introduced` (holds, shaky) or
 *                 `upcoming` (unseen), never `consolidated`. A node with the professor's foundational questions is
 *                 consolidated only by answering all of them right (`foundationalStateOf`), never by these rules.
 */
import type { NodeId, NodeState } from '../../../../shared/core'
import type { DeriveInput, DerivedState } from '../../core/contracts'
import type { AnswerRow, StoredMessage } from '../../../db/ports'
import { routeFromCheckIn } from '../../modes/diagnose/routing'
import { foundationalFor } from '../../../socratic/foundational'
import type { PrerequisiteLesson } from '../../../socratic/lesson'
import { socraticMeta } from '../../modes/socratic/state'

export const CONSOLIDATION_WINDOW = 2
export const CONSOLIDATION_MIN_CONFIDENCE = 70
/** Hint rungs from this one up mean the problem was over the edge. */
const HEAVY_HINT_RUNGS = new Set(['R3', 'R4', 'R5'])

interface Outcome {
  at: string
  ok: boolean
  graded: boolean
  confidence: number | null
  /** A right, machine-graded answer at confidence >= CONSOLIDATION_MIN_CONFIDENCE outside the check-in round. */
  early?: boolean
}

/** Tool calls whose `nodeId` is a position tag. */
const TAGGING_TOOLS = new Set(['show_visual', 'ask_check', 'ask_socratic', 'pose_exam_problem'])

function toolUses(m: StoredMessage): Array<{ id: string; name: string; input: Record<string, unknown> }> {
  if (m.role !== 'assistant') return []
  const out: Array<{ id: string; name: string; input: Record<string, unknown> }> = []
  for (const b of m.content) {
    if (b.type === 'tool_use') out.push({ id: b.id, name: b.name, input: (b.input ?? {}) as Record<string, unknown> })
  }
  return out
}

function answerOutcome(a: AnswerRow): Outcome {
  const ok = !a.dontKnow && a.correct !== false
  const confidence = a.dontKnow ? null : a.confidence
  return { at: a.createdAt, ok, graded: a.correct === true, confidence, early: a.mode !== 'diagnose' && a.correct === true && (confidence ?? 0) >= CONSOLIDATION_MIN_CONFIDENCE }
}

/** The latest `finish_diagnosis` that went through (its stored result exists and is not an error), with its row index. */
function cleanDiagnosis(messages: readonly StoredMessage[]): { index: number; at: string; verdicts: Map<NodeId, string>; input: Parameters<typeof routeFromCheckIn>[1] } | null {
  const failed = new Set<string>()
  const answered = new Set<string>()
  for (const m of messages) {
    for (const b of m.content) {
      if (b.type !== 'tool_result') continue
      answered.add(b.tool_use_id)
      if (b.is_error) failed.add(b.tool_use_id)
    }
  }
  for (let i = messages.length - 1; i >= 0; i--) {
    for (const u of toolUses(messages[i]!)) {
      if (u.name !== 'finish_diagnosis' || !answered.has(u.id) || failed.has(u.id)) continue
      const verdicts = new Map<NodeId, string>()
      for (const v of (u.input.verdicts as Array<{ nodeId?: unknown; verdict?: unknown; inferred?: unknown }> | undefined) ?? []) {
        if (typeof v.nodeId === 'string' && typeof v.verdict === 'string') verdicts.set(v.nodeId, v.inferred === true ? `${v.verdict}:inferred` : v.verdict)
      }
      return { index: i, at: messages[i]!.createdAt, verdicts, input: u.input as Parameters<typeof routeFromCheckIn>[1] }
    }
  }
  return null
}

export function deriveNodeStates(input: DeriveInput): DerivedState {
  const tagged = new Set<NodeId>()
  const outcomes = new Map<NodeId, Outcome[]>()
  const push = (node: NodeId, o: Outcome) => outcomes.set(node, [...(outcomes.get(node) ?? []), o])
  let currentNodeId: NodeId | null = null
  let activePoseNode: NodeId | null = null

  // The check-in round (decision F1) only routes: once a verdict is recorded, the round's own questions and answers no
  // longer count, and no verdict seeds a state above `introduced` (holds and shaky -> introduced, unseen -> upcoming).
  // Mastery comes from the usual rules: the professor's foundational questions, or checks in Visual.
  const diagnosis = cleanDiagnosis(input.messages)
  if (diagnosis) {
    for (const [nodeId, verdict] of diagnosis.verdicts) {
      if (verdict.startsWith('holds') || verdict.startsWith('shaky')) tagged.add(nodeId)
    }
  }
  const counts = (mode: string) => !diagnosis || mode !== 'diagnose'
  // A call the tool rejected never happened: it neither tags a concept nor moves the position.
  const rejected = new Set(input.messages.flatMap((m) => m.content.flatMap((b) => (b.type === 'tool_result' && b.is_error ? [b.tool_use_id] : []))))

  input.messages.forEach((m) => {
    if (!counts(m.mode)) return
    // A mode switch onto a chosen concept moves the position there.
    const switchedTo = m.role === 'marker' ? m.content.flatMap((b) => (b.type === 'text' ? [/^\[MODE SWITCH:[^\]]*\| node: ([^\]\s]+)\]/.exec(b.text)?.[1]] : [])).find(Boolean) : undefined
    if (switchedTo) currentNodeId = switchedTo
    for (const u of toolUses(m)) {
      if (rejected.has(u.id)) continue
      const nodeId = typeof u.input.nodeId === 'string' ? u.input.nodeId : null
      if (TAGGING_TOOLS.has(u.name) && nodeId) {
        tagged.add(nodeId)
        currentNodeId = nodeId
      }
      if (u.name === 'pose_exam_problem') activePoseNode = nodeId
      if (u.name === 'conclude_problem' && activePoseNode) {
        const solved = u.input.outcome === 'solved' || (u.input.outcome === 'solvedWithHints' && !HEAVY_HINT_RUNGS.has(String(u.input.rung)))
        push(activePoseNode, { at: m.createdAt, ok: solved, graded: u.input.outcome === 'solved', confidence: solved ? 100 : null })
        activePoseNode = null
      }
    }
  })
  for (const a of input.answers) {
    if (a.nodeId && counts(a.mode)) {
      tagged.add(a.nodeId)
      // A free-text answer has no machine verdict (correct === null): it moves the position, never the state (C12).
      // "I don't know" still counts: it is an honest gap.
      if (a.correct !== null || a.dontKnow) push(a.nodeId, answerOutcome(a))
    }
  }
  const ids = input.roadmap?.nodes.map((n) => n.id) ?? [...tagged]
  const nodeStates: Record<NodeId, NodeState> = {}
  for (const id of ids) {
    const list = [...(outcomes.get(id) ?? [])].sort((a, b) => a.at.localeCompare(b.at))
    const lesson = foundationalFor(input.session.lectureId, id)
    nodeStates[id] = lesson ? foundationalStateOf(lesson, tagged.has(id), list, input.answers.filter((a) => a.nodeId === id)) : stateOf(tagged.has(id), list)
  }
  return { currentNodeId: currentNodeId ?? (diagnosis ? routeFromCheckIn(input.roadmap?.nodes ?? [], diagnosis.input)?.nodeId : null) ?? input.session.currentNodeId, nodeStates }
}

/**
 * A node with the professor's foundational questions is consolidated only through the Socratic flow: every
 * foundational question was answered right, directly or by a right follow-up before the next question (a question
 * revealed after missed follow-ups does not count). The early and window rules do not apply: one confident answer
 * must not close a node whose other questions the student has not seen.
 */
function foundationalStateOf(lesson: PrerequisiteLesson, isTagged: boolean, list: Outcome[], answers: readonly AnswerRow[]): NodeState {
  if (list.length === 0) return isTagged ? 'introduced' : 'upcoming'
  if (!list[list.length - 1]!.ok) return 'struggling'
  const right = new Set<string>()
  let current: string | null = null
  for (const a of [...answers].sort((x, y) => x.createdAt.localeCompare(y.createdAt))) {
    const meta = socraticMeta(a)
    if (!meta) continue
    if (meta.source === 'foundational') current = meta.questionId
    if (current && a.correct === true) right.add(current)
  }
  return lesson.pool.every((q) => right.has(q.id)) ? 'consolidated' : 'introduced'
}

function stateOf(isTagged: boolean, list: Outcome[]): NodeState {
  if (list.length === 0) return isTagged ? 'introduced' : 'upcoming'
  const last = list[list.length - 1]!
  if (!last.ok) return 'struggling'
  if (list[0]!.early && list.every((o) => o.ok)) return 'consolidated'
  const window = list.slice(-CONSOLIDATION_WINDOW)
  if (
    window.length === CONSOLIDATION_WINDOW &&
    window.every((o) => o.ok) &&
    window.some((o) => o.graded) &&
    (last.confidence ?? 0) >= CONSOLIDATION_MIN_CONFIDENCE
  ) {
    return 'consolidated'
  }
  return 'introduced'
}

/** The struggle signal per node (roadmap doc): wrong count, wrong at confidence >= 70, "don't know". Context only. */
export function struggleSignal(answers: readonly AnswerRow[], nodeId: NodeId) {
  const mine = answers.filter((a) => a.nodeId === nodeId)
  return {
    answered: mine.length,
    wrong: mine.filter((a) => a.correct === false).length,
    wrongConfident: mine.filter((a) => a.correct === false && (a.confidence ?? 0) >= 70).length,
    dontKnow: mine.filter((a) => a.dontKnow).length,
  }
}
