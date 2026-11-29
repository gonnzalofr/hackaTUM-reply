/** Pure transcript state for the session view: public messages in, SSE events applied. No React, so it is unit-tested. */
import type { AnswerPayload, ModeId, PublicBlock, PublicMessage, SSEEvent, TurnInput } from '@shared/core'

export type Block = PublicBlock
export interface Item {
  id: string
  role: 'user' | 'assistant' | 'marker'
  /** The mode the message was written in (from the server's copy or the stream's turn_start); absent on a live student bubble. */
  mode?: ModeId
  blocks: Block[]
  /** A student message's attached photo as an object URL: kept in client memory only, so it is gone after a reload. */
  photoUrl?: string
}

/** Tools whose card waits for the learner's answer through the card (everything else is shown and already answered). */
export const QUESTION_TOOLS: ReadonlySet<string> = new Set(['ask_check', 'ask_socratic'])
/** Practice: the problem card stays `pending` (answered by ordinary messages) until a `conclude_problem` card follows. */
const POSE_TOOL = 'pose_exam_problem'
const CONCLUDE_TOOL = 'conclude_problem'

export function fromPublicMessages(messages: readonly PublicMessage[]): Item[] {
  return messages
    .filter((m) => m.blocks.length > 0)
    .map((m) => ({ id: m.id, role: m.role, mode: m.mode, blocks: [...m.blocks] }))
}

/** The last turn used up its model calls: GET /api/sessions/:id says so, so a reload still offers Continue. */
export function canContinueOf(payload: { canContinue?: unknown }): boolean {
  return payload.canContinue === true
}

let liveCounter = 0
const liveId = () => `live-${++liveCounter}`

export function appendUser(items: Item[], text: string, photoUrl?: string): Item[] {
  return [...items, { id: liveId(), role: 'user', blocks: [{ kind: 'text', text }], ...(photoUrl ? { photoUrl } : {}) }]
}

/** Append `block` to the trailing assistant item, creating one when the stream gave no `turn_start`. */
function withAssistant(items: Item[], edit: (blocks: Block[]) => Block[]): Item[] {
  const last = items[items.length - 1]
  if (last && last.role === 'assistant') return [...items.slice(0, -1), { ...last, blocks: edit(last.blocks) }]
  return [...items, { id: liveId(), role: 'assistant', blocks: edit([]) }]
}

export function applyEvent(items: Item[], ev: SSEEvent): Item[] {
  switch (ev.type) {
    case 'turn_start':
      return [...items, { id: liveId(), role: 'assistant', mode: ev.mode, blocks: [] }]
    case 'text_delta':
      return withAssistant(items, (blocks) => {
        const tail = blocks[blocks.length - 1]
        return tail && tail.kind === 'text'
          ? [...blocks.slice(0, -1), { kind: 'text', text: tail.text + ev.text }]
          : [...blocks, { kind: 'text', text: ev.text }]
      })
    case 'tool_card': {
      const settled = ev.name === CONCLUDE_TOOL ? concludeProblems(items) : items
      return withAssistant(settled, (blocks) => [
        ...blocks,
        {
          kind: 'tool_card',
          toolUseId: ev.toolUseId,
          name: ev.name,
          ui: ev.ui,
          state: QUESTION_TOOLS.has(ev.name) || ev.name === POSE_TOOL ? 'pending' : 'answered',
        },
      ])
    }
    case 'answer_graded':
      return mapCards(items, ev.toolUseId, (c) => ({ ...c, state: 'answered', grade: ev.grade }))
    case 'mode_changed':
      return [...items, { id: liveId(), role: 'marker', blocks: [{ kind: 'marker', text: `Switched to ${MODE_LABEL[ev.mode]} mode` }] }]
    default:
      return items
  }
}

type CardBlock = Extract<Block, { kind: 'tool_card' }>

function mapCards(items: Item[], toolUseId: string, edit: (c: CardBlock) => CardBlock): Item[] {
  return items.map((it) => ({
    ...it,
    blocks: it.blocks.map((b) => (b.kind === 'tool_card' && b.toolUseId === toolUseId ? edit(b) : b)),
  }))
}

/** Optimistic: the learner submitted; the grade arrives later as `answer_graded`. */
export function markAnswered(items: Item[], toolUseId: string, answer: AnswerPayload): Item[] {
  return mapCards(items, toolUseId, (c) => ({ ...c, state: 'answered', answer }))
}

/** A mode switch dismisses every pending question (the server does the same). */
export function dismissPending(items: Item[]): Item[] {
  return items.map((it) => ({
    ...it,
    blocks: it.blocks.map((b) => (b.kind === 'tool_card' && b.state === 'pending' ? { ...b, state: 'dismissed' as const } : b)),
  }))
}

/**
 * A text message abandons an open question (the server supersedes it), but never the open exam problem: in Practice
 * the student's working and hint requests are text messages about that problem.
 */
export function dismissPendingQuestions(items: Item[]): Item[] {
  return items.map((it) => ({
    ...it,
    blocks: it.blocks.map((b) => (b.kind === 'tool_card' && b.state === 'pending' && QUESTION_TOOLS.has(b.name) ? { ...b, state: 'dismissed' as const } : b)),
  }))
}

/** A question card (`ask_check` / `ask_socratic`) is waiting for its answer: the composer is locked. */
export function hasPendingCard(items: readonly Item[]): boolean {
  return items.some((it) => it.blocks.some((b) => b.kind === 'tool_card' && QUESTION_TOOLS.has(b.name) && b.state === 'pending'))
}

/** Practice: a posed problem has not been concluded yet ("Next problem" is disabled; the composer stays enabled). */
export function hasActiveProblem(items: readonly Item[]): boolean {
  return items.some((it) => it.blocks.some((b) => b.kind === 'tool_card' && b.name === POSE_TOOL && b.state === 'pending'))
}

function concludeProblems(items: Item[]): Item[] {
  return items.map((it) => ({
    ...it,
    blocks: it.blocks.map((b) => (b.kind === 'tool_card' && b.name === POSE_TOOL && b.state === 'pending' ? { ...b, state: 'answered' as const } : b)),
  }))
}

/** For `retry`: drop the half-written assistant item left by a failed turn. */
export function dropTrailingAssistant(items: Item[]): Item[] {
  const last = items[items.length - 1]
  return last && last.role === 'assistant' ? items.slice(0, -1) : items
}

const textOf = (it: Item): string => it.blocks.map((b) => (b.kind === 'text' ? b.text : '')).join('')

/**
 * After a request failed before its stream began: did the server store the learner's input anyway? Decided from the
 * session as the server now has it. true -> a `retry` re-runs the turn from the stored input; false -> the learner
 * resends (their text goes back into the composer).
 */
export function inputPersisted(input: TurnInput, session: { mode: ModeId }, items: readonly Item[]): boolean {
  switch (input.type) {
    case 'retry':
      return true
    case 'text': {
      const lastUser = [...items].reverse().find((it) => it.role === 'user')
      return lastUser !== undefined && textOf(lastUser) === input.text
    }
    case 'answer':
      return items.some((it) => it.blocks.some((b) => b.kind === 'tool_card' && b.toolUseId === input.toolUseId && b.state === 'answered'))
    case 'switch_mode':
      return session.mode === input.targetMode
    case 'next':
      return false
    case 'start':
      // a stored Start row leaves a reply or a partial one; an empty transcript means Start never reached the server
      return items.length > 0
    case 'continue':
      return true // a stored Continue row is re-run by retry; if it was not stored, retry finds nothing and the session reloads
  }
}

/** The error line of a failed request: `persisted` keeps the server's message (Retry is offered), otherwise says what to do. */
export function failureNotice(input: TurnInput, message: string, persisted: boolean): string {
  if (persisted) return message
  // Start carries no student message: say what failed and what to do
  if (input.type === 'start') return `${message} Could not start the session: try again.`
  return `${message} Your message was not sent: send it again.`
}

/** Remove the optimistic user bubble of a text that never reached the server (the text returns to the composer). */
export function dropLastUser(items: Item[], text: string): Item[] {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]!
    if (it.role === 'user') return textOf(it) === text ? [...items.slice(0, i), ...items.slice(i + 1)] : items
  }
  return items
}

export const MODE_LABEL: Record<ModeId, string> = {
  visual: 'Visual',
  socratic: 'Socratic',
  practice: 'Practice',
  'teacher-roadmap': 'Roadmap',
  diagnose: 'Quick check-in',
}
