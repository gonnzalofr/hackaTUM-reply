/**
 * HTTP API (Hono). `createApp(deps)` is a DI factory exported without listening, so tests call `app.request()`
 * with `createMemoryStore()` and a fake `runTurn`. Routes are mounted through the frozen registry (routes/index.ts).
 * Every /api route needs the demo `X-User-Id` header except the health check and the persona list. When `access.demoCode`
 * is set (the public demo) every route but the health check and /api/demo/* also needs the signed access cookie
 * (server/access.ts); with it unset the gate is off and nothing below changes behaviour.
 */
import { Hono } from 'hono'
import { createAccess, type AccessOptions } from './access'
import { authMiddleware, userRoutes } from './auth'
import { mountRoutes, type AppDeps, type AppEnv } from './routes'

/** Reachable without the access cookie (and without a user). */
const isOpen = (path: string) => path === '/api/health' || path.startsWith('/api/demo/')

export function createApp(deps: AppDeps, accessOptions: AccessOptions = { demoCode: '' }): Hono<AppEnv> {
  const app = new Hono<AppEnv>()
  const access = createAccess(deps.store, accessOptions)
  const auth = authMiddleware(deps.store, access)

  app.use('/api/*', (c, next) => (isOpen(c.req.path) ? next() : access.guard(c, next)))
  app.use('/api/*', (c, next) => (isOpen(c.req.path) || c.req.path === '/api/users' ? next() : auth(c, next)))
  app.route('/api', access.routes)
  app.route('/api', userRoutes(deps.store))
  // Ahead of the route modules, after auth: demo tier cannot write as the teacher, turns are rate limited.
  app.post('/api/lectures/:id/documents', access.requireTeacherWrite, access.uploadGuard)
  app.put('/api/lectures/:id/documents/:docId/questions', access.requireTeacherWrite)
  app.post('/api/lectures/:id/roadmap/publish', access.requireTeacherWrite)
  app.post('/api/sessions', access.requireTeacherWrite)
  // Every change to a lesson plan: it spends model calls and there is one draft per lecture, shared by all visitors.
  app.on(['POST', 'PUT', 'DELETE'], ['/api/lectures/:id/lesson-plan', '/api/lectures/:id/lesson-plan/*'], access.requireTeacherWrite)
  app.get('/api/sessions/:id', access.guardSessionRead)
  app.post('/api/sessions/:id/turn', access.turnGuard)
  // The photo transcription is one model call: the same queue pressure and turn limits as a turn.
  app.post('/api/sessions/:id/transcribe', access.turnGuard)
  // The Socratic report's suggestion is one live model call: the same queue pressure and limits as a turn.
  app.post('/api/lectures/:id/socratic-report/questions/:questionId/suggestion', access.suggestionGuard)
  mountRoutes(app, deps)

  // Unknown /api paths are JSON 404s (the SPA fallback added in index.ts must never answer them).
  app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404))
  app.onError((err, c) => {
    console.error(JSON.stringify({ ts: new Date().toISOString(), event: 'unhandled', path: c.req.path, error: err.message }))
    return c.json({ error: 'internal', message: 'Something went wrong.' }, 500)
  })
  return app
}
