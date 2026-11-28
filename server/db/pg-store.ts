/**
 * `DataStore` on Postgres (Drizzle + postgres.js). Behaves like memory-store.ts; the contract suite in
 * tests/data.test.ts runs against both. The connection is lazy: building the store never touches the network.
 */
import { and, asc, eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import type { Session } from '../../shared/core'
import type { Roadmap, RoadmapEdge, RoadmapNode, StudentOverlay } from '../../shared/roadmap'
import { searchChunks } from '../retrieval/chunks'
import type {
  AnswerRow,
  ConceptNote,
  Course,
  DataStore,
  DocumentRow,
  Lecture,
  NewMessage,
  StoredMessage,
  TurnLog,
} from './ports'
import * as t from './schema'

export type Db = PostgresJsDatabase<typeof t>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

export function createPgDb(databaseUrl: string): { db: Db; close: () => Promise<void> } {
  const client = postgres(databaseUrl, { max: 10, onnotice: () => {} })
  return { db: drizzle(client, { schema: t }), close: () => client.end({ timeout: 5 }) }
}

const iso = (d: Date) => d.toISOString()
const isoOrNull = (d: Date | null) => (d ? d.toISOString() : null)

const toCourse = (r: typeof t.courses.$inferSelect): Course => ({ ...r, createdAt: iso(r.createdAt) })
const toLecture = (r: typeof t.lectures.$inferSelect): Lecture => ({ ...r, scheduledAt: isoOrNull(r.scheduledAt) })
const toDocument = (r: typeof t.documents.$inferSelect): DocumentRow => ({ ...r, createdAt: iso(r.createdAt) })
const toSession = (r: typeof t.sessions.$inferSelect): Session => ({
  id: r.id,
  userId: r.userId,
  lectureId: r.lectureId,
  kind: r.kind,
  mode: r.mode,
  currentNodeId: r.currentConceptId,
  createdAt: iso(r.createdAt),
  updatedAt: iso(r.updatedAt),
})
const toMessage = (r: typeof t.sessionMessages.$inferSelect): StoredMessage => ({
  ...r,
  content: r.content as StoredMessage['content'],
  createdAt: iso(r.createdAt),
})
const toAnswer = (r: typeof t.answers.$inferSelect): AnswerRow => ({ ...r, createdAt: iso(r.createdAt) })
const toNote = (r: typeof t.conceptNotes.$inferSelect): ConceptNote => ({ ...r, updatedAt: iso(r.updatedAt) })
const toTurnLog = (r: typeof t.turnLogs.$inferSelect): TurnLog => ({
  ...r,
  toolCalls: r.toolCalls,
  toolErrors: r.toolErrors,
  guardBlocks: r.guardBlocks,
  createdAt: iso(r.createdAt),
})
const toRoadmap = (r: typeof t.roadmaps.$inferSelect): Roadmap => ({
  lectureId: r.lectureId,
  status: r.status,
  version: r.version,
  nodes: r.nodes as RoadmapNode[],
  edges: r.edges as RoadmapEdge[],
  updatedAt: iso(r.updatedAt),
})
const toOverlay = (r: typeof t.studentRoadmaps.$inferSelect): StudentOverlay => ({
  addedNodes: r.addedNodes as StudentOverlay['addedNodes'],
  nodeStates: r.nodeStates as StudentOverlay['nodeStates'],
})

const first = <T>(rows: T[], what: string): T => {
  const row = rows[0]
  if (!row) throw new Error(`unknown ${what}`)
  return row
}

/**
 * Append at seq = last + 1 inside `tx`. The session row is locked FOR UPDATE first, so concurrent
 * appends to one session queue up and seq stays gapless (the unique index is the second line of defence).
 */
async function appendInTx(tx: Tx, sessionId: string, m: NewMessage): Promise<StoredMessage> {
  const locked = await tx.select({ id: t.sessions.id }).from(t.sessions).where(eq(t.sessions.id, sessionId)).for('update')
  first(locked, `session ${sessionId}`)
  const [{ next }] = await tx
    .select({ next: sql<number>`coalesce(max(${t.sessionMessages.seq}), 0) + 1` })
    .from(t.sessionMessages)
    .where(eq(t.sessionMessages.sessionId, sessionId))
  const [row] = await tx
    .insert(t.sessionMessages)
    .values({
      sessionId,
      seq: Number(next),
      role: m.role,
      mode: m.mode,
      modelId: m.modelId,
      content: m.content,
      uiPayload: m.uiPayload,
      status: m.status,
    })
    .returning()
  return toMessage(row!)
}

export function createPgStoreFromDb(db: Db): DataStore {
  const upsertRoadmap = async (
    exec: Pick<Db, 'insert'>,
    lectureId: string,
    status: Roadmap['status'],
    nodes: RoadmapNode[],
    edges: RoadmapEdge[],
  ): Promise<Roadmap> => {
    const [row] = await exec
      .insert(t.roadmaps)
      .values({ lectureId, status, version: 1, nodes, edges })
      .onConflictDoUpdate({
        target: [t.roadmaps.lectureId, t.roadmaps.status],
        set: { version: sql`${t.roadmaps.version} + 1`, nodes, edges, updatedAt: sql`now()` },
      })
      .returning()
    return toRoadmap(row!)
  }

  return {
    async getUser(id) {
      const [row] = await db.select().from(t.users).where(eq(t.users.id, id))
      return row ?? null
    },
    async listUsers() {
      return db.select().from(t.users).orderBy(sql`${t.users.role} = 'teacher' desc`, asc(t.users.id))
    },
    async upsertUser(user) {
      await db
        .insert(t.users)
        .values(user)
        .onConflictDoUpdate({ target: t.users.id, set: { role: user.role, name: user.name, profile: user.profile } })
    },
    async listCourses(userId) {
      const [user] = await db.select().from(t.users).where(eq(t.users.id, userId))
      // Demo model (same as memory-store): a teacher sees their courses, every student sees all courses.
      const rows = await db
        .select()
        .from(t.courses)
        .where(user?.role === 'teacher' ? eq(t.courses.teacherId, userId) : undefined)
        .orderBy(asc(t.courses.createdAt), asc(t.courses.id))
      return rows.map(toCourse)
    },
    async getCourse(id) {
      const [row] = await db.select().from(t.courses).where(eq(t.courses.id, id))
      return row ? toCourse(row) : null
    },
    async listLectures(courseId) {
      const rows = await db.select().from(t.lectures).where(eq(t.lectures.courseId, courseId)).orderBy(asc(t.lectures.orderIndex))
      return rows.map(toLecture)
    },
    async getLecture(id) {
      const [row] = await db.select().from(t.lectures).where(eq(t.lectures.id, id))
      return row ? toLecture(row) : null
    },

    async createDocument(input) {
      const [row] = await db.insert(t.documents).values(input).returning()
      return toDocument(row!)
    },
    async getDocument(id) {
      const [row] = await db.select().from(t.documents).where(eq(t.documents.id, id))
      return row ? toDocument(row) : null
    },
    async listDocuments(lectureId) {
      const rows = await db
        .select()
        .from(t.documents)
        .where(eq(t.documents.lectureId, lectureId))
        .orderBy(asc(t.documents.createdAt), asc(t.documents.id))
      return rows.map(toDocument)
    },
    async updateDocumentMeta(id, meta) {
      const [row] = await db.update(t.documents).set({ meta }).where(eq(t.documents.id, id)).returning()
      return row ? toDocument(row) : null
    },
    async insertChunks(documentId, lectureId, chunks) {
      await db.transaction(async (tx) => {
        await tx.delete(t.documentChunks).where(eq(t.documentChunks.documentId, documentId))
        if (chunks.length > 0) {
          await tx.insert(t.documentChunks).values(chunks.map((c) => ({ ...c, documentId, lectureId })))
        }
      })
    },
    searchChunks: (lectureId, query, limit) => searchChunks(db, lectureId, query, limit),

    async getRoadmap(lectureId, status) {
      const [row] = await db
        .select()
        .from(t.roadmaps)
        .where(and(eq(t.roadmaps.lectureId, lectureId), eq(t.roadmaps.status, status)))
      return row ? toRoadmap(row) : null
    },
    saveDraftRoadmap: (lectureId, nodes, edges) => upsertRoadmap(db, lectureId, 'draft', nodes, edges),
    async publishRoadmap(lectureId, edit) {
      return db.transaction(async (tx) => {
        let src = edit
        if (!src) {
          const [draft] = await tx
            .select()
            .from(t.roadmaps)
            .where(and(eq(t.roadmaps.lectureId, lectureId), eq(t.roadmaps.status, 'draft')))
          if (!draft) throw new Error(`no draft roadmap for lecture ${lectureId}`)
          src = toRoadmap(draft)
        }
        return upsertRoadmap(tx, lectureId, 'published', src.nodes, src.edges)
      })
    },
    async getStudentOverlay(studentId, lectureId) {
      const [row] = await db
        .select()
        .from(t.studentRoadmaps)
        .where(and(eq(t.studentRoadmaps.studentId, studentId), eq(t.studentRoadmaps.lectureId, lectureId)))
      return row ? toOverlay(row) : { addedNodes: [], nodeStates: {} }
    },
    async saveStudentOverlay(studentId, lectureId, overlay) {
      await db
        .insert(t.studentRoadmaps)
        .values({ studentId, lectureId, addedNodes: overlay.addedNodes, nodeStates: overlay.nodeStates })
        .onConflictDoUpdate({
          target: [t.studentRoadmaps.studentId, t.studentRoadmaps.lectureId],
          set: { addedNodes: overlay.addedNodes, nodeStates: overlay.nodeStates, updatedAt: sql`now()` },
        })
    },
    async listOverlaysForLecture(lectureId) {
      const rows = await db.select().from(t.studentRoadmaps).where(eq(t.studentRoadmaps.lectureId, lectureId))
      return rows.map((r) => ({ studentId: r.studentId, overlay: toOverlay(r) }))
    },

    async getOrCreateSession(input) {
      // One transaction: the session row and its anchor message appear together, and only for the caller that
      // created the row. A concurrent creator blocks on the unique index, then gets no row back and reads the winner's.
      return db.transaction(async (tx) => {
        const [created] = await tx
          .insert(t.sessions)
          .values({ userId: input.userId, lectureId: input.lectureId, kind: input.kind, mode: input.mode })
          .onConflictDoNothing({ target: [t.sessions.userId, t.sessions.lectureId, t.sessions.kind] })
          .returning()
        if (created) {
          if (input.initialMessage) await appendInTx(tx, created.id, input.initialMessage)
          return toSession(created)
        }
        const [row] = await tx
          .select()
          .from(t.sessions)
          .where(and(eq(t.sessions.userId, input.userId), eq(t.sessions.lectureId, input.lectureId), eq(t.sessions.kind, input.kind)))
        return toSession(first(row ? [row] : [], 'session'))
      })
    },
    async getSession(id) {
      const [row] = await db.select().from(t.sessions).where(eq(t.sessions.id, id))
      return row ? toSession(row) : null
    },
    async listSessionsForLecture(lectureId) {
      const rows = await db
        .select()
        .from(t.sessions)
        .where(and(eq(t.sessions.lectureId, lectureId), eq(t.sessions.kind, 'student')))
        .orderBy(asc(t.sessions.createdAt))
      return rows.map(toSession)
    },
    async updateSession(id, patch) {
      const rows = await db
        .update(t.sessions)
        .set({
          ...(patch.mode !== undefined && { mode: patch.mode }),
          ...(patch.currentNodeId !== undefined && { currentConceptId: patch.currentNodeId }),
          updatedAt: sql`now()`,
        })
        .where(eq(t.sessions.id, id))
        .returning()
      return toSession(first(rows, `session ${id}`))
    },
    async tryLockSession(id, ttlMs, token) {
      // One conditional UPDATE: of two concurrent callers exactly one matches the WHERE and gets a row back.
      const rows = await db
        .update(t.sessions)
        .set({ turnLockedAt: sql`now()`, turnLockToken: token ?? null })
        .where(
          and(
            eq(t.sessions.id, id),
            // free, stale, or already held by this token (the holder renewing its own lock)
            sql`(${t.sessions.turnLockedAt} is null or ${t.sessions.turnLockedAt} < now() - ${ttlMs}::double precision * interval '1 millisecond'${token === undefined ? sql`` : sql` or ${t.sessions.turnLockToken} = ${token}`})`,
          ),
        )
        .returning({ id: t.sessions.id })
      if (rows.length > 0) return true
      const [exists] = await db.select({ id: t.sessions.id }).from(t.sessions).where(eq(t.sessions.id, id))
      if (!exists) throw new Error(`unknown session ${id}`)
      return false
    },
    async unlockSession(id, token) {
      await db
        .update(t.sessions)
        .set({ turnLockedAt: null, turnLockToken: null })
        .where(token === undefined ? eq(t.sessions.id, id) : and(eq(t.sessions.id, id), eq(t.sessions.turnLockToken, token)))
    },

    appendMessage: (sessionId, m) => db.transaction((tx) => appendInTx(tx, sessionId, m)),
    async updateMessage(id, patch) {
      const rows = await db
        .update(t.sessionMessages)
        .set({
          ...(patch.content !== undefined && { content: patch.content }),
          ...(patch.uiPayload !== undefined && { uiPayload: patch.uiPayload }),
          ...(patch.status !== undefined && { status: patch.status }),
        })
        .where(eq(t.sessionMessages.id, id))
        .returning()
      return toMessage(first(rows, `message ${id}`))
    },
    async listMessages(sessionId) {
      const rows = await db.select().from(t.sessionMessages).where(eq(t.sessionMessages.sessionId, sessionId)).orderBy(asc(t.sessionMessages.seq))
      return rows.map(toMessage)
    },
    async saveAnswerWithResult(answer, resultMessage) {
      // One transaction: the answer row and the tool_result message commit together or not at all.
      return db.transaction(async (tx) => {
        const [row] = await tx
          .insert(t.answers)
          .values(answer)
          .onConflictDoNothing({ target: [t.answers.sessionId, t.answers.toolUseId] })
          .returning()
        if (!row) throw new Error(`duplicate answer for toolUseId ${answer.toolUseId}`)
        const message = await appendInTx(tx, answer.sessionId, resultMessage)
        return { answer: toAnswer(row), message }
      })
    },

    async listAnswers(f) {
      const rows = await db
        .select()
        .from(t.answers)
        .where(
          and(
            eq(t.answers.studentId, f.studentId),
            eq(t.answers.lectureId, f.lectureId),
            f.sessionId === undefined ? undefined : eq(t.answers.sessionId, f.sessionId),
            f.nodeId === undefined ? undefined : eq(t.answers.nodeId, f.nodeId),
          ),
        )
        .orderBy(asc(t.answers.createdAt))
      return rows.map(toAnswer)
    },
    async listAnswersForLecture(lectureId) {
      const rows = await db.select().from(t.answers).where(eq(t.answers.lectureId, lectureId)).orderBy(asc(t.answers.createdAt))
      return rows.map(toAnswer)
    },

    async listConceptNotes(courseId, studentId) {
      const rows = await db
        .select()
        .from(t.conceptNotes)
        .where(and(eq(t.conceptNotes.courseId, courseId), eq(t.conceptNotes.studentId, studentId)))
        .orderBy(asc(t.conceptNotes.slug))
      return rows.map(toNote)
    },
    async upsertConceptNote(note) {
      const [row] = await db
        .insert(t.conceptNotes)
        .values(note)
        .onConflictDoUpdate({
          target: [t.conceptNotes.courseId, t.conceptNotes.studentId, t.conceptNotes.slug],
          set: { ...note, updatedAt: sql`now()` },
        })
        .returning()
      return toNote(row!)
    },

    async appendTurnLog(log) {
      await db.insert(t.turnLogs).values(log)
    },
    async listTurnLogs(sessionId) {
      const rows = await db.select().from(t.turnLogs).where(eq(t.turnLogs.sessionId, sessionId)).orderBy(asc(t.turnLogs.createdAt))
      return rows.map(toTurnLog)
    },
  }
}

/** Store on a fresh connection pool for `databaseUrl` (connects on the first query). */
export function createPgStore(databaseUrl: string): DataStore {
  return createPgStoreFromDb(createPgDb(databaseUrl).db)
}

