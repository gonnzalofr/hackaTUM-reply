/**
 * Transcript projections: stored rows -> the model wire (`toApiMessages`) and -> the browser (`toPublicMessages`).
 * Derived from LearnHarness `src/core/native-messages.ts` `toLlmMessages` (l.653-757): markers flatten to user text,
 * UI-only markers are skipped, and a dangling `tool_use` (an unanswered question, an aborted turn) is repaired with a
 * synthesized `INTERRUPTED_TEXT` result. Added for Bedrock: `thinking`/`redacted_thinking` are stripped from every
 * stored message (the signature is bound to the conversation and a different tool set returns 400), adjacent
 * same-role messages merge so roles strictly alternate, and orphan `tool_result`s are dropped.
 *
 * The immutable `messages[0]` anchor (appended by the API when it creates the session) needs no special handling: it
 * is the first row, a user message, and the system prompt travels in `ModelRequest.system`.
 */
import type { ContentBlockParam, MessageParam, ToolResultBlockParam, ToolUseBlockParam } from '@anthropic-ai/sdk/resources/messages'
import type { ModeId, PublicBlock, PublicMessage } from '../../../shared/core'
import { AnswerPayloadSchema, AskCheckGradeSchema } from '../../../shared/core'
import type { StoredMessage } from '../../db/ports'
import { switchLabel } from './handoff'

/** LearnHarness `INTERRUPTED_TEXT`, verbatim. */
export const INTERRUPTED_TEXT = 'The question was interrupted: the learner never answered; continue without holding a result for it.'

const isToolResult = (b: ContentBlockParam): b is ToolResultBlockParam => b.type === 'tool_result'
const isToolUse = (b: ContentBlockParam): b is ToolUseBlockParam => b.type === 'tool_use'

function cleanBlocks(content: ContentBlockParam[]): ContentBlockParam[] {
  return content.filter((b) => {
    if (b.type === 'thinking' || b.type === 'redacted_thinking') return false
    return b.type === 'text' ? b.text.trim().length > 0 : true
  })
}

function interrupted(id: string): ToolResultBlockParam {
  return { type: 'tool_result', tool_use_id: id, content: INTERRUPTED_TEXT }
}

export function toApiMessages(messages: readonly StoredMessage[]): MessageParam[] {
  // Pass 1: project rows, merge adjacent same-role messages.
  const out: Array<{ role: 'user' | 'assistant'; content: ContentBlockParam[] }> = []
  for (const m of messages) {
    const role = m.role === 'assistant' ? 'assistant' : 'user'
    const content = cleanBlocks(m.content)
    if (content.length === 0) continue // UI-only marker, thinking-only turn, emptied (retried) message
    const last = out[out.length - 1]
    if (last && last.role === role) {
      if (role === 'assistant' && last.content.some(isToolUse)) {
        // Two assistant messages in a row with an unanswered tool_use between: a user message goes between (filled in pass 2).
        out.push({ role: 'user', content: [] }, { role, content })
      } else {
        last.content.push(...content)
      }
    } else {
      out.push({ role, content: [...content] })
    }
  }
  if (out[0]?.role === 'assistant') out.unshift({ role: 'user', content: [] })

  // Pass 2: every tool_use gets exactly one tool_result in the NEXT user message, results first; orphans drop.
  for (let i = 0; i < out.length; i++) {
    const msg = out[i]!
    if (msg.role !== 'user') continue
    const prev = out[i - 1]
    const openIds = prev ? prev.content.filter(isToolUse).map((b) => b.id) : []
    const results = msg.content.filter(isToolResult).filter((r) => openIds.includes(r.tool_use_id))
    const others = msg.content.filter((b) => !isToolResult(b))
    const answered = new Set(results.map((r) => r.tool_use_id))
    const missing = openIds.filter((id) => !answered.has(id)).map(interrupted)
    const ordered = [...results, ...missing].sort((a, b) => openIds.indexOf(a.tool_use_id) - openIds.indexOf(b.tool_use_id))
    msg.content = [...ordered, ...others]
  }
  const tail = out[out.length - 1]
  if (tail?.role === 'assistant') {
    const ids = tail.content.filter(isToolUse).map((b) => b.id)
    if (ids.length > 0) out.push({ role: 'user', content: ids.map(interrupted) })
  }
  return out.filter((m) => m.content.length > 0) as MessageParam[]
}

// --- public projection ----------------------------------------------------------------
const SECRET_KEYS = new Set(['correctAnswer', 'explanation', 'modelSolution', 'keyIdeas'])

/** Defence in depth: tools return public `ui` already, but a pending card must never carry an answer key. */
function scrub(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrub)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([k]) => !SECRET_KEYS.has(k)).map(([k, v]) => [k, scrub(v)]))
  }
  return value
}

interface Settlement {
  state: 'answered' | 'dismissed'
  answer?: unknown
  grade?: unknown
}

/** The user row `runTurn` writes for `{ type: 'next' }`: a model instruction, never shown as the learner's own words. */
const NEXT_PROBLEM_PREFIX = '[NEXT PROBLEM]'

/** What the learner sees for a mode-switch marker: the stored label, else derived from the header; never the handoff prompt. */
function markerLabel(m: StoredMessage, text: string): string {
  const label = m.uiPayload?.label
  if (typeof label === 'string' && label.length > 0) return label
  const to = /^\[MODE SWITCH: [\w-]+ -> (visual|socratic|practice|teacher-roadmap)\b/.exec(text)?.[1]
  return to ? switchLabel(to as ModeId) : 'Mode switched'
}

export function toPublicMessages(messages: readonly StoredMessage[]): PublicMessage[] {
  // tool_use id -> how it settled, from the later tool_result row's uiPayload ({answer, grade} | {dismissed}).
  const settled = new Map<string, Settlement>()
  for (const m of messages) {
    for (const b of m.content) {
      if (!isToolResult(b)) continue
      const meta = m.uiPayload?.[b.tool_use_id] as { answer?: unknown; grade?: unknown; dismissed?: boolean } | undefined
      settled.set(b.tool_use_id, meta?.dismissed ? { state: 'dismissed' } : { state: 'answered', answer: meta?.answer, grade: meta?.grade })
    }
  }

  const out: PublicMessage[] = []
  messages.forEach((m, index) => {
    const blocks: PublicBlock[] = []
    for (const b of m.content) {
      if (b.type === 'text' && b.text.trim().length > 0) {
        if (m.role === 'user' && b.text.startsWith(NEXT_PROBLEM_PREFIX)) continue
        blocks.push(m.role === 'marker' ? { kind: 'marker', text: markerLabel(m, b.text) } : { kind: 'text', text: b.text })
      } else if (b.type === 'tool_use' && m.role === 'assistant') {
        const ui = m.uiPayload?.[b.id]
        if (ui === undefined) continue // a tool without a card
        const s = settled.get(b.id)
        // Unsettled: pending while nothing but tool_result rows (siblings of a mixed batch) follow, else dismissed.
        const pending = messages.slice(index + 1).every((later) => later.content.every(isToolResult))
        // pose_exam_problem is answered by messages, never by its tool_result: it stays pending until a later
        // conclude_problem call exists (a ToPublicMessages contract rule).
        const isProblem = b.name === 'pose_exam_problem'
        const concluded = messages.slice(index + 1).some((later) => later.content.some((c) => c.type === 'tool_use' && c.name === 'conclude_problem'))
        const state = isProblem ? (concluded ? 'answered' : 'pending') : s ? s.state : pending ? 'pending' : 'dismissed'
        const answer = s?.answer !== undefined ? AnswerPayloadSchema.safeParse(s.answer) : null
        const grade = s?.grade !== undefined ? AskCheckGradeSchema.safeParse(s.grade) : null
        blocks.push({
          kind: 'tool_card',
          toolUseId: b.id,
          name: b.name,
          ui: state === 'pending' ? scrub(ui) : ui,
          state,
          ...(answer?.success ? { answer: answer.data } : {}),
          ...(grade?.success ? { grade: grade.data } : {}),
        })
      }
    }
    if (blocks.length === 0) return
    out.push({ id: m.id, seq: m.seq, role: m.role, mode: m.mode, blocks, createdAt: m.createdAt })
  })
  return out
}
