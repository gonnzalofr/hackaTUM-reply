/**
 * The professor's foundational questions, per lecture and roadmap node. The Socratic mode serves them to every
 * student, in order, and only generates follow-ups after a wrong answer.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md). Server-only: holds answer keys.
 *
 * Today: an in-memory registry seeded with the demo lecture. Later: the teacher platform writes these
 * (AI drafts, professor approves) and this reads them from the store.
 */
import { precalcDemoLessons } from './examples/precalc-demo'
import type { PrerequisiteLesson } from './lesson'

const registry = new Map<string, Map<string, PrerequisiteLesson>>()

/** Register (or replace) a lecture's lessons; each lesson's `conceptId` is the roadmap node id. */
export function registerFoundational(lectureId: string, lessons: readonly PrerequisiteLesson[]): void {
  registry.set(lectureId, new Map(lessons.map((l) => [l.conceptId, l])))
}

/** The professor's lesson for a node, or null if the node has no foundational questions. */
export function foundationalFor(lectureId: string, nodeId: string): PrerequisiteLesson | null {
  return registry.get(lectureId)?.get(nodeId) ?? null
}

/** All of a lecture's lessons, in registration order (one per roadmap node). */
export function foundationalLessons(lectureId: string): PrerequisiteLesson[] {
  return [...(registry.get(lectureId)?.values() ?? [])]
}

/** The demo lecture seeded in server/db/seed.ts (SEED_IDS.lecture). */
export const DEMO_LECTURE_ID = 'lecture-precalc-1'
registerFoundational(DEMO_LECTURE_ID, precalcDemoLessons)
