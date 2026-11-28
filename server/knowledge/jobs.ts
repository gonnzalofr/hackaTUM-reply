/**
 * After-turn trigger for the note extractor (decision B8). A node earns a note job when, this turn, its derived state
 * became `consolidated`, or the position moved off it and it has tagged activity. Each job carries a snapshot of the
 * node's slice of the stored transcript, taken before `runTurn` returns, so the background call never reads moving data.
 */
import type { NodeId, Session } from '../../shared/core'
import type { EffectiveRoadmap } from '../../shared/roadmap'
import type { DerivedState } from '../agent/core/contracts'
import type { AnswerRow, DataStore, StoredMessage } from '../db/ports'
import { FLAG_TOOL } from '../agent/shared/tools/flag-for-lecturer'
import { noteDefinition } from './notes'
import type { NoteJob } from './types'

/** Modes that never feed the notebook (compared as strings: `diagnose` is not a mode yet). */
const SKIPPED_MODES = new Set<string>(['practice', 'teacher-roadmap', 'diagnose'])

const MAX_LINE_CHARS = 1200
const MAX_SLICE_CHARS = 14_000

const clip = (s: string, n = MAX_LINE_CHARS) => (s.length > n ? `${s.slice(0, n)}…` : s)
const tagOf = (input: unknown): string | null => {
  const tag = (input as { nodeId?: unknown } | null)?.nodeId
  return typeof tag === 'string' ? tag : null
}
const resultText = (content: unknown): string =>
  typeof content === 'string' ? content : Array.isArray(content) ? content.map((b) => (b as { text?: string }).text ?? '').join(' ') : ''

function answerLine(a: AnswerRow): string {
  const verdict = a.dontKnow ? 'said "I don\'t know"' : a.correct === true ? 'answered correctly' : a.correct === false ? 'answered wrongly' : 'answered in free text'
  const words = [a.studentText, a.meta.thinking, a.meta.thinkingWhileReading].filter((x): x is string => typeof x === 'string' && x.trim() !== '')
  const selected = Array.isArray(a.meta.selected) ? ` picked ${JSON.stringify(a.meta.selected)};` : ''
  return `Student ${verdict} (${a.questionKind}, confidence ${a.confidence ?? 'none'});${selected}${words.length > 0 ? ` own words: ${words.map((w) => `"${clip(w, 600)}"`).join(' / ')}` : ''}`
}

/** Tools whose calls are questions: only an answered, not dismissed one is evidence about the student. */
const QUESTION_TOOLS = new Set(['ask_check', 'ask_socratic'])
/** Tools whose purpose is teacher-only (a private remark about the student): never evidence, never shown to the extractor. */
const TEACHER_ONLY_TOOLS = new Set([FLAG_TOOL])
/** Fields that carry an answer key, a model solution or a hint ladder; never serialised into a note's slice. */
const SECRET_KEYS = new Set([
  'correctAnswer', 'explanation', 'keyIdeas', 'modelSolution', 'solution', 'hints', 'misconceptionId', 'teacherSolution',
  'correctOption', 'whyWrong', 'targetMisconceptionId', // the Socratic follow-up's key
])

const scrub = (value: unknown, drop: ReadonlySet<string> = new Set()): unknown => {
  if (Array.isArray(value)) return value.map((v) => scrub(v, drop))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([k]) => !SECRET_KEYS.has(k) && !drop.has(k)).map(([k, v]) => [k, scrub(v, drop)]))
  }
  return value
}
/** A Socratic follow-up that was not answered right: its option labels include the correct one, so they stay out too. */
const UNEARNED_DROP: ReadonlySet<string> = new Set(['options'])

const isDismissal = (text: string, payload: unknown): boolean => {
  if ((payload as { dismissed?: unknown } | null)?.dismissed === true) return true
  try {
    return (JSON.parse(text) as { dismissed?: unknown } | null)?.dismissed === true
  } catch {
    return false
  }
}

/**
 * Which tool calls count as evidence: not from a mode the notebook skips, not errored, and a question only when
 * the student answered it and it was not dismissed. The rest never reach a note (their inputs hold unearned answer keys).
 */
function liveCalls(messages: readonly StoredMessage[], answers: readonly AnswerRow[]) {
  const results = new Map<string, { text: string; error: boolean; dismissed: boolean }>()
  for (const row of messages) {
    for (const b of row.content) {
      if (b.type !== 'tool_result') continue
      const text = resultText(b.content)
      const payload = (row.uiPayload as Record<string, unknown> | null)?.[b.tool_use_id]
      results.set(b.tool_use_id, { text, error: b.is_error === true, dismissed: isDismissal(text, payload) })
    }
  }
  const evidence = answers.filter((a) => !SKIPPED_MODES.has(a.mode))
  const answered = new Set(evidence.map((a) => a.toolUseId))
  const live = (row: StoredMessage, b: { id: string; name: string }): boolean => {
    if (SKIPPED_MODES.has(row.mode) || TEACHER_ONLY_TOOLS.has(b.name)) return false
    const result = results.get(b.id)
    if (result?.error || result?.dismissed) return false
    return !QUESTION_TOOLS.has(b.name) || answered.has(b.id)
  }
  return { results, evidence, live }
}

/** The node's slice of the transcript as plain lines, oldest first; when too long the oldest lines go. */
export function sliceForNode(messages: readonly StoredMessage[], allAnswers: readonly AnswerRow[], nodeId: NodeId): string[] {
  const { results, evidence: answers, live } = liveCalls(messages, allAnswers)
  const byCall = new Map<string, AnswerRow[]>()
  for (const a of answers.filter((x) => x.nodeId === nodeId)) byCall.set(a.toolUseId, [...(byCall.get(a.toolUseId) ?? []), a])
  const used = new Set<string>()
  const lines: string[] = []
  let active: string | null = null
  for (const row of messages) {
    if (SKIPPED_MODES.has(row.mode)) continue
    if (row.role === 'assistant') {
      const tags = row.content.flatMap((b) => (b.type === 'tool_use' && !TEACHER_ONLY_TOOLS.has(b.name) ? [tagOf(b.input)] : [])).filter((t): t is string => t !== null)
      if (tags.length > 0) active = tags[tags.length - 1]!
      const mine = row.content.filter((b) => b.type === 'tool_use' && tagOf(b.input) === nodeId && live(row, b))
      if (mine.length === 0) continue
      for (const b of row.content) {
        if (b.type === 'text' && b.text.trim() !== '') lines.push(`Tutor said: ${clip(b.text.trim(), 600)}`)
        if (b.type !== 'tool_use' || !mine.includes(b)) continue
        // A Socratic question answered wrong (or "I don't know") has earned no reveal: its result text carries the
        // picked misconception and why it is wrong, so only the answer line below describes it.
        const unearned = b.name === 'ask_socratic' && !(byCall.get(b.id) ?? []).some((x) => x.correct === true)
        lines.push(`Tutor called ${b.name}: ${clip(JSON.stringify(scrub(b.input, unearned ? UNEARNED_DROP : undefined)))}`)
        const result = results.get(b.id)
        if (result && !unearned) lines.push(`  result: ${clip(result.text)}`)
        for (const a of byCall.get(b.id) ?? []) {
          lines.push(`  ${answerLine(a)}`)
          used.add(a.id)
        }
      }
    } else if (row.role === 'user' && active === nodeId) {
      for (const b of row.content) if (b.type === 'text' && b.text.trim() !== '') lines.push(`Student wrote: "${clip(b.text.trim(), 600)}"`)
    }
  }
  for (const a of answers) if (a.nodeId === nodeId && !used.has(a.id)) lines.push(answerLine(a))
  let total = 0
  const kept: string[] = []
  for (const line of [...lines].reverse()) {
    total += line.length + 1
    if (total > MAX_SLICE_CHARS && kept.length > 0) break
    kept.unshift(line)
  }
  return kept
}

/** Evidence on the node: an answer, or a live tagged call (see `liveCalls`), from a mode that feeds the notebook. */
export function hasTaggedActivity(messages: readonly StoredMessage[], allAnswers: readonly AnswerRow[], nodeId: NodeId): boolean {
  const { evidence, live } = liveCalls(messages, allAnswers)
  return evidence.some((a) => a.nodeId === nodeId) || messages.some((m) => m.role === 'assistant' && m.content.some((b) => b.type === 'tool_use' && tagOf(b.input) === nodeId && live(m, b)))
}

export async function planNoteJobs(args: {
  store: DataStore
  session: Session
  roadmap: EffectiveRoadmap | null
  stateBefore: DerivedState
  stateAfter: DerivedState
  messages: readonly StoredMessage[]
  answers: readonly AnswerRow[]
}): Promise<NoteJob[]> {
  const { store, session, roadmap, stateBefore, stateAfter, messages, answers } = args
  if (session.kind !== 'student' || SKIPPED_MODES.has(session.mode) || !roadmap) return []

  const reasons = new Map<NodeId, NoteJob['reason']>()
  for (const [id, state] of Object.entries(stateAfter.nodeStates)) {
    if (state === 'consolidated' && stateBefore.nodeStates[id] !== 'consolidated') reasons.set(id, 'consolidated')
  }
  const left = stateBefore.currentNodeId
  if (left && stateAfter.currentNodeId !== left && !reasons.has(left)) reasons.set(left, 'left')

  const nodes = new Map(roadmap.nodes.map((n) => [n.id, n]))
  const wanted = [...reasons].filter(([id]) => nodes.has(id) && hasTaggedActivity(messages, answers, id))
  if (wanted.length === 0) return []

  const lecture = await store.getLecture(session.lectureId)
  if (!lecture) return []
  const notes = await store.listConceptNotes(lecture.courseId, session.userId)
  const knownSlugs = [...new Set([...roadmap.nodes.map((n) => n.id), ...notes.map((n) => n.slug)])]
  return wanted.map(([id, reason]) => ({
    courseId: lecture.courseId,
    studentId: session.userId,
    sessionId: session.id,
    lectureId: session.lectureId,
    slug: id,
    nodeTitle: nodes.get(id)!.title,
    nodeSummary: nodes.get(id)!.summary,
    state: stateAfter.nodeStates[id] ?? 'upcoming',
    reason,
    slice: sliceForNode(messages, answers, id),
    existing: notes.find((n) => n.slug === id) ?? null,
    knownSlugs,
    related: notes.filter((n) => n.slug !== id).map((n) => ({ slug: n.slug, title: n.title, definition: noteDefinition(n) })),
  }))
}
