/**
 * The process-wide `DataStore`: Postgres when `DATABASE_URL` is set, the in-memory store otherwise.
 * Postgres connects lazily (on the first query), so importing this never crashes CI or a dev box without a database.
 */
import '../env' // loads .env before DATABASE_URL is read
import { createMemoryStore } from './memory-store'
import { createPgDb, createPgStoreFromDb, type Db } from './pg-store'
import type { DataStore } from './ports'

let store: DataStore | null = null
let pg: { db: Db; close: () => Promise<void> } | null = null

export function getStore(): DataStore {
  if (store) return store
  const url = process.env.DATABASE_URL
  if (url) {
    pg = createPgDb(url)
    store = createPgStoreFromDb(pg.db)
  } else {
    store = createMemoryStore()
  }
  return store
}

/** The Drizzle handle, only when running on Postgres (for scripts; app code goes through `getStore()`). */
export function getDb(): Db | null {
  getStore()
  return pg?.db ?? null
}

/** Close the Postgres pool (scripts and graceful shutdown). */
export async function closeStore(): Promise<void> {
  await pg?.close()
  pg = null
  store = null
}
