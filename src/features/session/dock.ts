/** What the bottom dock shows: pure, so the rule is tested. A pending question wins over everything; Practice has its own two states. */
import type { ModeId } from '@shared/core'
import { AskSocraticPublicSchema, EXPLAIN_PREFIX, explanationPrompt } from '@shared/modes/socratic'
import { hasActiveProblem, QUESTION_TOOLS, type Item } from './transcript'

export type DockState =
  /** An open question (ask_check or ask_socratic) replaces the composer; `toolUseId` is the card it answers. */
  | { kind: 'question'; toolUseId: string; tool: string; ui: unknown }
  /** Practice with a posed, unconcluded problem: working field, optional photo, Send. */
  | { kind: 'practice-answer' }
  /** Practice with no open problem: "Next problem" leads, the composer stays for a free message. */
  | { kind: 'next-problem' }
  | { kind: 'composer' }

export function dockState(items: readonly Item[], mode: ModeId | null): DockState {
  // The latest pending question: an older one is always superseded by a later message or dismissed by a switch.
  for (let i = items.length - 1; i >= 0; i--) {
    const blocks = items[i]!.blocks
    for (let j = blocks.length - 1; j >= 0; j--) {
      const b = blocks[j]!
      if (b.kind === 'tool_card' && QUESTION_TOOLS.has(b.name) && b.state === 'pending') return { kind: 'question', toolUseId: b.toolUseId, tool: b.name, ui: b.ui }
    }
  }
  if (mode === 'practice') return hasActiveProblem(items) ? { kind: 'practice-answer' } : { kind: 'next-problem' }
  return { kind: 'composer' }
}

/**
 * "Explain my thinking" (Socratic): whether the dock offers it, from the graded Socratic cards of the concept of the last
 * one, oldest first. 'offer' after a wrong answer, 'nudge' after two wrong in a row (the rule is shared with the server).
 * Once per wrong answer: 'none' when the student has already explained since the last graded card, and 'none' unless the
 * pending question is about the same concept as that card.
 */
export function explainOffer(items: readonly Item[], pendingNodeId: string | null): 'none' | 'offer' | 'nudge' {
  const graded: Array<{ nodeId: string; correct: boolean; at: number }> = []
  items.forEach((it, at) => {
    for (const b of it.blocks) {
      if (b.kind !== 'tool_card' || b.name !== 'ask_socratic' || !b.grade) continue
      const q = AskSocraticPublicSchema.safeParse(b.ui)
      if (q.success) graded.push({ nodeId: q.data.nodeId, correct: b.grade.correct, at })
    }
  })
  const last = graded.at(-1)
  if (!last || last.nodeId !== pendingNodeId) return 'none'
  const explained = items.slice(last.at + 1).some((it) => it.role === 'user' && it.blocks.some((b) => b.kind === 'text' && b.text.startsWith(EXPLAIN_PREFIX)))
  return explained ? 'none' : explanationPrompt(graded.filter((g) => g.nodeId === last.nodeId).map((g) => g.correct))
}

/** The concept of the Socratic question waiting in the dock, if there is one. */
export function pendingSocraticNode(state: DockState): string | null {
  if (state.kind !== 'question' || state.tool !== 'ask_socratic') return null
  const q = AskSocraticPublicSchema.safeParse(state.ui)
  return q.success ? q.data.nodeId : null
}

/** The message an explanation is sent as: marked for the server, and about the concept of the answer it explains (not a roadmap pick). */
export function explainMessage(text: string, nodeId: string): { text: string; nodeId: string } {
  return { text: EXPLAIN_PREFIX + text, nodeId }
}

/** The quiet tag in the top bar: where the student is. */
export function whereTag(mode: ModeId | null): string {
  switch (mode) {
    case 'diagnose':
      return 'Prepare · Check-in'
    case 'visual':
      return 'Prepare · Visual'
    case 'socratic':
      return 'Prepare · Socratic'
    case 'practice':
      return 'Practice'
    default:
      return ''
  }
}
