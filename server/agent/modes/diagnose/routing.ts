/**
 * Where the check-in sends the student. Code decides, the model only phrases (hard rule): the check-in routes and never
 * judges mastery, so the suggestion is computed from the verdicts, whatever mode the model named.
 *   any concept unseen or shaky (or without a verdict)  ->  Visual, at the first such concept
 *   every concept holds                                  ->  Socratic (the professor's foundational questions), never Practice
 */
import type { ModeId, NodeId, SuggestedAction } from '../../../../shared/core'

interface RoutingInput {
  verdicts?: ReadonlyArray<{ nodeId?: unknown; verdict?: unknown }>
  suggestedMode?: unknown
  suggestedNodeId?: unknown
  reason?: unknown
}

export function routeFromCheckIn(nodes: ReadonlyArray<{ id: NodeId; title: string }>, input: RoutingInput): SuggestedAction | undefined {
  if (nodes.length === 0) return undefined
  const holds = new Set((input.verdicts ?? []).flatMap((v) => (v.verdict === 'holds' && typeof v.nodeId === 'string' ? [v.nodeId] : [])))
  const open = nodes.filter((n) => !holds.has(n.id))
  const asked = typeof input.suggestedNodeId === 'string' ? input.suggestedNodeId : null
  const mode: ModeId = open.length > 0 ? 'visual' : 'socratic'
  // The model may pick which open concept comes first (key concepts, prerequisite order); otherwise the first in roadmap order.
  const target = (open.length > 0 ? open.find((n) => n.id === asked) ?? open[0]! : nodes.find((n) => n.id === asked) ?? nodes[0]!)
  const reason = typeof input.reason === 'string' ? input.reason : undefined
  // The model's card label belongs to the mode it chose: keep it only when code agrees with that mode.
  const label = input.suggestedMode === mode && reason ? reason : mode === 'visual' ? `Start with ${target.title}` : 'Work through the lecture questions'
  return { label: label.slice(0, 80), switchTo: mode, nodeId: target.id }
}
