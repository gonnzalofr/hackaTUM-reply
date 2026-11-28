/**
 * FROZEN CONTRACT (Step 0): the data port. The agent core, the API and the modes program only against
 * `DataStore`; pg-store.ts (Postgres, Drizzle) and memory-store.ts (tests, CI has no Postgres) implement it.
 * A missing method goes to the core owner; do not reach for Drizzle outside server/db/.
 * All methods are async so both implementations share one signature. Timestamps are ISO strings.
 */
import type { ContentBlockParam } from '@anthropic-ai/sdk/resources/messages'
import type {
  CourseId,
  LectureId,
  MessageId,
  ModeId,
  NodeId,
  Session,
  SessionId,
  SessionKind,
  ToolUseId,
  User,
  UserId,
} from '../../shared/core'
import type { Roadmap, RoadmapEdge, RoadmapNode, StudentOverlay } from '../../shared/roadmap'

// --- row shapes ------------------------------------------------------------------
export interface Course {
  id: CourseId
  teacherId: UserId
  title: string
  subjectType: string
  createdAt: string
}

export interface Lecture {
  id: LectureId
  courseId: CourseId
  title: string
  scheduledAt: string | null
  orderIndex: number
  meta: Record<string, unknown>
}

export type DocumentKind = 'slides' | 'textbook' | 'exam'
export type DocumentStatus = 'processing' | 'ready' | 'failed'

export interface DocumentRow {
  id: string
  lectureId: LectureId
  kind: DocumentKind
  filename: string
  storageKey: string
  status: DocumentStatus
  /** `exam` documents: `{ questions: [{ id, statement, ... }] }`. */
  meta: Record<string, unknown>
  createdAt: string
}

export interface NewChunk {
  chunkIndex: number
  pageNum: number | null
  content: string
}

export interface ChunkRow extends NewChunk {
  id: string
  documentId: string
  lectureId: LectureId
}

export interface ChunkHit extends ChunkRow {
  filename: string
  /** Ranking score, higher is better. */
  rank: number
}

/** `note`: the turn's state notes, stored where first sent and never shown to the student (decision A2). */
export type MessageRole = 'user' | 'assistant' | 'marker' | 'note'
export type MessageStatus = 'ok' | 'partial' | 'error'

/** One transcript message. `content` is the exact Anthropic content-block array sent to / received from the model. */
export interface StoredMessage {
  id: MessageId
  sessionId: SessionId
  /** 1-based, gapless per session, assigned by the store on append. */
  seq: number
  role: MessageRole
  /** Mode active when the message was written. */
  mode: ModeId
  modelId: string | null
  content: ContentBlockParam[]
  /**
   * Public payloads keyed by tool_use id; never answer keys before they are earned.
   * Assistant messages: the card's `ui`. User tool_result messages written by `saveAnswerWithResult`:
   * `{ [toolUseId]: { answer: AnswerPayload, grade?: AskCheckGrade, dismissed?: true } }` (safe: written only after the learner answered).
   */
  uiPayload: Record<ToolUseId, unknown> | null
  status: MessageStatus
  createdAt: string
}

export type NewMessage = Omit<StoredMessage, 'id' | 'seq' | 'createdAt'>

export type QuestionKind = 'ask_check' | 'ask_socratic'

export interface AnswerRow {
  id: string
  sessionId: SessionId
  studentId: UserId
  lectureId: LectureId
  nodeId: NodeId | null
  toolUseId: ToolUseId
  mode: ModeId
  questionKind: QuestionKind
  /** null when not machine-graded (free recall). */
  correct: boolean | null
  /** 0-100; null on dontKnow. */
  confidence: number | null
  dontKnow: boolean
  studentText: string | null
  meta: Record<string, unknown>
  createdAt: string
}

export type NewAnswer = Omit<AnswerRow, 'id' | 'createdAt'>

export interface ConceptNote {
  id: string
  courseId: CourseId
  studentId: UserId
  slug: string
  title: string
  aliases: string[]
  parentSlug: string | null
  requires: string[]
  contrastsWith: string[]
  exerciseTypes: string[]
  markdown: string
  status: string
  meta: Record<string, unknown>
  updatedAt: string
}

export type NewConceptNote = Omit<ConceptNote, 'id' | 'updatedAt'>

export interface TurnLog {
  id: string
  sessionId: SessionId
  userId: UserId
  mode: ModeId
  conceptId: NodeId | null
  modelId: string
  toolCalls: unknown[]
  toolErrors: unknown[]
  guardBlocks: unknown[]
  visualIds: string[]
  /** The pressure directive applied this turn, when any. */
  pressure: Record<string, unknown> | null
  inputTokens: number
  cachedTokens: number
  outputTokens: number
  latencyMs: number
  status: 'ok' | 'error' | 'blocked'
  createdAt: string
}

export type NewTurnLog = Omit<TurnLog, 'id' | 'createdAt'>

// --- the port ----------------------------------------------------------------------
export interface GetOrCreateSessionInput {
  userId: UserId
  lectureId: LectureId
  kind: SessionKind
  /** Initial mode when the session is created; ignored when it already exists. */
  mode: ModeId
  /** The immutable session anchor (messages[0]); appended atomically only when the session is newly created. Its `sessionId` is ignored: the store sets the new id. */
  initialMessage?: NewMessage
}

/** Synchronous ingestion of one uploaded file (E1 implements it in server/ingestion/ingest.ts). */
export interface IngestDocumentInput {
  lectureId: LectureId
  kind: DocumentRow['kind']
  filename: string
  bytes: Uint8Array
}
export type IngestDocument = (input: IngestDocumentInput) => Promise<{ document: DocumentRow; chunkCount: number }>

export interface DataStore {
  // users, courses, lectures
  getUser(id: UserId): Promise<User | null>
  listUsers(): Promise<User[]>
  /** Insert, or update the row with the same id (demo access: per-visitor sandbox students, provisioned lazily). */
  upsertUser(user: User): Promise<void>
  listCourses(userId: UserId): Promise<Course[]>
  getCourse(id: CourseId): Promise<Course | null>
  listLectures(courseId: CourseId): Promise<Lecture[]>
  getLecture(id: LectureId): Promise<Lecture | null>

  // documents and retrieval
  createDocument(input: Omit<DocumentRow, 'id' | 'createdAt'>): Promise<DocumentRow>
  getDocument(id: string): Promise<DocumentRow | null>
  listDocuments(lectureId: LectureId): Promise<DocumentRow[]>
  /** Replaces `documents.meta` (exam review writes the teacher's corrected questions here); null when the document does not exist. */
  updateDocumentMeta(id: string, meta: Record<string, unknown>): Promise<DocumentRow | null>
  /** Replaces all chunks of the document. */
  insertChunks(documentId: string, lectureId: LectureId, chunks: NewChunk[]): Promise<void>
  /** Full-text search over the lecture's chunks, best first; falls back to substring match when FTS finds nothing. */
  searchChunks(lectureId: LectureId, query: string, limit: number): Promise<ChunkHit[]>

  // roadmaps
  /** The roadmap of the given status, or null. Students read `published`; the teacher-roadmap mode reads `draft`. */
  getRoadmap(lectureId: LectureId, status: Roadmap['status']): Promise<Roadmap | null>
  /** Create or replace the draft (version +1 on replace). */
  saveDraftRoadmap(lectureId: LectureId, nodes: RoadmapNode[], edges: RoadmapEdge[]): Promise<Roadmap>
  /** Copy the draft (optionally replaced by the teacher's edits) to `published`. */
  publishRoadmap(lectureId: LectureId, edit?: { nodes: RoadmapNode[]; edges: RoadmapEdge[] }): Promise<Roadmap>
  getStudentOverlay(studentId: UserId, lectureId: LectureId): Promise<StudentOverlay>
  saveStudentOverlay(studentId: UserId, lectureId: LectureId, overlay: StudentOverlay): Promise<void>
  /** Every student's overlay for a lecture (teacher readiness overview). */
  listOverlaysForLecture(lectureId: LectureId): Promise<Array<{ studentId: UserId; overlay: StudentOverlay }>>

  // sessions
  /** Idempotent: returns the existing session for (user, lecture, kind) or creates it. */
  getOrCreateSession(input: GetOrCreateSessionInput): Promise<Session>
  getSession(id: SessionId): Promise<Session | null>
  /** Every student session of a lecture (teacher report: the lecturer flags live in their transcripts). */
  listSessionsForLecture(lectureId: LectureId): Promise<Session[]>
  updateSession(id: SessionId, patch: { mode?: ModeId; currentNodeId?: NodeId | null }): Promise<Session>
  /**
   * Atomically take the turn lock. False when another turn holds it and it is younger than `ttlMs`.
   * `token` (a per-turn id) is stored with the lock so a turn that outlived the TTL cannot release the lock of the
   * turn that took over after it. A call with the token that already holds the lock renews it (restarts the TTL).
   */
  tryLockSession(id: SessionId, ttlMs: number, token?: string): Promise<boolean>
  /** Release the lock. With a `token`, only when the stored token matches (no-op otherwise); without one, always. */
  unlockSession(id: SessionId, token?: string): Promise<void>

  // transcript
  /** Appends at seq = last + 1 and returns the stored row. */
  appendMessage(sessionId: SessionId, message: NewMessage): Promise<StoredMessage>
  /** Replace the content/uiPayload/status of an existing message (partial turn progress). */
  updateMessage(id: MessageId, patch: Partial<Pick<StoredMessage, 'content' | 'uiPayload' | 'status'>>): Promise<StoredMessage>
  /** All messages of the session, ascending by seq. */
  listMessages(sessionId: SessionId): Promise<StoredMessage[]>
  /**
   * ONE atomic write: the graded answer row AND the user `tool_result` message that carries it.
   * Both or neither, so `answers` never drifts from `session_messages`.
   */
  saveAnswerWithResult(answer: NewAnswer, resultMessage: NewMessage): Promise<{ answer: AnswerRow; message: StoredMessage }>

  // learning signal
  /** Answers of one student, oldest first, optionally narrowed to a session or a node. */
  listAnswers(filter: { studentId: UserId; lectureId: LectureId; sessionId?: SessionId; nodeId?: NodeId }): Promise<AnswerRow[]>
  /** All students' answers for a lecture (teacher readiness overview). */
  listAnswersForLecture(lectureId: LectureId): Promise<AnswerRow[]>

  // concept notes
  listConceptNotes(courseId: CourseId, studentId: UserId): Promise<ConceptNote[]>
  /** Insert, or update the row with the same (course, student, slug). */
  upsertConceptNote(note: NewConceptNote): Promise<ConceptNote>

  // telemetry
  appendTurnLog(log: NewTurnLog): Promise<void>
  listTurnLogs(sessionId: SessionId): Promise<TurnLog[]>
}
