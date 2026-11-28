/** FROZEN (Step 0): the props every tool-card renderer receives. */
import type { AnswerPayload, AskCheckGrade, ModeId } from '@shared/core'

export interface ToolCardProps {
  toolUseId: string
  /** Tool name, e.g. "ask_check". */
  name: string
  /** Public card payload from the server (never contains answer keys). */
  ui: unknown
  /** pending until answered or dismissed; only pending cards accept an answer. */
  state: 'pending' | 'answered' | 'dismissed'
  answer?: AnswerPayload
  /** Revealed after the server grades the answer. */
  grade?: AskCheckGrade
  /** Submit the learner's answer to this card (sent as a `TurnInput` of type `answer`). */
  onAnswer: (answer: AnswerPayload) => void
  /** Switch the session's mode (the one-click suggestion cards); absent where switching is not possible. */
  onSwitchMode?: (mode: ModeId, nodeId?: string) => void
  /** The session's mode now, so a suggestion for it shows as taken. */
  activeMode?: ModeId
}
