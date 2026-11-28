/** Shared shapes of the knowledge base: what the after-turn trigger hands the note extractor. */
import type { NodeId, NodeState } from '../../shared/core'
import type { ConceptNote } from '../db/ports'

export interface NoteJob {
  courseId: string
  studentId: string
  sessionId: string
  lectureId: string
  /** The roadmap node id; the note's slug. */
  slug: NodeId
  nodeTitle: string
  nodeSummary: string
  /** Derived state of the node when the job was cut. */
  state: NodeState
  /** Why the job exists: the node just became consolidated, or the position moved off it. */
  reason: 'consolidated' | 'left'
  /** The node's slice of the stored transcript, snapshotted as plain text lines (tagged calls and their results, the student's words, graded answers). */
  slice: string[]
  /** The student's note on this concept at snapshot time, if any. */
  existing: ConceptNote | null
  /** Slugs a note may link to: this lecture's roadmap node ids plus the student's existing notes in the course. */
  knownSlugs: string[]
  /** The student's other notes in this course, so the new body does not repeat them. */
  related: Array<{ slug: string; title: string; definition: string }>
}

export type NoteExtractor = (job: NoteJob) => Promise<void>
