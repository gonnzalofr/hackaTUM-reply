/**
 * FROZEN CONTRACT (Step 0): the 12 Postgres tables (Drizzle). A missing column goes to the core owner;
 * `meta jsonb` on the key tables is the escape hatch for everything that does not need a column.
 * Row shapes the app code sees are in ports.ts (`DataStore`); only pg-store.ts touches these tables.
 */
import { sql } from 'drizzle-orm'
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' })
const id = () => text('id').primaryKey().$defaultFn(() => crypto.randomUUID())
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
const meta = () => jsonb('meta').$type<Record<string, unknown>>().notNull().default({})

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  role: text('role', { enum: ['teacher', 'student'] }).notNull(),
  name: text('name').notNull(),
  profile: jsonb('profile').$type<Record<string, unknown>>().notNull().default({}),
})

export const courses = pgTable('courses', {
  id: id(),
  teacherId: text('teacher_id').notNull().references(() => users.id),
  title: text('title').notNull(),
  subjectType: text('subject_type').notNull().default('math'),
  createdAt: createdAt(),
})

export const lectures = pgTable('lectures', {
  id: id(),
  courseId: text('course_id').notNull().references(() => courses.id),
  title: text('title').notNull(),
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
  orderIndex: integer('order_index').notNull().default(0),
  meta: meta(),
})

export const documents = pgTable('documents', {
  id: id(),
  lectureId: text('lecture_id').notNull().references(() => lectures.id),
  kind: text('kind', { enum: ['slides', 'textbook', 'exam'] }).notNull(),
  filename: text('filename').notNull(),
  /** S3 key, or a path under UPLOAD_DIR when S3_BUCKET is unset. */
  storageKey: text('storage_key').notNull(),
  status: text('status', { enum: ['processing', 'ready', 'failed'] }).notNull().default('ready'),
  /** For `exam` documents: `{ questions: [{ id, statement, ... }] }` (the practice mode reads it). */
  meta: meta(),
  createdAt: createdAt(),
})

export const documentChunks = pgTable(
  'document_chunks',
  {
    id: id(),
    documentId: text('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
    lectureId: text('lecture_id').notNull().references(() => lectures.id),
    chunkIndex: integer('chunk_index').notNull(),
    pageNum: integer('page_num'),
    content: text('content').notNull(),
    tsv: tsvector('tsv').generatedAlwaysAs(sql`to_tsvector('english', content)`),
  },
  (t) => [index('document_chunks_tsv_idx').using('gin', t.tsv), index('document_chunks_lecture_idx').on(t.lectureId)],
)

export const roadmaps = pgTable(
  'roadmaps',
  {
    id: id(),
    lectureId: text('lecture_id').notNull().references(() => lectures.id),
    status: text('status', { enum: ['draft', 'published'] }).notNull(),
    version: integer('version').notNull().default(1),
    /** RoadmapNode[] (shared/roadmap.ts). */
    nodes: jsonb('nodes').$type<unknown[]>().notNull(),
    /** RoadmapEdge[]. */
    edges: jsonb('edges').$type<unknown[]>().notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('roadmaps_lecture_status_idx').on(t.lectureId, t.status)],
)

export const studentRoadmaps = pgTable(
  'student_roadmaps',
  {
    studentId: text('student_id').notNull().references(() => users.id),
    lectureId: text('lecture_id').notNull().references(() => lectures.id),
    /** OverlayNode[] (shared/roadmap.ts). */
    addedNodes: jsonb('added_nodes').$type<unknown[]>().notNull().default([]),
    /** Record<NodeId, NodeState>, cached at turn end. */
    nodeStates: jsonb('node_states').$type<Record<string, string>>().notNull().default({}),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.studentId, t.lectureId] })],
)

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    userId: text('user_id').notNull().references(() => users.id),
    lectureId: text('lecture_id').notNull().references(() => lectures.id),
    kind: text('kind', { enum: ['student', 'teacher_roadmap'] }).notNull(),
    mode: text('mode', { enum: ['visual', 'socratic', 'practice', 'teacher-roadmap', 'diagnose'] }).notNull(),
    currentConceptId: text('current_concept_id'),
    /** Set while a turn runs; a lock older than the TTL is stale (see DataStore.tryLockSession). */
    turnLockedAt: timestamp('turn_locked_at', { withTimezone: true }),
    /** Per-turn id of the lock holder: only the holder may release it (see DataStore.unlockSession). */
    turnLockToken: text('turn_lock_token'),
    /** Reserved for compaction (not built in v1). */
    compactedUpToSeq: integer('compacted_up_to_seq'),
    compactionSummary: text('compaction_summary'),
    meta: meta(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  // One resumable session per student x lecture (x kind), enforced by the database.
  (t) => [uniqueIndex('sessions_user_lecture_kind_idx').on(t.userId, t.lectureId, t.kind)],
)

export const sessionMessages = pgTable(
  'session_messages',
  {
    id: id(),
    sessionId: text('session_id').notNull().references(() => sessions.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    role: text('role', { enum: ['user', 'assistant', 'marker', 'note'] }).notNull(),
    mode: text('mode', { enum: ['visual', 'socratic', 'practice', 'teacher-roadmap', 'diagnose'] }).notNull(),
    modelId: text('model_id'),
    /** Exact Anthropic content blocks (text, tool_use, tool_result, thinking). */
    content: jsonb('content').$type<unknown[]>().notNull(),
    /** Public card payloads keyed by tool_use id (never answer keys). */
    uiPayload: jsonb('ui_payload').$type<Record<string, unknown>>(),
    status: text('status', { enum: ['ok', 'partial', 'error'] }).notNull().default('ok'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('session_messages_session_seq_idx').on(t.sessionId, t.seq)],
)

export const answers = pgTable(
  'answers',
  {
    id: id(),
    sessionId: text('session_id').notNull().references(() => sessions.id, { onDelete: 'cascade' }),
    studentId: text('student_id').notNull().references(() => users.id),
    lectureId: text('lecture_id').notNull().references(() => lectures.id),
    nodeId: text('node_id'),
    toolUseId: text('tool_use_id').notNull(),
    mode: text('mode', { enum: ['visual', 'socratic', 'practice', 'teacher-roadmap', 'diagnose'] }).notNull(),
    questionKind: text('question_kind', { enum: ['ask_check', 'ask_socratic'] }).notNull(),
    /** null when not machine-graded (free-recall). */
    correct: boolean('correct'),
    /** 0-100; null on dontKnow. */
    confidence: integer('confidence'),
    dontKnow: boolean('dont_know').notNull().default(false),
    studentText: text('student_text'),
    meta: meta(),
    createdAt: createdAt(),
  },
  (t) => [index('answers_student_lecture_idx').on(t.studentId, t.lectureId), uniqueIndex('answers_session_tool_use_idx').on(t.sessionId, t.toolUseId)],
)

export const conceptNotes = pgTable(
  'concept_notes',
  {
    id: id(),
    courseId: text('course_id').notNull().references(() => courses.id),
    studentId: text('student_id').notNull().references(() => users.id),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    aliases: text('aliases').array().notNull().default(sql`'{}'::text[]`),
    parentSlug: text('parent_slug'),
    requires: text('requires').array().notNull().default(sql`'{}'::text[]`),
    contrastsWith: text('contrasts_with').array().notNull().default(sql`'{}'::text[]`),
    exerciseTypes: text('exercise_types').array().notNull().default(sql`'{}'::text[]`),
    markdown: text('markdown').notNull(),
    status: text('status').notNull().default('active'),
    meta: meta(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('concept_notes_course_student_slug_idx').on(t.courseId, t.studentId, t.slug)],
)

export const turnLogs = pgTable('turn_logs', {
  id: id(),
  sessionId: text('session_id').notNull().references(() => sessions.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id),
  mode: text('mode', { enum: ['visual', 'socratic', 'practice', 'teacher-roadmap', 'diagnose'] }).notNull(),
  conceptId: text('concept_id'),
  modelId: text('model_id').notNull(),
  toolCalls: jsonb('tool_calls').$type<unknown[]>().notNull().default([]),
  toolErrors: jsonb('tool_errors').$type<unknown[]>().notNull().default([]),
  guardBlocks: jsonb('guard_blocks').$type<unknown[]>().notNull().default([]),
  visualIds: text('visual_ids').array().notNull().default(sql`'{}'::text[]`),
  /** The pressure directive applied this turn (level, instruction, meta); never stored in session_messages. */
  pressure: jsonb('pressure').$type<Record<string, unknown> | null>(),
  inputTokens: integer('input_tokens').notNull().default(0),
  cachedTokens: integer('cached_tokens').notNull().default(0),
  outputTokens: integer('output_tokens').notNull().default(0),
  latencyMs: integer('latency_ms').notNull().default(0),
  status: text('status', { enum: ['ok', 'error', 'blocked'] }).notNull().default('ok'),
  createdAt: createdAt(),
})
