/**
 * The student's Socratic state on one roadmap node, derived from stored answers only (never set by the model):
 * which foundational questions are done, the follow-up budget, engagement and the 1-10 difficulty target.
 * Used by the `ask_socratic` tool and the `<socratic_node>` context block (target and directive), both reading every
 * Socratic answer of the student on the node, so they agree. (The pressure policy gets only a session slice: see pressure.ts.)
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 */
import type { AnswerRow } from '../../../db/ports'
import { nextTargetDifficulty } from '../../../socratic/difficulty'
import { engagementFrom, type EngagementState } from '../../../socratic/engagement'
import type { Mcq, StudentContext } from '../../../socratic/followup'
import type { PrerequisiteLesson } from '../../../socratic/lesson'

/** Generated follow-ups allowed after one wrong foundational answer before the next foundational question. */
export const MAX_FOLLOWUPS = 3
/** Rejected follow-ups per turn before the model must serve the next foundational question instead. */
export const MAX_REGENERATIONS = 2

/** Turn-scoped scratch key: the diagnosis of the student's "Explain my thinking" (explain.ts), read by `ask_socratic`. */
export const EXPLANATION_SCRATCH = 'socratic:explanation'

/** What `ask_socratic`'s onAnswer stores in `answers.meta`. */
export interface SocraticAnswerMeta {
  source: 'foundational' | 'followup'
  questionId: string | null
  stem: string
  pickedLabel: string | null
  misconceptionId: string | null
  difficulty: number | null
}

export function socraticMeta(row: AnswerRow): SocraticAnswerMeta | null {
  const m = row.meta as Partial<SocraticAnswerMeta>
  return row.questionKind === 'ask_socratic' && (m.source === 'foundational' || m.source === 'followup') ? (m as SocraticAnswerMeta) : null
}

export interface SocraticNodeState {
  /** Socratic answers on this node, oldest first. */
  history: AnswerRow[]
  answeredFoundational: Set<string>
  /** The professor's next foundational question, in order; null when all are answered. */
  nextFoundational: Mcq | null
  /** Was the last Socratic answer on this node wrong (or "I don't know")? Follow-ups are only allowed then. */
  lastWrong: boolean
  /** Follow-ups answered since the last foundational question. */
  followUpsSinceFoundational: number
  /** The last foundational question answered on this node (what the follow-ups since then were about). */
  lastFoundational: Mcq | null
  engagement: EngagementState
  /** 1-10; starts at the node's first foundational question (reset per concept) and moves after every answer. */
  targetDifficulty: number
  /** The StudentContext the follow-up checks (server/socratic/followup.ts) expect. */
  student: StudentContext
}

export function socraticNodeState(lesson: PrerequisiteLesson, answers: readonly AnswerRow[]): SocraticNodeState {
  const history = answers.filter((a) => a.nodeId === lesson.conceptId && socraticMeta(a) !== null)
  const metas = history.map((a) => socraticMeta(a)!)

  const answeredFoundational = new Set(metas.filter((m) => m.source === 'foundational' && m.questionId).map((m) => m.questionId!))
  const nextFoundational = lesson.pool.find((q) => !answeredFoundational.has(q.id)) ?? null

  const last = history.at(-1)
  const lastWrong = last !== undefined && last.correct !== true
  let followUpsSinceFoundational = 0
  for (let i = metas.length - 1; i >= 0 && metas[i].source === 'followup'; i--) followUpsSinceFoundational++

  const lastFoundationalId = [...metas].reverse().find((m) => m.source === 'foundational')?.questionId ?? null
  const lastFoundational = lesson.pool.find((q) => q.id === lastFoundationalId) ?? null

  const outcomes = history.map((a) => a.correct === true)
  const engagement = engagementFrom(outcomes)
  let targetDifficulty = lesson.pool[0]?.intendedDifficulty ?? 5
  for (let i = 1; i <= outcomes.length; i++) targetDifficulty = nextTargetDifficulty(targetDifficulty, engagementFrom(outcomes.slice(0, i)))

  const lastMeta = last ? socraticMeta(last) : null
  const picked = lastWrong && lastMeta?.misconceptionId ? lesson.misconceptions.find((m) => m.id === lastMeta.misconceptionId) : undefined

  const student: StudentContext = {
    pickedMisconception: picked ? { id: picked.id, text: picked.text } : null,
    engagement: { zone: engagement.zone, level: engagement.level },
    targetDifficulty,
    recent: history.slice(-2).map((a) => {
      const m = socraticMeta(a)!
      return { question: m.stem, answer: a.dontKnow ? "I don't know" : (m.pickedLabel ?? ''), correct: a.correct === true }
    }),
  }

  return { history, answeredFoundational, nextFoundational, lastWrong, followUpsSinceFoundational, lastFoundational, engagement, targetDifficulty, student }
}

/** Questions already asked on this node, for the repeat check: foundational ones from the pool, follow-ups by stem. */
export function askedQuestions(lesson: PrerequisiteLesson, state: SocraticNodeState): Array<Pick<Mcq, 'stem' | 'options'>> {
  return state.history.map((a) => {
    const m = socraticMeta(a)!
    const q = m.source === 'foundational' ? lesson.pool.find((p) => p.id === m.questionId) : undefined
    return q ?? { stem: m.stem, options: [] }
  })
}
