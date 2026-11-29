/**
 * Typed fetch helpers for the professor's lesson plan API (`server/routes/lesson-plan.ts`).
 * Kept separate from `src/lib/api.ts` to keep teacher authoring API calls modular and isolated.
 */
import type { ChooseConcepts, LessonPlanResponse, TeacherQuestion } from '@shared/modes/socratic-authoring'
import { ApiError, apiFetch } from '@/lib/api'

const base = (lectureId: string) => `/lectures/${encodeURIComponent(lectureId)}/lesson-plan`

/** Returns the current lesson plan draft and its approval blockers, or `null` when no draft exists yet (404). */
export async function getLessonPlan(lectureId: string, signal?: AbortSignal): Promise<LessonPlanResponse | null> {
  try {
    return await apiFetch<LessonPlanResponse>(base(lectureId), { signal })
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

/** POST /lesson-plan/suggest: AI reads the lecture's slides/textbook pages and proposes concepts. */
export const suggestLessonPlan = (lectureId: string) =>
  apiFetch<LessonPlanResponse>(`${base(lectureId)}/suggest`, { method: 'POST', body: {} })

/** PUT /lesson-plan/concepts: save 3–5 chosen or teacher-typed concepts in teaching order. */
export const chooseLessonPlanConcepts = (lectureId: string, body: ChooseConcepts) =>
  apiFetch<LessonPlanResponse>(`${base(lectureId)}/concepts`, { method: 'PUT', body })

/** POST /lesson-plan/questions: generate and blind-check questions for concepts without questions yet. */
export const generateLessonPlanQuestions = (lectureId: string) =>
  apiFetch<LessonPlanResponse>(`${base(lectureId)}/questions`, { method: 'POST', body: {} })

/** POST /lesson-plan/concepts/:conceptId/questions: add a professor-authored question to a concept. */
export const addLessonPlanQuestion = (lectureId: string, conceptId: string, body: TeacherQuestion) =>
  apiFetch<LessonPlanResponse>(`${base(lectureId)}/concepts/${encodeURIComponent(conceptId)}/questions`, {
    method: 'POST',
    body,
  })

/** PUT /lesson-plan/questions/:questionId: edit an existing question. */
export const updateLessonPlanQuestion = (lectureId: string, questionId: string, body: TeacherQuestion) =>
  apiFetch<LessonPlanResponse>(`${base(lectureId)}/questions/${encodeURIComponent(questionId)}`, {
    method: 'PUT',
    body,
  })

/** DELETE /lesson-plan/questions/:questionId: remove a question from the draft. */
export const deleteLessonPlanQuestion = (lectureId: string, questionId: string) =>
  apiFetch<LessonPlanResponse>(`${base(lectureId)}/questions/${encodeURIComponent(questionId)}`, {
    method: 'DELETE',
  })

/** POST /lesson-plan/questions/:questionId/rewrite: ask the AI to rewrite a question per instruction. */
export const rewriteLessonPlanQuestion = (lectureId: string, questionId: string, instruction: string) =>
  apiFetch<LessonPlanResponse>(`${base(lectureId)}/questions/${encodeURIComponent(questionId)}/rewrite`, {
    method: 'POST',
    body: { instruction },
  })

/** POST /lesson-plan/questions/:questionId/confirm: keep a solver-flagged question as written. */
export const confirmLessonPlanQuestion = (lectureId: string, questionId: string) =>
  apiFetch<LessonPlanResponse>(`${base(lectureId)}/questions/${encodeURIComponent(questionId)}/confirm`, {
    method: 'POST',
    body: {},
  })

/** POST /lesson-plan/approve: approve the lesson plan and publish its concepts and questions to students. */
export const approveLessonPlan = (lectureId: string) =>
  apiFetch<LessonPlanResponse>(`${base(lectureId)}/approve`, { method: 'POST', body: {} })
