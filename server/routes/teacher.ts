import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { NODE_STATES, type NodeState } from '../../shared/core'
import type { LectureReadiness, ReadinessNode } from '../../shared/readiness'
import { RoadmapEdgeSchema, RoadmapNodeSchema, type RoadmapEdge, type RoadmapNode } from '../../shared/roadmap'
import { readinessRoster, type Visitor } from '../access'
import { ExamQuestionSchema } from '../agent/modes/practice/exam-bank'
import { lectureAccess, requireTeacher } from '../auth'
import type { DocumentKind, DocumentRow } from '../db/ports'
import { MIN_GROUP } from '../socratic/report'
import { loadQuestionSuggestion, loadSocraticReport } from '../socratic/report-data'
import { loadPlan } from '../socratic/authoring/store'
import { onlyHandWrittenQuestions, SIMULATED_STUDENTS } from '../socratic/examples/demo-class'
import { SIMULATED_READINESS_LECTURES, simulatedReadiness } from '../socratic/examples/demo-readiness'
import { foundationalLessons } from '../socratic/foundational'
import { REPORT_COHORTS } from '../../shared/modes/socratic'
import type { AppEnv, RouteFactory } from './index'
import { lessonPlanRoutes } from './lesson-plan'

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
const DOCUMENT_KINDS = ['slides', 'textbook', 'exam'] as const satisfies readonly DocumentKind[]

/** A document as the teacher sees it: the blob key is internal. */
function publicDocument({ storageKey: _storageKey, ...rest }: DocumentRow) {
  return rest
}

const CohortSchema = z.enum(REPORT_COHORTS).optional()

/** The teacher's corrected exam bank for one document: every question valid, ids unique. */
const ReviewQuestionsSchema = z.object({
  questions: z.array(ExamQuestionSchema).max(200).refine((qs) => new Set(qs.map((q) => q.id)).size === qs.length, { message: 'question ids must be unique' }),
})

const PublishSchema = z
  .object({ nodes: z.array(RoadmapNodeSchema).min(1), edges: z.array(RoadmapEdgeSchema) })
  .optional()

/** Every edge points at two known, different nodes, node ids are unique and the prerequisite graph has no cycle. */
export function roadmapProblem(nodes: RoadmapNode[], edges: RoadmapEdge[]): string | null {
  const ids = new Set(nodes.map((n) => n.id))
  if (ids.size !== nodes.length) return 'duplicate node ids'
  for (const e of edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) return `edge ${e.from} -> ${e.to} names an unknown node`
    if (e.from === e.to) return `node ${e.from} requires itself`
  }
  const next = new Map<string, string[]>()
  for (const e of edges) next.set(e.from, [...(next.get(e.from) ?? []), e.to])
  const state = new Map<string, 1 | 2>() // 1 = on the current path, 2 = done
  const hasCycle = (id: string): boolean => {
    if (state.get(id) === 2) return false
    if (state.get(id) === 1) return true
    state.set(id, 1)
    for (const n of next.get(id) ?? []) if (hasCycle(n)) return true
    state.set(id, 2)
    return false
  }
  return nodes.some((n) => hasCycle(n.id)) ? 'the prerequisite graph has a cycle' : null
}

export const teacherRoutes: RouteFactory = (deps) => {
  const { store, ingestDocument } = deps
  const app = new Hono<AppEnv>()
  app.route('/', lessonPlanRoutes(deps))
  app.use('/lectures/:id/documents', requireTeacher)
  app.use('/lectures/:id/documents/*', requireTeacher)
  app.use('/lectures/:id/roadmap/publish', requireTeacher)
  app.use('/lectures/:id/readiness', requireTeacher)
  app.use('/lectures/:id/socratic-report', requireTeacher)
  app.use('/lectures/:id/socratic-report/*', requireTeacher)

  app.post('/lectures/:id/documents', bodyLimit({ maxSize: MAX_UPLOAD_BYTES + 1024 * 1024, onError: (c) => c.json({ error: 'too_large', message: 'The file is over 20 MB.' }, 413) }), async (c) => {
    const access = await lectureAccess(store, c.get('user'), c.req.param('id'))
    if (!access.ok) return c.json({ error: access.error }, access.status)
    const form = await c.req.parseBody().catch(() => null)
    const file = form?.file
    const kind = form?.kind
    if (!(file instanceof File)) return c.json({ error: 'invalid_input', message: 'multipart field "file" is required' }, 400)
    if (typeof kind !== 'string' || !(DOCUMENT_KINDS as readonly string[]).includes(kind)) {
      return c.json({ error: 'invalid_input', message: `"kind" must be one of ${DOCUMENT_KINDS.join(', ')}` }, 400)
    }
    if (file.size > MAX_UPLOAD_BYTES) return c.json({ error: 'too_large', message: 'The file is over 20 MB.' }, 413)
    // A rejected upload (scanned PDF, too large) rejects with an error that carries `status` 422/413 and a teacher-readable message.
    try {
      const { document, chunkCount } = await ingestDocument({
        lectureId: access.lecture.id,
        kind: kind as DocumentKind,
        filename: file.name,
        bytes: new Uint8Array(await file.arrayBuffer()),
      })
      return c.json({ document: publicDocument(document), chunkCount }, 201)
    } catch (err) {
      const status = (err as { status?: number }).status
      if (status === 413 || status === 422) return c.json({ error: status === 413 ? 'too_large' : 'unreadable', message: (err as Error).message }, status)
      throw err
    }
  })

  app.get('/lectures/:id/documents', async (c) => {
    const access = await lectureAccess(store, c.get('user'), c.req.param('id'))
    if (!access.ok) return c.json({ error: access.error }, access.status)
    return c.json({ documents: (await store.listDocuments(access.lecture.id)).map(publicDocument) })
  })

  // Review of the questions extracted from an exam upload (documents.meta.questions). Teacher only: the questions carry
  // the teacher's solutions, which a student must never receive before the problem is concluded.
  const examDocument = async (lectureId: string, documentId: string) => {
    const doc = await store.getDocument(documentId)
    return doc && doc.lectureId === lectureId && doc.kind === 'exam' ? doc : null
  }

  app.get('/lectures/:id/documents/:docId/questions', async (c) => {
    const access = await lectureAccess(store, c.get('user'), c.req.param('id'))
    if (!access.ok) return c.json({ error: access.error }, access.status)
    const doc = await examDocument(access.lecture.id, c.req.param('docId'))
    if (!doc) return c.json({ error: 'not_found', message: 'no exam document with this id in this lecture' }, 404)
    const { questions = [], extraction = null } = doc.meta as { questions?: unknown; extraction?: unknown }
    return c.json({ documentId: doc.id, questions, extraction })
  })

  // Replaces the whole list with the teacher's corrected one; the extraction status becomes `reviewed`.
  app.put('/lectures/:id/documents/:docId/questions', async (c) => {
    const access = await lectureAccess(store, c.get('user'), c.req.param('id'))
    if (!access.ok) return c.json({ error: access.error }, access.status)
    const doc = await examDocument(access.lecture.id, c.req.param('docId'))
    if (!doc) return c.json({ error: 'not_found', message: 'no exam document with this id in this lecture' }, 404)
    const parsed = ReviewQuestionsSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) return c.json({ error: 'invalid_input', issues: parsed.error.issues }, 400)
    const meta = { ...doc.meta, questions: parsed.data.questions, extraction: { status: 'reviewed', at: new Date().toISOString() } }
    const updated = await store.updateDocumentMeta(doc.id, meta)
    if (!updated) return c.json({ error: 'not_found' }, 404)
    return c.json({ documentId: doc.id, questions: parsed.data.questions, extraction: meta.extraction })
  })

  // Publishes the draft, or the teacher's edited nodes/edges (isKey flags, titles) when the body carries them.
  app.post('/lectures/:id/roadmap/publish', async (c) => {
    const access = await lectureAccess(store, c.get('user'), c.req.param('id'))
    if (!access.ok) return c.json({ error: access.error }, access.status)
    const body = await c.req.json().catch(() => undefined)
    const parsed = PublishSchema.safeParse(body)
    if (!parsed.success) return c.json({ error: 'invalid_input', issues: parsed.error.issues }, 400)
    const edit = parsed.data
    const source = edit ?? (await store.getRoadmap(access.lecture.id, 'draft'))
    if (!source) return c.json({ error: 'no_draft', message: 'there is no draft roadmap to publish' }, 409)
    const problem = roadmapProblem(source.nodes, source.edges)
    if (problem) return c.json({ error: 'invalid_input', message: problem }, 400)
    return c.json({ roadmap: await store.publishRoadmap(access.lecture.id, edit) })
  })

  // Class-level readiness overview (issue #55): strictly class-level only, never per student (no student ids, names,
  // or per-student rows). The roster is the visible students who worked on this lecture (a saved progress overlay or
  // an answer): there is no enrollment table, so activity on the teacher's lecture is the course boundary. Mirrors
  // `/socratic-report`'s small-group and complement suppression (`MIN_GROUP = 3`, `c === 0 || c >= MIN_GROUP`):
  // overlay state counts and answer counts are gated independently, and any count or complement in `{1, 2}` is `null`.
  app.get('/lectures/:id/readiness', async (c) => {
    const access = await lectureAccess(store, c.get('user'), c.req.param('id'))
    if (!access.ok) return c.json({ error: access.error }, access.status)
    const lectureId = access.lecture.id
    const requested = CohortSchema.safeParse(c.req.query('cohort'))
    if (!requested.success) return c.json({ error: 'invalid_input', message: `"cohort" must be one of ${REPORT_COHORTS.join(', ')}` }, 400)
    const [roadmap, users, allOverlays, allAnswers] = await Promise.all([
      store.getRoadmap(lectureId, 'published'),
      store.listUsers(),
      store.listOverlaysForLecture(lectureId),
      store.listAnswersForLecture(lectureId),
    ])
    if (!roadmap) return c.json({ error: 'not_found', message: 'no published roadmap yet' }, 404)

    // Like the Socratic report: the seeded demo lectures show a labelled SIMULATED class by default, never mixed with
    // real students (`?cohort=students` shows the real ones, always under MIN_GROUP). Real students are never relaxed.
    // The report loads the teacher's plan before it decides this, so readiness does too: the two must agree.
    await loadPlan(lectureId).catch((err: Error) => console.warn('lesson plan not loaded:', err.message))
    const simulatedAvailable = SIMULATED_READINESS_LECTURES.has(lectureId) && onlyHandWrittenQuestions(foundationalLessons(lectureId))
    const cohort = simulatedAvailable ? (requested.data ?? 'simulated') : 'students'
    const simulated = cohort === 'simulated'
    const minGroup = simulated ? 1 : MIN_GROUP

    let roster: Array<{ id: string }>
    let overlayOf: Map<string, { nodeStates: Record<string, NodeState> }>
    let answers: typeof allAnswers
    if (simulated) {
      const sim = simulatedReadiness(lectureId, roadmap.nodes.map((n) => n.id))
      roster = sim.studentIds.map((id) => ({ id }))
      overlayOf = new Map([...sim.nodeStates].map(([id, nodeStates]) => [id, { nodeStates }]))
      answers = sim.answers
    } else {
      const visible = readinessRoster(users, c.get('visitor'))
      // The store returns every student's rows; only the visible students' count (in the public demo, other visitors' sandboxes are not ours).
      const visibleIds = new Set(visible.map((u) => u.id))
      const overlays = allOverlays.filter((o) => visibleIds.has(o.studentId))
      answers = allAnswers.filter((a) => visibleIds.has(a.studentId))
      overlayOf = new Map(overlays.map((o) => [o.studentId, o.overlay]))
      const active = new Set([...overlays.map((o) => o.studentId), ...answers.map((a) => a.studentId)])
      roster = visible.filter((u) => active.has(u.id))
    }
    const keyNodes = roadmap.nodes.filter((n) => n.isKey)
    const stateOf = (studentId: string, nodeId: string): NodeState => overlayOf.get(studentId)?.nodeStates[nodeId] ?? 'upcoming'
    const isSafeBucket = (count: number) => count === 0 || count >= minGroup

    const lectureHidden = roster.length < minGroup
    const readyCount =
      keyNodes.length > 0 ? roster.filter((u) => keyNodes.every((n) => stateOf(u.id, n.id) === 'consolidated')).length : 0
    const showReady = !lectureHidden && isSafeBucket(readyCount) && isSafeBucket(roster.length - readyCount)

    const nodes: ReadinessNode[] = roadmap.nodes.map((n) => {
      // Overlay state counts and answer counts are gated independently so neither leaks small cells of the other.
      let counts: Record<NodeState, number> | null = null
      if (!lectureHidden) {
        const rawCounts = Object.fromEntries(NODE_STATES.map((s) => [s, 0])) as Record<NodeState, number>
        for (const u of roster) rawCounts[stateOf(u.id, n.id)]++
        if (NODE_STATES.every((s) => isSafeBucket(rawCounts[s]))) counts = rawCounts
      }

      const mine = answers.filter((a) => a.nodeId === n.id)
      const answeredStudents = new Set(mine.map((a) => a.studentId))
      const showAnswers = !lectureHidden && answeredStudents.size >= minGroup
      const studentsCorrect = new Set(mine.filter((a) => a.correct === true).map((a) => a.studentId)).size
      const studentsNotCorrect = new Set(mine.filter((a) => a.correct !== true).map((a) => a.studentId)).size
      const showCorrect = showAnswers && isSafeBucket(studentsCorrect) && isSafeBucket(studentsNotCorrect)

      const answered = showAnswers ? mine.length : null
      const correct = showCorrect ? mine.filter((a) => a.correct === true).length : null
      return {
        nodeId: n.id,
        title: n.title,
        isKey: n.isKey,
        hidden: counts === null && answered === null,
        counts,
        answered,
        correct,
      }
    })

    const body: LectureReadiness = {
      lectureId,
      roadmapVersion: roadmap.version,
      scheduledAt: access.lecture.scheduledAt,
      hidden: lectureHidden,
      summary: lectureHidden ? { students: null, ready: null } : { students: roster.length, ready: showReady ? readyCount : null },
      nodes,
      cohort,
      simulatedAvailable,
      simulatedStudents: simulated ? SIMULATED_STUDENTS : 0,
    }
    return c.json(body)
  })

  // In the public demo a teacher sees only the visitor's own students (readinessRoster); without the gate, everyone.
  const visibleIds = async (c: { get: (k: 'visitor') => Visitor | undefined }): Promise<ReadonlySet<string> | undefined> => {
    const visitor = c.get('visitor')
    return visitor ? new Set(readinessRoster(await store.listUsers(), visitor).map((u) => u.id)) : undefined
  }

  // The professor's Socratic report: class-level only (never which student picked what), see server/socratic/report.ts.
  app.get('/lectures/:id/socratic-report', async (c) => {
    const access = await lectureAccess(store, c.get('user'), c.req.param('id'))
    if (!access.ok) return c.json({ error: access.error }, access.status)
    const cohort = CohortSchema.safeParse(c.req.query('cohort'))
    if (!cohort.success) return c.json({ error: 'invalid_input', message: `"cohort" must be one of ${REPORT_COHORTS.join(', ')}` }, 400)
    const report = await loadSocraticReport(store, access.lecture.id, cohort.data, await visibleIds(c))
    return c.json(report)
  })

  // AI suggestion (code-ranked inputs, AI-written advice, template fallback) for one foundational question.
  app.post('/lectures/:id/socratic-report/questions/:questionId/suggestion', async (c) => {
    const access = await lectureAccess(store, c.get('user'), c.req.param('id'))
    if (!access.ok) return c.json({ error: access.error }, access.status)
    const cohort = CohortSchema.safeParse(c.req.query('cohort'))
    if (!cohort.success) return c.json({ error: 'invalid_input', message: `"cohort" must be one of ${REPORT_COHORTS.join(', ')}` }, 400)
    const out = await loadQuestionSuggestion(store, access.lecture.id, c.req.param('questionId'), cohort.data, await visibleIds(c))
    if ('error' in out) return c.json({ error: out.error }, out.error === 'not_found' ? 404 : 409)
    return c.json(out.suggestion)
  })

  return app
}
