/**
 * Loads what the professor's Socratic report needs from the store, for the teacher routes.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * - One cohort at a time, never mixed (privacy: the simulated class is public and deterministic, so mixing would let
 *   it be subtracted out). 'students' = real students only, with the roster of the readiness overview (active on this
 *   lecture: overlay or answer). 'simulated' = the demo lecture's SIMULATED class (examples/demo-class.ts) only.
 *   Without a choice, the demo lecture shows the simulated class, every other lecture its students.
 * - Topics follow the published roadmap's order (else the order the professor's lessons were registered in).
 * - Suggestions cite slide excerpts from the lecture's documents, never past exams (as read_material does).
 */
import type { ReportCohort } from '../../shared/modes/socratic'
import { lecturerSignals } from '../report/lecturer-signals'
import type { DataStore } from '../db/ports'
import { loadPlan } from './authoring/store'
import { simulatedClassAnswers, SIMULATED_STUDENTS } from './examples/demo-class'
import { precalcDemoLessons } from './examples/precalc-demo'
import { DEMO_LECTURE_ID, foundationalLessons } from './foundational'
import { buildSocraticReport, type SocraticReport } from './report'
import { questionSuggestion, type QuestionSuggestion, type SlideExcerpt } from './suggestion'

/**
 * `visible`: in the public demo, the students this visitor may see (their own sandbox); the real-students cohort then
 * counts only them. Undefined = every student (no demo gate).
 */
export async function loadSocraticReport(store: DataStore, lectureId: string, requested?: ReportCohort, visible?: ReadonlySet<string>): Promise<SocraticReport | null> {
  await loadPlan(lectureId).catch((err: Error) => console.warn('lesson plan not loaded:', err.message))
  const lessons = foundationalLessons(lectureId)
  if (lessons.length === 0) return null
  // The simulated class was built for the hand-written demo questions: a professor's own plan replaces it.
  const handWritten = new Set(precalcDemoLessons.flatMap((l) => l.pool.map((q) => q.id)))
  const demoClassAvailable = lectureId === DEMO_LECTURE_ID && lessons.every((l) => l.pool.every((q) => handWritten.has(q.id)))
  const cohort: ReportCohort = demoClassAvailable ? (requested ?? 'simulated') : 'students'
  const roadmap = await store.getRoadmap(lectureId, 'published')
  const titled = new Map(lessons.map((l) => [l.conceptId, l.name]))
  const nodes = roadmap
    ? roadmap.nodes.filter((n) => titled.has(n.id)).map((n) => ({ id: n.id, title: n.title }))
    : lessons.map((l) => ({ id: l.conceptId, title: l.name }))
  const shared = { lectureId, nodes, lessons, cohort, demoClassAvailable }

  if (cohort === 'simulated') {
    return buildSocraticReport({ ...shared, answers: simulatedClassAnswers(lectureId, lessons), roster: SIMULATED_STUDENTS, simulatedStudents: SIMULATED_STUDENTS })
  }
  const [allUsers, allAnswers, allOverlays] = await Promise.all([store.listUsers(), store.listAnswersForLecture(lectureId), store.listOverlaysForLecture(lectureId)])
  const sees = (id: string) => !visible || visible.has(id)
  const users = allUsers.filter((u) => sees(u.id))
  const answers = allAnswers.filter((a) => sees(a.studentId))
  const overlays = allOverlays.filter((o) => sees(o.studentId))
  // Same roster as the readiness overview: students who worked on this lecture (a progress overlay or an answer).
  // There is no enrollment table, so activity on the teacher's lecture is the course boundary.
  const active = new Set([...overlays.map((o) => o.studentId), ...answers.map((a) => a.studentId)])
  const roster = users.filter((u) => u.role === 'student' && active.has(u.id))
  const report = buildSocraticReport({ ...shared, answers, roster: roster.length })
  // The tutor's flags and ask_check misconceptions, counted over the same visible, active students.
  const signalNodes = roadmap ? roadmap.nodes.map((n) => ({ id: n.id, title: n.title })) : nodes
  return { ...report, lecturerSignals: await lecturerSignals(store, lectureId, { nodes: signalNodes, students: roster, answers }) }
}

export async function loadQuestionSuggestion(
  store: DataStore,
  lectureId: string,
  questionId: string,
  cohort?: ReportCohort,
  visible?: ReadonlySet<string>,
): Promise<{ suggestion: QuestionSuggestion } | { error: 'not_found' | 'too_few_answers' }> {
  const report = await loadSocraticReport(store, lectureId, cohort, visible)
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
    `${lectureId}:${report.cohort}`,
    { topicTitle: topic?.title ?? lesson.name, keyConcept: lesson.keyConcept, stats, lesson, excerpts },
    async () => (await import('./llm')).suggestionLive,
  )
  return { suggestion }
}
