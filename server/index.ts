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
import { accessFromEnv } from './access'
import { createApp } from './app'
import { getStore } from './db'
import { createSeededMemoryStore } from './db/seed'
import { env } from './env'
import { createExamExtractor } from './ingestion/exam-extract'
import { createIngestDocument } from './ingestion/ingest'
import { createNoteExtractor } from './knowledge/extract'
import type { QueuedModelFn } from './llm/client'
import { createModelClient } from './llm/profiles'

const log = (entry: Record<string, unknown>) => console.log(JSON.stringify({ ts: new Date().toISOString(), ...entry }))

let client: QueuedModelFn | null = null
const getClient = (): QueuedModelFn =>
  (client ??= createModelClient({ provider: env.llmProvider, model: env.llmModel, region: env.awsRegion, concurrency: env.bedrockConcurrency, maxQueue: env.modelQueueMax }))
const model: ModelFn = (req) => getClient()(req)
// Built at boot, not on the first turn: the wait queue (and so the 503 for a full queue) must exist from the start. A
// failure here must not stop health and static files from being served, so it is logged and retried on the first turn.
try {
  getClient()
} catch (err) {
  log({ event: 'model_client_init_failed', error: err instanceof Error ? err.message : String(err) })
}
// The note extractor runs behind the tutor, so it gets its own single slot: it never takes one of the tutor's.
let extractorClient: ModelFn | null = null
const extractorModel: ModelFn = (req) => (extractorClient ??= createModelClient({ provider: env.llmProvider, model: env.llmModel, region: env.awsRegion, concurrency: 1, pool: 'own' }))(req)

// Postgres when DATABASE_URL is set; otherwise the seeded in-memory demo, so `pnpm dev` needs no database.
const store = process.env.DATABASE_URL ? getStore() : await createSeededMemoryStore()
const app = createApp(
  {
    store,
    // Exam uploads are segmented by one call through the tutor's own `model` (the shared pool and wait queue).
    ingestDocument: createIngestDocument(store, undefined, createExamExtractor({ model, modelId: env.llmModel })),
    runTurn,
    turnDeps: { model, modelId: env.llmModel, modes: MODES, extractNotes: createNoteExtractor({ store, model: extractorModel, modelId: env.llmModel }) },
    info: { model: env.llmModel, provider: env.llmProvider },
  },
  accessFromEnv(() => client?.queueFull() ?? false),
)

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
