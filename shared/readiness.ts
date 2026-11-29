/**
 * Class-level lecture readiness contract for `GET /api/lectures/:id/readiness`.
 * Strictly class-level only (issue #55): no student ids, student names, or per-student rows ever appear here.
 * Counts below `MIN_GROUP` (3 distinct students) are withheld (`null`, `hidden: true`), mirroring `shared/modes/socratic.ts`.
 */
import type { NodeId, NodeState } from './core'

export interface ReadinessNode {
  nodeId: NodeId
  title: string
  isKey: boolean
  /** true when fewer than MIN_GROUP distinct students have data on this lecture or concept. */
  hidden: boolean
  /** Distinct students in each state across the active roster; null when `hidden`. */
  counts: Record<NodeState, number> | null
  /** Total answers on this concept; null when `hidden` or fewer than MIN_GROUP distinct students answered this concept. */
  answered: number | null
  /** Correct answers on this concept; null when `hidden` or fewer than MIN_GROUP distinct students answered this concept. */
  correct: number | null
}

export interface ReadinessSummary {
  /** Distinct active students on this lecture; null when `hidden`. */
  students: number | null
  /** Distinct active students who have consolidated every key concept; null when `hidden`. */
  ready: number | null
}

export interface LectureReadiness {
  lectureId: string
  roadmapVersion: number
  scheduledAt: string | null
  /** true when fewer than MIN_GROUP distinct students are active on this lecture (summary and all nodes withheld). */
  hidden: boolean
  summary: ReadinessSummary
  nodes: ReadinessNode[]
}
