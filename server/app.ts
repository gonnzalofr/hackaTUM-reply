/**
 * HTTP API (Hono). `createApp(deps)` is a DI factory exported without listening, so tests call `app.request()`
 * with `createMemoryStore()` and a fake `runTurn`. Routes are mounted through the frozen registry (routes/index.ts).
 * Every /api route needs the demo `X-User-Id` header except the health check and the persona list.
 */
import { Hono } from 'hono'
import { authMiddleware, userRoutes } from './auth'
import { mountRoutes, type AppDeps, type AppEnv } from './routes'

const PUBLIC_PATHS = new Set(['/api/health', '/api/users'])

export function createApp(deps: AppDeps): Hono<AppEnv> {
  const app = new Hono<AppEnv>()
  const auth = authMiddleware(deps.store)

  app.use('/api/*', (c, next) => (PUBLIC_PATHS.has(c.req.path) ? next() : auth(c, next)))
  app.route('/api', userRoutes(deps.store))
  mountRoutes(app, deps)

  // Unknown /api paths are JSON 404s (the SPA fallback added in index.ts must never answer them).
  app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404))
  app.onError((err, c) => {
    console.error(JSON.stringify({ ts: new Date().toISOString(), event: 'unhandled', path: c.req.path, error: err.message }))
    return c.json({ error: 'internal', message: 'Something went wrong.' }, 500)
  })
  return app
}
