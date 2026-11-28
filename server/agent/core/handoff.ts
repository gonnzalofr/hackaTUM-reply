/**
 * The deterministic handoff marker written on a learner-driven mode switch (plan section 4): built from Postgres rows
 * (`session_messages` + `answers` on the node), never from a model summary, so it is cheap, exact and testable.
 * It is stored as a `role: 'marker'` row and reaches the model as user text (transcript.ts flattens markers).
 */
import type { ModeId, NodeId, NodeState } from '../../../shared/core'
import type { AnswerRow, StoredMessage } from '../../db/ports'

const SWITCH_INSTRUCTIONS: Record<ModeId, string> = {
  socratic:
    'Build directly on what was just shown. Do not re-explain the visual; ask one focused Socratic question that tests application, edge cases, or links to prior nodes.',
  visual:
    'The learner chose to see it. Show one scene for this node that addresses what the earlier work left shaky, then check understanding with one question.',
  practice: 'The learner chose to practise. Pose one exam-style problem on this node, then wait for their reply.',
  'teacher-roadmap': 'Continue the roadmap conversation.',
  diagnose: 'Run the diagnostic round.', // never a switch target; present for completeness
}

const MODE_NAMES: Record<ModeId, string> = { visual: 'Visual', socratic: 'Socratic', practice: 'Practice', 'teacher-roadmap': 'Roadmap', diagnose: 'Check-in' }

/** The only text of a mode switch the learner sees (stored in the marker row's `uiPayload.label`). */
export function switchLabel(to: ModeId): string {
  return `Switched to ${MODE_NAMES[to]} mode`
}

export interface HandoffInput {
  from: ModeId
  to: ModeId
  nodeId: NodeId | null
  nodeState: NodeState | null
  messages: readonly StoredMessage[]
  answers: readonly AnswerRow[]
}

export function buildHandoffMarker(h: HandoffInput): string {
  const header = `[MODE SWITCH: ${h.from} -> ${h.to}${h.nodeId ? ` | node: ${h.nodeId}` : ''}]`
  const lines: string[] = []
  if (h.nodeId) {
    const scenes: string[] = []
    for (const m of h.messages) {
      if (m.role !== 'assistant') continue
      for (const b of m.content) {
        if (b.type !== 'tool_use') continue
        const input = b.input as { nodeId?: unknown; sceneId?: unknown } | null
        if (input?.nodeId === h.nodeId && typeof input.sceneId === 'string' && !scenes.includes(input.sceneId)) scenes.push(input.sceneId)
      }
    }
    if (scenes.length > 0) lines.push(`- Scenes shown: ${scenes.join(', ')}`)
    const onNode = h.answers.filter((a) => a.nodeId === h.nodeId)
    if (onNode.length > 0) {
      const graded = onNode.filter((a) => a.correct !== null)
      const right = graded.filter((a) => a.correct).length
      const last = onNode[onNode.length - 1]!
      const details: string[] = []
      if (last.dontKnow) details.push('last answer: I do not know')
      else if (last.confidence !== null) details.push(`last confidence: ${last.confidence}%`)
      const thinking = typeof last.meta.thinking === 'string' ? last.meta.thinking : last.studentText
      if (thinking) details.push(`thinking: "${thinking.slice(0, 200)}"`)
      lines.push(`- Checks: ${right}/${graded.length} correct${details.length > 0 ? ` (${details.join('; ')})` : ''}`)
    }
    lines.push(`- Current node state: ${h.nodeState ?? 'upcoming'}`)
  }
  const body = lines.length > 0 ? `Work completed in ${h.from} mode on this node:\n${lines.join('\n')}` : `Nothing recorded yet in ${h.from} mode.`
  return `${header}\n${body}\nInstruction: ${SWITCH_INSTRUCTIONS[h.to]}`
}
