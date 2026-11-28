/**
 * Where lesson plans live: one JSON file per lecture in the upload store (S3 or the local volume), so they survive a
 * restart without a database change. The approved lessons are registered for the Socratic mode and its report.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/lesson-plan.md). Server-only: holds answer keys.
 */
import type { LessonPlan } from '../../../shared/modes/socratic-authoring'
import { createBlobStore, type BlobStore } from '../../ingestion/blob-store'
import { registerFoundational } from '../foundational'
import type { PrerequisiteLesson } from '../lesson'

export interface StoredPlan {
  draft: LessonPlan
  /** What students get; null until the first approval. */
  approved: PrerequisiteLesson[] | null
}

let blobs: BlobStore | null = null
const cache = new Map<string, StoredPlan | null>()

/** Replace the file store (tests); also forgets what was loaded. `null` restores the default. */
export function setPlanBlobs(store: BlobStore | null): void {
  blobs = store
  cache.clear()
}

const files = () => (blobs ??= createBlobStore())
const key = (lectureId: string) => `lesson-plans/${encodeURIComponent(lectureId)}.json`

/** "No such file". S3 answers AccessDenied for a missing key when the role may not list the bucket. */
function isMissing(err: unknown): boolean {
  const e = err as { code?: string; name?: string }
  return e.code === 'ENOENT' || e.name === 'NoSuchKey' || e.name === 'AccessDenied'
}

/**
 * The lecture's plan, loaded once; registers the approved lessons. Throws when the file store fails, so that a
 * failed read is never mistaken for "no plan yet" and overwritten.
 */
export async function loadPlan(lectureId: string): Promise<StoredPlan | null> {
  const hit = cache.get(lectureId)
  if (hit !== undefined) return hit
  let stored: StoredPlan | null = null
  try {
    stored = JSON.parse(new TextDecoder().decode(await files().get(key(lectureId)))) as StoredPlan
  } catch (err) {
    if (!isMissing(err)) throw err
  }
  // Another call may have loaded or saved while we were reading: theirs is newer.
  const raced = cache.get(lectureId)
  if (raced !== undefined) return raced
  cache.set(lectureId, stored)
  if (stored?.approved) registerFoundational(lectureId, stored.approved)
  return stored
}

export async function savePlan(lectureId: string, stored: StoredPlan): Promise<void> {
  await files().put(key(lectureId), new TextEncoder().encode(JSON.stringify(stored)))
  cache.set(lectureId, stored)
  if (stored.approved) registerFoundational(lectureId, stored.approved)
}
