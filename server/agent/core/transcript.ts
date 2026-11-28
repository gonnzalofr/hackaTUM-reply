import type { ContentBlockParam, ToolResultBlockParam } from '@anthropic-ai/sdk/resources/messages'
import type { ApiMessage } from './contracts'
import type { ModeId, PublicBlock, PublicMessage } from '../../../shared/core'
import { AnswerPayloadSchema, AskCheckGradeSchema } from '../../../shared/core'
import type { StoredMessage } from '../../db/ports'
import { switchLabel } from './handoff'

/** What the model reads in place of an answer that never came. */
export const INTERRUPTED_TEXT = 'The question was interrupted: the learner never answered; continue without holding a result for it.'

// ---------------------------------------------------------------------------------------------------------------
// Stored rows -> Messages API history
// ---------------------------------------------------------------------------------------------------------------

type Turn = { role: 'user' | 'assistant' | 'system'; content: ContentBlockParam[] }

const isResult = (b: ContentBlockParam): b is ToolResultBlockParam => b.type === 'tool_result'

/** The API refuses empty text. The model's own output gets the same rule (`toParamBlocks`), so a turn's in-memory history equals its replay. */
export const isBlankText = (b: ContentBlockParam): boolean => b.type === 'text' && b.text.trim() === ''

const isThinking = (b: ContentBlockParam): boolean => b.type === 'thinking' || b.type === 'redacted_thinking'

/** A mode switch changes the system prompt and the tools, so reasoning produced before it cannot be replayed after it. */
const isModeSwitch = (row: StoredMessage): boolean =>
  row.role === 'marker' && row.content.some((b) => b.type === 'text' && b.text.startsWith('[MODE SWITCH'))

const interruptedResult = (toolUseId: string): ToolResultBlockParam => ({ type: 'tool_result', tool_use_id: toolUseId, content: INTERRUPTED_TEXT })

/** The API wants every tool_result at the front of its user message. Order inside each group is kept. */
function resultsFirst(content: ContentBlockParam[]): ContentBlockParam[] {
  return [...content.filter(isResult), ...content.filter((b) => !isResult(b))]
}

/**
 * Rebuild the conversation the model should see from the stored rows. The projection is append-only: a row's
 * projection never changes once the model has answered after it, because Bedrock only accepts a replayed thinking
 * block when everything before it is byte-identical.
 * - markers become user text; thinking blocks are replayed unchanged, except before the latest mode switch;
 * - `note` rows (the turn's state notes, stored where first sent) become mid-conversation system messages. A note is
 *   kept only when it follows a user message and is the newest message or the model answered right after it: a note
 *   left behind by a failed turn or a retry is dropped (nothing was generated after it, so no reasoning depends on it);
 * - results with no matching call are discarded, calls never answered are closed with INTERRUPTED_TEXT, and user and
 *   assistant turns strictly alternate around the system notes.
 */
export function toApiMessages(messages: readonly StoredMessage[]): ApiMessage[] {
  const lastSwitch = messages.findLastIndex(isModeSwitch)
  const turns: Turn[] = []
  /** Calls of the latest assistant turn that have no result yet, in call order. */
  let open: string[] = []

  const last = (): Turn | undefined => turns[turns.length - 1]

  /** Close every open call with the interruption text, inside the user turn that follows the assistant turn. */
  const closeOpenCalls = () => {
    if (open.length === 0) return
    const fillers = open.map(interruptedResult)
    const tail = last()
    if (tail?.role === 'user') tail.content = resultsFirst([...tail.content, ...fillers])
    else turns.push({ role: 'user', content: fillers })
    open = []
  }

  const projected = (row: StoredMessage, index: number) =>
    row.content.filter((b) => !isBlankText(b) && (index > lastSwitch || !isThinking(b)))

  messages.forEach((row, index) => {
    const content = projected(row, index)
    if (row.role === 'note') {
      const next = messages[index + 1]
      const answeredAfter = next === undefined || (next.role === 'assistant' && projected(next, index + 1).length > 0)
      if (content.length > 0 && last()?.role === 'user' && open.length === 0 && answeredAfter) turns.push({ role: 'system', content })
      return
    }
    if (row.role === 'assistant') {
      closeOpenCalls()
      if (content.length === 0) return
      const calls = content.flatMap((b) => (b.type === 'tool_use' ? [b.id] : []))
      const tail = last()
      if (tail?.role === 'assistant') tail.content.push(...content)
      else turns.push({ role: 'assistant', content: [...content] })
      open = calls
      return
    }

    // user and marker rows
    const results = content.filter(isResult).filter((b) => open.includes(b.tool_use_id))
    const rest = content.filter((b) => !isResult(b))
    open = open.filter((id) => !results.some((r) => r.tool_use_id === id))
    const kept = [...results, ...rest]
    if (kept.length === 0) return
    const tail = last()
    if (tail?.role === 'user') tail.content = resultsFirst([...tail.content, ...kept])
    else turns.push({ role: 'user', content: kept })
    if (rest.length > 0) closeOpenCalls() // the student moved on without answering
  })
  closeOpenCalls()
  return turns as ApiMessage[]
}

// ---------------------------------------------------------------------------------------------------------------
// Stored rows -> what the browser may see
// ---------------------------------------------------------------------------------------------------------------

const QUESTION_TOOLS = new Set(['ask_check', 'ask_socratic'])
const POSE_TOOL = 'pose_exam_problem'
const CONCLUDE_TOOL = 'conclude_problem'
/** The row stored when a student asks for the next practice problem. It is hidden from the student (see `toPublicMessages`). */
export const NEXT_PROBLEM_TEXT =
  '[NEXT PROBLEM] The student asked for another problem. Pose the next one now, following the selection rules, or close the session in plain text if the planned arc is finished.'

/** The hidden row stored when the student opens a session with Start (no bubble). */
export const START_TEXT = '[START] The student opened the session and is ready. Begin.'

/** The hidden row stored for a Continue after a turn hit the call cap (decision A3). */
export const CONTINUE_TEXT =
  '[CONTINUE] The previous turn ran out of steps before it finished. Continue where you stopped: finish what you were doing, without repeating what was already said.'

/** Only the server's own rows are hidden: exact text, so a student's own message that starts the same way still shows. */
/** Rows the server writes on the student's behalf (a practice 'next', a Continue, a Start). */
const HIDDEN_ROWS: ReadonlySet<string> = new Set([NEXT_PROBLEM_TEXT, CONTINUE_TEXT, START_TEXT])
const SECRET_KEYS = new Set([
  'correctAnswer', 'explanation', 'keyIdeas', 'modelSolution', 'solution', 'hints', 'misconceptionId', 'teacherSolution',
  'correctOption', 'whyWrong', 'targetMisconceptionId', // the Socratic follow-up's key
])
const MODE_IDS: readonly string[] = ['visual', 'socratic', 'practice', 'teacher-roadmap', 'diagnose']

/** Drop answer-key fields anywhere in a card payload, whatever the tool put there. */
function withoutSecrets(value: unknown, allowed: ReadonlySet<string>): unknown {
  if (Array.isArray(value)) return value.map((item) => withoutSecrets(item, allowed))
  if (typeof value !== 'object' || value === null) return value
  const clean: Record<string, unknown> = {}
  for (const [key, inner] of Object.entries(value)) {
    if (SECRET_KEYS.has(key) && !allowed.has(key)) continue
    clean[key] = withoutSecrets(inner, allowed)
  }
  return clean
}

/** The conclude card is where the solution is earned, so it may carry it. */
const publicUi = (toolName: string, ui: unknown) => withoutSecrets(ui, toolName === CONCLUDE_TOOL ? new Set(['modelSolution']) : new Set())

/** What the student sees for a mode switch: the stored label, else one rebuilt from the header, never the handoff text. */
function markerLabel(row: StoredMessage): string {
  const stored = (row.uiPayload as { label?: unknown } | null)?.label
  if (typeof stored === 'string' && stored.length > 0) return stored
  const header = row.content.flatMap((b) => (b.type === 'text' ? [b.text] : []))[0] ?? ''
  const target = /^\[MODE SWITCH:[^>\]]*->\s*([\w-]+)/.exec(header)?.[1]
  return switchLabel((target && MODE_IDS.includes(target) ? target : row.mode) as ModeId)
}

interface Settlement {
  dismissed: boolean
  answer?: unknown
  grade?: unknown
}

export function toPublicMessages(messages: readonly StoredMessage[]): PublicMessage[] {
  // How each call was settled by a later tool_result row (an answer, or a dismissal on a mode switch).
  const settled = new Map<string, Settlement>()
  for (const row of messages) {
    if (row.role !== 'user') continue
    for (const b of row.content) {
      if (!isResult(b)) continue
      const payload = (row.uiPayload as Record<string, Settlement & { dismissed?: boolean }> | null)?.[b.tool_use_id]
      if (payload?.dismissed) settled.set(b.tool_use_id, { dismissed: true })
      else if (payload && 'answer' in payload) settled.set(b.tool_use_id, { dismissed: false, answer: payload.answer, grade: payload.grade })
    }
  }

  const rejected = new Set(messages.flatMap((row) => row.content.flatMap((b) => (isResult(b) && b.is_error ? [b.tool_use_id] : []))))

  const stateOf = (name: string, toolUseId: string, index: number): Pick<Extract<PublicBlock, { kind: 'tool_card' }>, 'state' | 'answer' | 'grade'> => {
    if (QUESTION_TOOLS.has(name)) {
      const done = settled.get(toolUseId)
      if (done?.dismissed) return { state: 'dismissed' }
      if (done) {
        const answer = AnswerPayloadSchema.safeParse(done.answer)
        const grade = AskCheckGradeSchema.safeParse(done.grade)
        return { state: 'answered', ...(answer.success ? { answer: answer.data } : {}), ...(grade.success ? { grade: grade.data } : {}) }
      }
      // Unanswered: still waiting while only result rows follow; once anything else follows it was abandoned.
      const abandoned = messages
        .slice(index + 1)
        .some((later) => later.role === 'note' ? false : later.role !== 'assistant' ? later.content.some((b) => !isResult(b)) : true)
      return { state: abandoned ? 'dismissed' : 'pending' }
    }
    if (name === POSE_TOOL) {
      let concluded = false
      for (const later of messages.slice(index + 1)) {
        if (isModeSwitch(later)) return { state: 'dismissed' } // leaving practice closes the open problem
        // A call the tool rejected never happened: it neither opens another problem nor closes this one.
        const names = later.role === 'assistant' ? later.content.flatMap((b) => (b.type === 'tool_use' && !rejected.has(b.id) ? [b.name] : [])) : []
        const nextPose = names.indexOf(POSE_TOOL)
        const cut = nextPose === -1 ? names : names.slice(0, nextPose)
        if (cut.includes(CONCLUDE_TOOL)) concluded = true
        if (nextPose !== -1 || concluded) break
      }
      return { state: concluded ? 'answered' : 'pending' }
    }
    return { state: 'answered' }
  }

  const out: PublicMessage[] = []
  messages.forEach((row, index) => {
    if (row.role === 'note') return // the tutor's state notes are never shown
    const blocks: PublicBlock[] = []
    if (row.role === 'marker') {
      blocks.push({ kind: 'marker', text: markerLabel(row) })
    } else if (row.role === 'user') {
      const texts = row.content.flatMap((b) => (b.type === 'text' ? [b.text] : []))
      if (texts.some((t) => HIDDEN_ROWS.has(t))) return
      for (const text of texts) if (text.trim()) blocks.push({ kind: 'text', text })
    } else {
      for (const b of row.content) {
        if (b.type === 'text') {
          if (b.text.trim()) blocks.push({ kind: 'text', text: b.text })
        } else if (b.type === 'tool_use' && row.uiPayload && b.id in row.uiPayload) {
          blocks.push({ kind: 'tool_card', toolUseId: b.id, name: b.name, ui: publicUi(b.name, row.uiPayload[b.id]), ...stateOf(b.name, b.id, index) })
        }
      }
    }
    if (blocks.length > 0) out.push({ id: row.id, seq: row.seq, role: row.role, mode: row.mode, blocks, createdAt: row.createdAt })
  })
  return out
}
