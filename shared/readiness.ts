/**
 * Class-level lecture readiness contract for `GET /api/lectures/:id/readiness`.
 * Strictly class-level only (issue #55): no student ids, student names, or per-student rows ever appear here.
 * Small-group and complement suppression (`MIN_GROUP = 3`, mirroring `server/socratic/report.ts`) withholds
 * any bucket or complement with 1 or 2 distinct students (`null`).
 */
import type { NodeId, NodeState } from './core'

export interface ReadinessNode {
  nodeId: NodeId
  title: string
  isKey: boolean
  /** true when both `counts` and `answered` are withheld (`counts === null && answered === null`). */
  hidden: boolean
  /**
   * Distinct students in each state across the active roster; null when the lecture cohort is below MIN_GROUP
   * or any non-zero state bucket has fewer than MIN_GROUP students (small-cell and complement suppression).
   */
  counts: Record<NodeState, number> | null
  /** Total answers on this concept; null when fewer than MIN_GROUP distinct students answered this concept. */
  answered: number | null
  /**
   * Correct answers on this concept; null when `answered` is null or when distinct students with a correct answer
   * or distinct students with an incorrect answer would fall in `{1, 2}` (small-cell and complement suppression).
   */
  correct: number | null
}

export interface ReadinessSummary {
  /** Distinct active students on this lecture; null when `hidden`. */
  students: number | null
  /**
   * Distinct active students who have consolidated every key concept; null when `hidden` or when either
   * `ready` or `students - ready` falls in `{1, 2}` (small-cell and complement suppression).
   */
  ready: number | null
}

/** Whose progress an overview counts; the two are never mixed. */
export const READINESS_COHORTS = ['students', 'simulated'] as const
export type ReadinessCohort = (typeof READINESS_COHORTS)[number]

export interface LectureReadiness {
  lectureId: string
  roadmapVersion: number
  scheduledAt: string | null
  /** true when fewer than MIN_GROUP distinct students are active on this lecture (summary and all nodes withheld). */
  hidden: boolean
  summary: ReadinessSummary
  nodes: ReadinessNode[]
  /** Whose data this is. 'simulated' = the demo lecture's simulated class (never real people, never mixed with real students). */
  cohort: ReadinessCohort
  /** true when this lecture also has a simulated demo class (the default view of the seeded demo lectures). */
  simulatedAvailable: boolean
  /** Simulated students in the class: 30 in the 'simulated' cohort (summary.students of them have started), 0 otherwise. */
  simulatedStudents: number
}
