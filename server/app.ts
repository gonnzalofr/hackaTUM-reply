/**
 * HTTP API (Hono). OWNER: Teammate C.
 * Exported without listening so tests can call app.request() directly.
 */
import { Hono } from 'hono'
import {
  AssessRequestSchema,
  type ApiError,
  type Health,
  type PublicQuestion,
} from '../src/types/contracts'
import { QUESTIONS, getQuestion } from '../src/mocks/questions'
import { PUBLIC_KNOWLEDGE_GRAPH } from '../src/mocks/graph'
import { assess, type AssessDeps } from './assess'

export { PUBLIC_KNOWLEDGE_GRAPH }

export const PUBLIC_QUESTIONS: PublicQuestion[] = QUESTIONS.map((q) => ({
  id: q.id,
  conceptId: q.conceptId,
  conceptName: q.conceptName,
  difficulty: q.difficulty,
  prompt: q.prompt,
  opening: q.opening,
  targetsMisconceptions: q.targetsMisconceptions,
  examples: q.examples,
  claims: q.keyClaims.map((c) => ({ id: c.id, label: c.label })),
}))

export function createApp(deps: AssessDeps) {
  const app = new Hono()

  app.get('/api/health', (c) => c.json<Health>({ ok: true, demoMode: deps.demoMode, model: deps.demoMode ? 'offline-heuristic' : deps.model }))

  app.get('/api/questions', (c) => c.json(PUBLIC_QUESTIONS))

  app.get('/api/graph', (c) => c.json(PUBLIC_KNOWLEDGE_GRAPH))

  app.post('/api/assess', async (c) => {
    const body = await c.req.json().catch(() => null)
    const parsed = AssessRequestSchema.safeParse(body)
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? 'Invalid request'
      return c.json<ApiError>({ code: 'VALIDATION', message }, 400)
    }
    const q = getQuestion(parsed.data.questionId)
    if (!q) return c.json<ApiError>({ code: 'NOT_FOUND', message: 'Unknown question' }, 404)
    try {
      return c.json(await assess(q, parsed.data, deps))
    } catch (err) {
      deps.log?.({ event: 'assess_crash', error: String(err) })
      return c.json<ApiError>({ code: 'UPSTREAM', message: 'Grading failed. Try again or switch to demo mode.' }, 500)
    }
  })

  return app
}
