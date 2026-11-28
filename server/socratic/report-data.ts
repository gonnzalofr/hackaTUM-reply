/**
 * Loads what the professor's Socratic report needs from the store, for the teacher routes.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * - The roster matches the readiness overview: students active on this lecture (overlay or answer), plus the
 *   simulated class on the demo lecture.
 * - Topics follow the published roadmap's order (else the order the professor's lessons were registered in).
 * - The demo lecture adds a SIMULATED class (examples/demo-class.ts), counted in `simulatedStudents` so the screen
 *   can label it; real students' answers come on top.
 * - Suggestions cite slide excerpts from the lecture's documents, never past exams (as read_material does).
 */
import type { DataStore } from '../db/ports'
import { simulatedClassAnswers, SIMULATED_STUDENTS } from './examples/demo-class'
import { DEMO_LECTURE_ID, foundationalLessons } from './foundational'
import { buildSocraticReport, type SocraticReport } from './report'
import { questionSuggestion, type QuestionSuggestion, type SlideExcerpt } from './suggestion'

export async function loadSocraticReport(store: DataStore, lectureId: string): Promise<SocraticReport | null> {
  const lessons = foundationalLessons(lectureId)
  if (lessons.length === 0) return null
  const [roadmap, users, answers, overlays] = await Promise.all([
    store.getRoadmap(lectureId, 'published'),
    store.listUsers(),
    store.listAnswersForLecture(lectureId),
    store.listOverlaysForLecture(lectureId),
  ])
  // Same roster as the readiness overview: students who worked on this lecture (a progress overlay or an answer).
  // There is no enrollment table, so activity on the teacher's lecture is the course boundary.
  const active = new Set([...overlays.map((o) => o.studentId), ...answers.map((a) => a.studentId)])
  const titled = new Map(lessons.map((l) => [l.conceptId, l.name]))
  const nodes = roadmap
    ? roadmap.nodes.filter((n) => titled.has(n.id)).map((n) => ({ id: n.id, title: n.title }))
    : lessons.map((l) => ({ id: l.conceptId, title: l.name }))
  const simulated = lectureId === DEMO_LECTURE_ID ? SIMULATED_STUDENTS : 0
  return buildSocraticReport({
    lectureId,
    nodes,
    lessons,
    answers: simulated ? [...simulatedClassAnswers(lectureId, lessons), ...answers] : answers,
    roster: users.filter((u) => u.role === 'student' && active.has(u.id)).length + simulated,
    simulatedStudents: simulated,
  })
}

export async function loadQuestionSuggestion(
  store: DataStore,
  lectureId: string,
  questionId: string,
): Promise<{ suggestion: QuestionSuggestion } | { error: 'not_found' | 'too_few_answers' }> {
  const report = await loadSocraticReport(store, lectureId)
  const stats = report?.questions.find((q) => q.questionId === questionId)
  const lesson = stats ? foundationalLessons(lectureId).find((l) => l.conceptId === stats.nodeId) : undefined
  if (!report || !stats || !lesson) return { error: 'not_found' }
  if (stats.hidden) return { error: 'too_few_answers' }

  const exams = new Set((await store.listDocuments(lectureId)).filter((d) => d.kind === 'exam').map((d) => d.id))
  const query = [lesson.name, stats.topMisconception?.belief ?? '', lesson.keyConcept].join(' ')
  const hits = (await store.searchChunks(lectureId, query, 8)).filter((h) => !exams.has(h.documentId)).slice(0, 3)
  const excerpts: SlideExcerpt[] = hits.map((h) => ({ filename: h.filename, page: h.pageNum, text: h.content }))
  const topic = report.topics.find((t) => t.nodeId === stats.nodeId)

  const suggestion = await questionSuggestion(
    lectureId,
    { topicTitle: topic?.title ?? lesson.name, keyConcept: lesson.keyConcept, stats, lesson, excerpts },
    async () => (await import('./llm')).suggestionLive,
  )
  return { suggestion }
}
