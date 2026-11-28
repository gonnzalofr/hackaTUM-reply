/**
 * Server entry: API + (in production) the built SPA from dist/.
 *   dev:  tsx watch server/index.ts   (Vite proxies /api here)
 *   prod: pnpm build && pnpm start    (one process serves everything)
 * The store comes from `getStore()` (Postgres when DATABASE_URL is set, else the seeded in-memory demo), the turn from E2's `runTurn`.
 */
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { existsSync } from 'node:fs'
import type { ModelFn } from './agent/core/contracts'
import { MODES } from './agent/modes'
import { runTurn } from './agent/core/run-turn'
import { createApp } from './app'
import { getStore } from './db'
import { createSeededMemoryStore } from './db/seed'
import { env } from './env'
import { createIngestDocument } from './ingestion/ingest'
import { createModelClient } from './llm/profiles'

const log = (entry: Record<string, unknown>) => console.log(JSON.stringify({ ts: new Date().toISOString(), ...entry }))

// Built on first use so the server boots (health, static) before the model client (E2) exists.
let client: ModelFn | null = null
const model: ModelFn = (req) => (client ??= createModelClient({ provider: env.llmProvider, model: env.llmModel, region: env.awsRegion, concurrency: env.bedrockConcurrency }))(req)

// Postgres when DATABASE_URL is set; otherwise the seeded in-memory demo, so `pnpm dev` needs no database.
const store = process.env.DATABASE_URL ? getStore() : await createSeededMemoryStore()
const app = createApp({
  store,
  ingestDocument: createIngestDocument(store),
  runTurn,
  turnDeps: { model, modelId: env.llmModel, modes: MODES },
  info: { model: env.llmModel, provider: env.llmProvider },
})

if (existsSync('./dist/index.html')) {
  app.use('/*', serveStatic({ root: './dist' }))
  app.get('*', serveStatic({ path: './dist/index.html' }))
}

const server = serve({ fetch: app.fetch, port: env.port }, (info) => {
  log({ event: 'listening', port: info.port, model: env.llmModel, provider: env.llmProvider, region: env.awsRegion })
})

// Docker stop sends SIGTERM; open SSE streams would otherwise hold the process until the kill timeout.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    log({ event: 'shutdown', signal })
    server.close()
    setTimeout(() => process.exit(0), 2000).unref()
  })
}
