/**
 * The professor's lesson plan API (teacher of the lecture only: answers hold the answer keys). Every call answers
 * `{ plan, blockers }`. Mounted by teacher.ts. OWNER: Socratic mode owner (docs/agent-harness/socratic/lesson-plan.md).
 *
 *   GET    /lectures/:id/lesson-plan
 *   POST   /lectures/:id/lesson-plan/suggest                       AI reads the material, proposes concepts
 *   PUT    /lectures/:id/lesson-plan/concepts                      choose or type 3–5 concepts
 *   POST   /lectures/:id/lesson-plan/questions                     write and check the missing questions
 *   POST   /lectures/:id/lesson-plan/concepts/:conceptId/questions the professor's own question
 *   PUT    /lectures/:id/lesson-plan/questions/:questionId         edit
 *   DELETE /lectures/:id/lesson-plan/questions/:questionId
 *   POST   /lectures/:id/lesson-plan/questions/:questionId/rewrite { instruction }
 *   POST   /lectures/:id/lesson-plan/questions/:questionId/confirm keep a flagged question
 *   POST   /lectures/:id/lesson-plan/approve                       students get it
 */
import { Hono, type Context } from 'hono'
import type { z } from 'zod'
import { ChooseConceptsSchema, RewriteQuestionSchema, TeacherQuestionSchema, type LessonPlan } from '../../shared/modes/socratic-authoring'
import { lectureAccess, requireTeacher } from '../auth'
import type { Lecture } from '../db/ports'
import { liveAuthoringAi, type AuthoringAi } from '../socratic/authoring/ai'
import * as plans from '../socratic/authoring/plan'
import { loadPlan, savePlan } from '../socratic/authoring/store'
import type { AppEnv, RouteFactory } from './index'

let ai: AuthoringAi = liveAuthoringAi
/** Replace the AI (tests); `null` restores the live one. */
export function setAuthoringAi(fake: AuthoringAi | null): void {
  ai = fake ?? liveAuthoringAi
}

/** One change at a time per lecture: a slow AI call must not be overwritten by a parallel edit, or the reverse. */
const busy = new Set<string>()

export const lessonPlanRoutes: RouteFactory = ({ store }) => {
  const app = new Hono<AppEnv>()
  app.use('/lectures/:id/lesson-plan', requireTeacher)
  app.use('/lectures/:id/lesson-plan/*', requireTeacher)

  const answer = (c: Context<AppEnv>, plan: LessonPlan) => c.json({ plan, blockers: plans.blockers(plan) })

  async function change<S extends z.ZodType>(
    c: Context<AppEnv>,
    schema: S | null,
    run: (args: { lecture: Lecture; plan: LessonPlan | null; body: z.infer<S> }) => Promise<{ plan: LessonPlan; approve?: boolean }>,
  ) {
    const access = await lectureAccess(store, c.get('user'), c.req.param('id')!)
    if (!access.ok) return c.json({ error: access.error }, access.status)
    let body: z.infer<S> | undefined
    if (schema) {
      const parsed = schema.safeParse(await c.req.json().catch(() => undefined))
      if (!parsed.success) return c.json({ error: 'invalid_input', message: parsed.error.issues[0]?.message, issues: parsed.error.issues }, 400)
      body = parsed.data
    }
    const id = access.lecture.id
    if (busy.has(id)) return c.json({ error: 'busy', message: 'The lesson plan is still being worked on.' }, 409)
    busy.add(id)
    try {
      const stored = await loadPlan(id)
      const out = await run({ lecture: access.lecture, plan: stored?.draft ?? null, body: body as z.infer<S> })
      const approved = out.approve ? plans.toLessons(out.plan) : (stored?.approved ?? null)
      // Publish before saving: if publishing fails, students keep the old questions with the old roadmap.
      if (out.approve) await plans.publishConcepts(store, out.plan)
      await savePlan(id, { draft: out.plan, approved })
      return answer(c, out.plan)
    } catch (err) {
      if (err instanceof plans.PlanError) return c.json({ error: 'lesson_plan', message: err.message }, err.status)
      console.error('lesson plan failed', (err as Error).message)
      return c.json({ error: 'ai_failed', message: 'The AI or the file store did not answer. Nothing was changed; try again.' }, 502)
    } finally {
      busy.delete(id)
    }
  }

  const existing = (plan: LessonPlan | null): LessonPlan => {
    if (!plan) throw new plans.PlanError(404, 'There is no lesson plan yet.')
    return plan
  }

  app.get('/lectures/:id/lesson-plan', async (c) => {
    const access = await lectureAccess(store, c.get('user'), c.req.param('id'))
    if (!access.ok) return c.json({ error: access.error }, access.status)
    const stored = await loadPlan(access.lecture.id)
    if (!stored) return c.json({ error: 'not_found', message: 'There is no lesson plan yet.' }, 404)
    return answer(c, stored.draft)
  })

  app.post('/lectures/:id/lesson-plan/suggest', (c) =>
    change(c, null, async ({ lecture, plan }) => ({ plan: await plans.suggestPlan(store, ai, lecture, plan) })),
  )

  app.put('/lectures/:id/lesson-plan/concepts', (c) =>
    change(c, ChooseConceptsSchema, async ({ lecture, plan, body }) => ({ plan: await plans.chooseConcepts(store, ai, lecture, plan, body) })),
  )

  app.post('/lectures/:id/lesson-plan/questions', (c) =>
    change(c, null, async ({ lecture, plan }) => ({ plan: await plans.writeQuestions(store, ai, lecture, existing(plan)) })),
  )

  app.post('/lectures/:id/lesson-plan/concepts/:conceptId/questions', (c) =>
    change(c, TeacherQuestionSchema, async ({ plan, body }) => ({
      plan: await plans.saveTeacherQuestion(ai, existing(plan), c.req.param('conceptId'), null, body),
    })),
  )

  app.put('/lectures/:id/lesson-plan/questions/:questionId', (c) =>
    change(c, TeacherQuestionSchema, async ({ plan, body }) => ({
      plan: await plans.saveTeacherQuestion(ai, existing(plan), null, c.req.param('questionId'), body),
    })),
  )

  app.delete('/lectures/:id/lesson-plan/questions/:questionId', (c) =>
    change(c, null, async ({ plan }) => ({ plan: plans.removeQuestion(existing(plan), c.req.param('questionId')) })),
  )

  app.post('/lectures/:id/lesson-plan/questions/:questionId/rewrite', (c) =>
    change(c, RewriteQuestionSchema, async ({ lecture, plan, body }) => ({
      plan: await plans.rewriteQuestion(store, ai, lecture, existing(plan), c.req.param('questionId'), body.instruction),
    })),
  )

  app.post('/lectures/:id/lesson-plan/questions/:questionId/confirm', (c) =>
    change(c, null, async ({ plan }) => ({ plan: plans.confirmQuestion(existing(plan), c.req.param('questionId')) })),
  )

  app.post('/lectures/:id/lesson-plan/approve', (c) =>
    change(c, null, async ({ plan }) => {
      const draft = existing(plan)
      const open = plans.blockers(draft)
      if (open.length) throw new plans.PlanError(409, open.join(' '))
      return { plan: { ...draft, approvedAt: new Date().toISOString(), dirty: false }, approve: true }
    }),
  )

  return app
}
