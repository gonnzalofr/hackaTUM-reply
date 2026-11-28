/** Pure transcript state for the session view: public messages in, SSE events applied. No React, so it is unit-tested. */
import type { AnswerPayload, ModeId, PublicBlock, PublicMessage, SSEEvent } from '@shared/core'

export type Block = PublicBlock
export interface Item {
  id: string
  role: 'user' | 'assistant' | 'marker'
  blocks: Block[]
}

/** Tools whose card waits for the learner (everything else is shown and already answered). */
export const QUESTION_TOOLS: ReadonlySet<string> = new Set(['ask_check', 'ask_socratic'])

export function fromPublicMessages(messages: readonly PublicMessage[]): Item[] {
  return messages
    .filter((m) => m.blocks.length > 0)
    .map((m) => ({ id: m.id, role: m.role, blocks: [...m.blocks] }))
}

let liveCounter = 0
const liveId = () => `live-${++liveCounter}`

export function appendUser(items: Item[], text: string): Item[] {
  return [...items, { id: liveId(), role: 'user', blocks: [{ kind: 'text', text }] }]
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
      return [...items, { id: liveId(), role: 'assistant', blocks: [] }]
    case 'text_delta':
      return withAssistant(items, (blocks) => {
        const tail = blocks[blocks.length - 1]
        return tail && tail.kind === 'text'
          ? [...blocks.slice(0, -1), { kind: 'text', text: tail.text + ev.text }]
          : [...blocks, { kind: 'text', text: ev.text }]
      })
    case 'tool_card':
      return withAssistant(items, (blocks) => [
        ...blocks,
        {
          kind: 'tool_card',
          toolUseId: ev.toolUseId,
          name: ev.name,
          ui: ev.ui,
          state: QUESTION_TOOLS.has(ev.name) ? 'pending' : 'answered',
        },
      ])
    case 'answer_graded':
      return mapCards(items, ev.toolUseId, (c) => ({ ...c, state: 'answered', grade: ev.grade }))
    case 'mode_changed':
      return [...items, { id: liveId(), role: 'marker', blocks: [{ kind: 'marker', text: `Switched to ${ev.mode} mode` }] }]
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

export function hasPendingCard(items: readonly Item[]): boolean {
  return items.some((it) => it.blocks.some((b) => b.kind === 'tool_card' && b.state === 'pending'))
}

/** For `retry`: drop the half-written assistant item left by a failed turn. */
export function dropTrailingAssistant(items: Item[]): Item[] {
  const last = items[items.length - 1]
  return last && last.role === 'assistant' ? items.slice(0, -1) : items
}

export const MODE_LABEL: Record<ModeId, string> = {
  visual: 'Visual',
  socratic: 'Socratic',
  practice: 'Practice',
  'teacher-roadmap': 'Roadmap',
}
