/**
 * The exam bank of a lecture: the questions of its `exam` documents (`documents.meta.questions`, written at upload).
 * Questions are taken verbatim from the teacher's past exams; no question is ever generated.
 * This schema is the source of truth for `documents.meta.questions` (the seed and the upload path write these fields).
 * `teacherSolution` and `hints` are server-only: they never reach the browser before the problem is concluded.
 */
import { z } from 'zod'
import type { LectureId } from '../../../../shared/core'
import type { DataStore } from '../../../db/ports'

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
