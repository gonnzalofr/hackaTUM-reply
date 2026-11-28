/** What the bottom dock shows: pure, so the rule is tested. A pending question wins over everything; Practice has its own two states. */
import type { ModeId } from '@shared/core'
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
