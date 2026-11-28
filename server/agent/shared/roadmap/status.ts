/**
 * Default `ModeModule.derive`: `{ currentNodeId, nodeStates }` as a pure function of the transcript and the answers.
 * Never set by the model. `currentNodeId` is the latest `nodeId` tag on a tool call (as in LearnHarness, where the
 * position derives from tagged calls); the 4 states are Vitruvian's own (LearnHarness ignores answer outcomes).
 *
 *   upcoming      no tagged call and no answer on the node
 *   introduced    a scene, question or problem was tagged on it, and the evidence is not yet decisive
 *   struggling    the latest outcome on it is wrong, "I don't know", a surrender, or a problem that needed R3+ hints
 *   consolidated  the last CONSOLIDATION_WINDOW outcomes all held up (none wrong, none "I don't know"), at least one
 *                 was machine-graded or a clean practice solve, and the latest carried confidence >= CONSOLIDATION_MIN_CONFIDENCE
 */
import type { NodeId, NodeState } from '../../../../shared/core'
import type { DeriveInput, DerivedState } from '../../core/contracts'
import type { AnswerRow, StoredMessage } from '../../../db/ports'

export const CONSOLIDATION_WINDOW = 2
export const CONSOLIDATION_MIN_CONFIDENCE = 70
/** Hint rungs from this one up mean the problem was over the edge. */
const HEAVY_HINT_RUNGS = new Set(['R3', 'R4', 'R5'])

interface Outcome {
  at: string
  ok: boolean
  graded: boolean
  confidence: number | null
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
  return { at: a.createdAt, ok, graded: a.correct === true, confidence: a.dontKnow ? null : a.confidence }
}

export function deriveNodeStates(input: DeriveInput): DerivedState {
  const tagged = new Set<NodeId>()
  const outcomes = new Map<NodeId, Outcome[]>()
  const push = (node: NodeId, o: Outcome) => outcomes.set(node, [...(outcomes.get(node) ?? []), o])
  let currentNodeId: NodeId | null = null
  let activePoseNode: NodeId | null = null
  for (const m of input.messages) {
    for (const u of toolUses(m)) {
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
  }
  for (const a of input.answers) {
    if (a.nodeId) {
      tagged.add(a.nodeId)
      push(a.nodeId, answerOutcome(a))
    }
  }
  const ids = input.roadmap?.nodes.map((n) => n.id) ?? [...tagged]
  const nodeStates: Record<NodeId, NodeState> = {}
  for (const id of ids) {
    const list = [...(outcomes.get(id) ?? [])].sort((a, b) => a.at.localeCompare(b.at))
    nodeStates[id] = stateOf(tagged.has(id), list)
  }
  return { currentNodeId: currentNodeId ?? input.session.currentNodeId, nodeStates }
}

function stateOf(isTagged: boolean, list: Outcome[]): NodeState {
  if (list.length === 0) return isTagged ? 'introduced' : 'upcoming'
  const last = list[list.length - 1]!
  if (!last.ok) return 'struggling'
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
