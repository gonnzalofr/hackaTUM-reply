/**
 * FROZEN registry (Step 0): every route module is mounted here, so no executor edits another's file.
 * `AppDeps` is what `createApp` receives: tests pass `createMemoryStore()` and a fake `runTurn`.
 */
import type { Hono } from 'hono'
import type { User } from '../../shared/core'
import type { Visitor } from '../access'
import type { RunTurn, RunTurnDeps } from '../agent/core/contracts'
import type { DataStore, IngestDocument } from '../db/ports'
import { healthRoutes } from './health'
import { sessionRoutes } from './sessions'
import { studentRoutes } from './student'
import { teacherRoutes } from './teacher'
import { photoRoutes } from './transcribe'

export interface AppDeps {
  store: DataStore
  runTurn: RunTurn
  /** Model, modes and clock handed to `runTurn`; `store` is shared. */
  turnDeps: Omit<RunTurnDeps, 'store'>
  /** Teacher upload: synchronous PDF/text ingestion (real in prod, a stub in tests). */
  ingestDocument: IngestDocument
  /** Reported by GET /api/health. */
  info: { model: string; provider: string }
}

/** Hono context typing: `user` is set by the auth middleware, `visitor` by the demo access gate (absent when the gate is off). */
export interface AppEnv {
  Variables: { user: User; visitor?: Visitor }
}

export type RouteFactory = (deps: AppDeps) => Hono<AppEnv>

export function mountRoutes(app: Hono<AppEnv>, deps: AppDeps): void {
  app.route('/api', healthRoutes(deps))
  app.route('/api', sessionRoutes(deps))
  app.route('/api', studentRoutes(deps))
  app.route('/api', teacherRoutes(deps))
  app.route('/api', photoRoutes(deps))
}
