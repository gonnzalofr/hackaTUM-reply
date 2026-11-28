/**
 * Shape of a pre-lecture lesson plan: the lecture, its prerequisite concepts, and per prerequisite
 * the key concept, known misconceptions and the professor-approved question pool (anchor + twins).
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * Server-only: misconception corrections, answer keys and explanations must never reach the client
 * until the student gets the question right (a wrong answer reveals nothing; see the Socratic spec).
 *
 * Local for now; to be aligned with src/types/knowledgeGraph.ts (owner A).
 */
import { graphFromEdges, type AnchorRef, type ConceptGraph } from './digression'
import type { KnownMisconception } from './explain'
import { mcqText, type Mcq } from './followup'

export interface PrerequisiteLesson {
  conceptId: string
  name: string
  /** The key concept in one or two sentences (what the student must understand). */
  keyConcept: string
  misconceptions: KnownMisconception[]
  /** Professor-approved questions, same for every student. pool[0] is the foundational (anchor) question. */
  pool: Mcq[]
}

export interface LecturePlan {
  lecture: { conceptId: string; name: string; summary: string }
  /** In the order students should go through them. */
  prerequisites: PrerequisiteLesson[]
  /** Concept-graph edges (prerequisite → lecture, and between prerequisites if any). */
  edges: Array<{ from: string; to: string }>
}

export function conceptGraphOf(plan: LecturePlan): ConceptGraph {
  return graphFromEdges(plan.edges)
}

/** The anchor reference the digression and follow-up checks measure against. */
export function anchorOf(lesson: PrerequisiteLesson): AnchorRef {
  const anchor = lesson.pool[0]
  return { conceptId: lesson.conceptId, text: mcqText(anchor), keyConcept: lesson.keyConcept }
}

export function knownMisconceptionIds(lesson: PrerequisiteLesson): Set<string> {
  return new Set(lesson.misconceptions.map((m) => m.id))
}
