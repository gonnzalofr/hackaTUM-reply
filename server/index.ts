/**
 * Server entry: API + (in production) the built SPA from dist/. OWNER: Teammate C.
 *   dev:  tsx watch server/index.ts   (Vite proxies /api here)
 *   prod: pnpm build && pnpm start    (one process serves everything)
 */
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { existsSync } from 'node:fs'
import { env } from './env'
import { createApp } from './app'
import { llmGrade } from './llm'

const log = (entry: Record<string, unknown>) => console.log(JSON.stringify({ ts: new Date().toISOString(), ...entry }))

const app = createApp({ demoMode: env.demoMode, model: env.model, grade: llmGrade, log })

if (existsSync('./dist/index.html')) {
  app.use('/*', serveStatic({ root: './dist' }))
  app.get('*', serveStatic({ path: './dist/index.html' }))
}

serve({ fetch: app.fetch, port: env.port }, (info) => {
  log({ event: 'listening', port: info.port, demoMode: env.demoMode, model: env.demoMode ? 'offline-heuristic' : env.model, region: env.awsRegion })
})
