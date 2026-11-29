/**
 * The exam bank of a lecture: the questions of its `exam` documents (`documents.meta.questions`, written at upload).
 * Questions are taken verbatim from the teacher's past exams; no question is ever generated.
 * This schema is the source of truth for `documents.meta.questions` (the seed and the upload path write these fields).
 * `teacherSolution` and `hints` are server-only: they never reach the browser before the problem is concluded.
 */
import { z } from 'zod'
import type { LectureId } from '../../../../shared/core'
import type { DataStore, StoredMessage } from '../../../db/ports'

export const ExamQuestionSchema = z.object({
  id: z.string().min(1),
  statement: z.string().min(1),
  topics: z.array(z.string()).optional(),
  points: z.number().optional(),
  source: z.string().optional(),
  teacherSolution: z.string().optional(),
  hints: z.array(z.string()).optional(),
})
export type ExamQuestion = z.infer<typeof ExamQuestionSchema>

export async function loadExamBank(store: DataStore, lectureId: LectureId): Promise<ExamQuestion[]> {
  const docs = (await store.listDocuments(lectureId)).filter((d) => d.kind === 'exam' && d.status === 'ready')
  const out: ExamQuestion[] = []
  for (const d of docs) {
    const raw = (d.meta as { questions?: unknown }).questions
    if (!Array.isArray(raw)) continue
    for (const q of raw) {
      const parsed = ExamQuestionSchema.safeParse(q)
      if (parsed.success && !out.some((o) => o.id === parsed.data.id)) out.push(parsed.data)
    }
  }
  return out
}

const STOP = new Set(['for', 'the', 'of', 'is', 'what', 'and', 'to', 'at', 'as', 'in', 'on', 'a', 'an', 'let', 'which', 'its', 'it', 'this', 'that', 'do', 'does', 'are', 'be', 'by', 'with', 'than', 'then', 'from'])

/** Words and numbers of a question, lower-cased, with LaTeX commands, `$` and punctuation gone. */
function contentTokens(text: string): string[] {
  return (text.toLowerCase().replace(/\\[a-z]+/g, ' ').match(/[a-z]+|\d+(?:\.\d+)?/g) ?? []).filter((t) => !STOP.has(t))
}


/**
 * Is `question` (a check-in or Socratic card) the same problem as `statement` (an exam question)? True when it has
 * enough content, at least 85% of its words appear in the statement and its set of numbers is EQUAL to the
 * statement's: the exam wording reused with the same numbers. Another interval, exponent or function (same idea,
 * other numbers) is not a match.
 */
export function sameProblem(question: string, statement: string): boolean {
  const q = contentTokens(question)
  if (q.length < 5) return false
  const s = contentTokens(statement)
  const words = new Set(s)
  const numbers = (tokens: string[]) => new Set(tokens.filter((t) => /^\d/.test(t)))
  const qn = numbers(q)
  const sn = numbers(s)
  if (qn.size !== sn.size || [...qn].some((t) => !sn.has(t))) return false
  return q.filter((t) => words.has(t)).length / q.length >= 0.85
}

/** Ids of tool calls whose result is an error: a call the tool refused never happened. */
function failedCallIds(messages: readonly StoredMessage[]): Set<string> {
  return new Set(messages.flatMap((row) => row.content.flatMap((b) => (b.type === 'tool_result' && b.is_error ? [b.tool_use_id] : []))))
}

/** The question texts of the cards (`ask_check`, `ask_socratic` follow-ups) a session has put in front of the student (refused ones were never shown). */
export function askedQuestionTexts(messages: readonly StoredMessage[]): string[] {
  const failed = failedCallIds(messages)
  const out: string[] = []
  for (const row of messages) {
    if (row.role !== 'assistant') continue
    for (const b of row.content) {
      const q = b.type === 'tool_use' && !failed.has(b.id) && (b.name === 'ask_check' || b.name === 'ask_socratic') ? (b.input as { question?: unknown } | null)?.question : undefined
      if (typeof q === 'string') out.push(q)
    }
  }
  return out
}

/** Bank questions the student has already met as a card in this session. */
export function seenBankIds(bank: readonly ExamQuestion[], messages: readonly StoredMessage[]): Set<string> {
  const asked = askedQuestionTexts(messages)
  return new Set(bank.filter((e) => asked.some((q) => sameProblem(q, e.statement))).map((e) => e.id))
}

/** Bank questions already posed as a problem in this session (a pose the tool refused does not count). */
export function practisedBankIds(messages: readonly StoredMessage[]): Set<string> {
  const failed = failedCallIds(messages)
  const out = new Set<string>()
  for (const row of messages) {
    if (row.role !== 'assistant') continue
    for (const b of row.content) {
      const id = b.type === 'tool_use' && !failed.has(b.id) && b.name === 'pose_exam_problem' ? (b.input as { examQuestionId?: unknown } | null)?.examQuestionId : undefined
      if (typeof id === 'string') out.add(id)
    }
  }
  return out
}
