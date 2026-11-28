/**
 * The comeback recap (decision B6): when a student returns after a gap, code writes a short summary of where they
 * stopped into the turn's note. Pure, built from stored rows; no model call.
 */
import type { NodeId } from '../../../shared/core'
import type { EffectiveRoadmap } from '../../../shared/roadmap'
import type { AnswerRow, StoredMessage } from '../../db/ports'

/** A gap longer than this opens the turn with a recap. */
export const COMEBACK_GAP_MS = 2 * 3_600_000
const RECENT_MISSES = 3

/**
 * When the session was last active: the tutor's newest reply. Measured from the reply, not from the student's last
 * input, so a turn that failed (and its retry) still sees the real gap; a session with no reply yet gets no recap.
 */
export function lastActivityAt(messages: readonly StoredMessage[]): Date | null {
  const row = messages.findLast((m) => m.role === 'assistant')
  return row ? new Date(row.createdAt) : null
}

function gapText(ms: number): string {
  const hours = Math.round(ms / 3_600_000)
  if (hours < 48) return `${hours} hours`
  return `${Math.round(hours / 24)} days`
}

interface AskedQuestion {
  question: string
  options: Array<{ label: string; value?: string }>
}

function questionOf(messages: readonly StoredMessage[], toolUseId: string): AskedQuestion | null {
  for (const m of messages) {
    for (const b of m.content) {
      if (b.type === 'tool_use' && b.id === toolUseId) {
        const input = b.input as Partial<AskedQuestion> | null
        if (input && typeof input.question === 'string') return { question: input.question, options: Array.isArray(input.options) ? input.options : [] }
      }
    }
  }
  return null
}

export interface RecapInput {
  now: Date
  lastAt: Date | null
  messages: readonly StoredMessage[]
  answers: readonly AnswerRow[]
  roadmap: EffectiveRoadmap | null
  currentNodeId: NodeId | null
}

/** The `<comeback_recap>` text, or null when there was no earlier activity or the gap is short. */
export function comebackRecap(r: RecapInput): string | null {
  if (!r.lastAt) return null
  const gap = r.now.getTime() - r.lastAt.getTime()
  if (gap <= COMEBACK_GAP_MS) return null
  const lines = [`The student is back after ${gapText(gap)} away. Open with one short welcome back that names where they stopped; do not re-teach what they hold.`]
  const nodes = r.roadmap?.nodes ?? []
  const current = nodes.find((n) => n.id === r.currentNodeId)
  lines.push(`Where they stopped: ${current ? `${current.id} (${current.title}), ${current.state}` : 'no concept yet'}.`)
  const touched = nodes.filter((n) => n.state !== 'upcoming')
  if (touched.length > 0) lines.push(`Concepts so far: ${touched.map((n) => `${n.id} [${n.state}]`).join(', ')}.`)
  const misses = r.answers.filter((a) => a.correct === false || a.dontKnow).slice(-RECENT_MISSES)
  for (const a of misses) {
    const q = questionOf(r.messages, a.toolUseId)
    const selected = Array.isArray(a.meta.selected) ? (a.meta.selected as unknown[]).map(String) : []
    const picked = selected.map((v) => q?.options.find((o) => (o.value ?? o.label) === v)?.label ?? v)
    const what = a.dontKnow ? 'said "I don\'t know"' : picked.length > 0 ? `picked ${picked.map((p) => `"${p}"`).join(', ')}` : `answered "${a.studentText ?? ''}"`
    lines.push(`Missed${a.nodeId ? ` on ${a.nodeId}` : ''}: "${q?.question ?? 'a question'}": ${what}.`)
  }
  return lines.join('\n')
}
