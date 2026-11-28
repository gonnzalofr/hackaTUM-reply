import { Hono } from 'hono'
import type { AppEnv, RouteFactory } from './index'

/** `GET /api/health` -> `{ ok, model, provider, db }`; 503 when the store does not answer (the compose healthcheck reads it). */
export const healthRoutes: RouteFactory = (deps) => {
  const app = new Hono<AppEnv>()
  app.get('/health', async (c) => {
    const db = await deps.store.listUsers().then(
      () => true,
      () => false,
    )
    return c.json({ ok: db, ...deps.info, db }, db ? 200 : 503)
  })
  return app
}
