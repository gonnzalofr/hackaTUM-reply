/**
 * In-memory `DataStore` for tests (CI has no Postgres) and for running the server without DATABASE_URL.
 * FROZEN with the port: pg-store.ts must behave the same (E1 checks parity in tests/data.test.ts).
 */
import type { Session, SessionId, User } from '../../shared/core'
import type { Roadmap, StudentOverlay } from '../../shared/roadmap'
import type {
  AnswerRow,
  ChunkRow,
  ConceptNote,
  Course,
  DataStore,
  DocumentRow,
  Lecture,
  NewMessage,
  StoredMessage,
  TurnLog,
} from './ports'

export interface MemorySeed {
  users?: User[]
  courses?: Course[]
  lectures?: Lecture[]
  roadmaps?: Roadmap[]
}

export function createMemoryStore(seed: MemorySeed = {}): DataStore {
  const now = () => new Date().toISOString()
  const users = new Map((seed.users ?? []).map((u) => [u.id, u]))
  const courses = new Map((seed.courses ?? []).map((c) => [c.id, c]))
  const lectures = new Map((seed.lectures ?? []).map((l) => [l.id, l]))
  const roadmaps = new Map<string, Roadmap>((seed.roadmaps ?? []).map((r) => [`${r.lectureId}:${r.status}`, r]))
  const overlays = new Map<string, StudentOverlay>()
  const documents = new Map<string, DocumentRow>()
  let chunks: Array<ChunkRow> = []
  const sessions = new Map<SessionId, Session>()
  const locks = new Map<SessionId, { at: number; token: string | undefined }>()
  const messages = new Map<SessionId, StoredMessage[]>()
  const answers: AnswerRow[] = []
  const notes = new Map<string, ConceptNote>()
  const turnLogs: TurnLog[] = []

  const requireSession = (id: SessionId): Session => {
    const s = sessions.get(id)
    if (!s) throw new Error(`unknown session ${id}`)
    return s
  }

  const appendSync = (sessionId: SessionId, m: NewMessage): StoredMessage => {
    requireSession(sessionId)
    const list = messages.get(sessionId) ?? []
    const row: StoredMessage = { ...m, id: crypto.randomUUID(), seq: list.length + 1, createdAt: now() }
    messages.set(sessionId, [...list, row])
    return row
  }

  return {
    async getUser(id) {
      return users.get(id) ?? null
    },
    async listUsers() {
      return [...users.values()]
    },
    async upsertUser(user) {
      users.set(user.id, user)
    },
    async listCourses(userId) {
      const user = users.get(userId)
      // Demo model: a teacher sees their courses, every student sees all courses.
      return [...courses.values()].filter((c) => user?.role !== 'teacher' || c.teacherId === userId)
    },
    async getCourse(id) {
      return courses.get(id) ?? null
    },
    async listLectures(courseId) {
      return [...lectures.values()].filter((l) => l.courseId === courseId).sort((a, b) => a.orderIndex - b.orderIndex)
    },
    async getLecture(id) {
      return lectures.get(id) ?? null
    },

    async createDocument(input) {
      const row: DocumentRow = { ...input, id: crypto.randomUUID(), createdAt: now() }
      documents.set(row.id, row)
      return row
    },
    async getDocument(id) {
      return documents.get(id) ?? null
    },
    async listDocuments(lectureId) {
      return [...documents.values()].filter((d) => d.lectureId === lectureId)
    },
    async updateDocumentMeta(id, meta) {
      const row = documents.get(id)
      if (!row) return null
      const next: DocumentRow = { ...row, meta }
      documents.set(id, next)
      return next
    },
    async insertChunks(documentId, lectureId, newChunks) {
      chunks = chunks.filter((c) => c.documentId !== documentId)
      for (const c of newChunks) chunks.push({ ...c, id: crypto.randomUUID(), documentId, lectureId })
    },
    async searchChunks(lectureId, query, limit) {
      const terms = query.toLowerCase().split(/\W+/).filter(Boolean)
      if (terms.length === 0) return []
      const pool = chunks.filter((c) => c.lectureId === lectureId)
      const score = (text: string) => terms.filter((t) => text.includes(t)).length
      const hits = pool
        .map((c) => ({ c, rank: score(c.content.toLowerCase()) }))
        .filter((h) => h.rank > 0)
        .sort((a, b) => b.rank - a.rank || a.c.chunkIndex - b.c.chunkIndex)
        .slice(0, limit)
      return hits.map(({ c, rank }) => ({ ...c, rank, filename: documents.get(c.documentId)?.filename ?? '' }))
    },

    async getRoadmap(lectureId, status) {
      return roadmaps.get(`${lectureId}:${status}`) ?? null
    },
    async saveDraftRoadmap(lectureId, nodes, edges) {
      const prev = roadmaps.get(`${lectureId}:draft`)
      const rm: Roadmap = { lectureId, status: 'draft', version: (prev?.version ?? 0) + 1, nodes, edges, updatedAt: now() }
      roadmaps.set(`${lectureId}:draft`, rm)
      return rm
    },
    async publishRoadmap(lectureId, edit) {
      const draft = roadmaps.get(`${lectureId}:draft`)
      const src = edit ?? draft
      if (!src) throw new Error(`no draft roadmap for lecture ${lectureId}`)
      const prev = roadmaps.get(`${lectureId}:published`)
      const rm: Roadmap = {
        lectureId,
        status: 'published',
        version: (prev?.version ?? 0) + 1,
        nodes: src.nodes,
        edges: src.edges,
        updatedAt: now(),
      }
      roadmaps.set(`${lectureId}:published`, rm)
      return rm
    },
    async getStudentOverlay(studentId, lectureId) {
      return overlays.get(`${studentId}:${lectureId}`) ?? { addedNodes: [], nodeStates: {} }
    },
    async saveStudentOverlay(studentId, lectureId, overlay) {
      overlays.set(`${studentId}:${lectureId}`, overlay)
    },
    async listOverlaysForLecture(lectureId) {
      return [...overlays.entries()]
        .filter(([k]) => k.endsWith(`:${lectureId}`))
        .map(([k, overlay]) => ({ studentId: k.slice(0, k.length - lectureId.length - 1), overlay }))
    },

    async getOrCreateSession(input) {
      const existing = [...sessions.values()].find(
        (s) => s.userId === input.userId && s.lectureId === input.lectureId && s.kind === input.kind,
      )
      if (existing) return existing
      const s: Session = {
        id: crypto.randomUUID(),
        userId: input.userId,
        lectureId: input.lectureId,
        kind: input.kind,
        mode: input.mode,
        currentNodeId: null,
        createdAt: now(),
        updatedAt: now(),
      }
      sessions.set(s.id, s)
      if (input.initialMessage) appendSync(s.id, { ...input.initialMessage, sessionId: s.id })
      return s
    },
    async getSession(id) {
      return sessions.get(id) ?? null
    },
    async listSessionsForLecture(lectureId) {
      return [...sessions.values()].filter((s) => s.lectureId === lectureId && s.kind === 'student')
    },
    async updateSession(id, patch) {
      const next: Session = {
        ...requireSession(id),
        ...(patch.mode !== undefined && { mode: patch.mode }),
        ...(patch.currentNodeId !== undefined && { currentNodeId: patch.currentNodeId }),
        updatedAt: now(),
      }
      sessions.set(id, next)
      return next
    },
    async tryLockSession(id, ttlMs, token) {
      requireSession(id)
      const held = locks.get(id)
      if (held !== undefined && Date.now() - held.at < ttlMs && !(token !== undefined && held.token === token)) return false // the holder renews its own lock
      locks.set(id, { at: Date.now(), token })
      return true
    },
    async unlockSession(id, token) {
      if (token !== undefined && locks.get(id)?.token !== token) return
      locks.delete(id)
    },

    async appendMessage(sessionId, m) {
      return appendSync(sessionId, m)
    },
    async updateMessage(id, patch) {
      for (const [sid, list] of messages) {
        const i = list.findIndex((m) => m.id === id)
        if (i >= 0) {
          const next = { ...list[i]!, ...patch }
          messages.set(sid, list.map((m, j) => (j === i ? next : m)))
          return next
        }
      }
      throw new Error(`unknown message ${id}`)
    },
    async listMessages(sessionId) {
      return [...(messages.get(sessionId) ?? [])]
    },
    async saveAnswerWithResult(answer, resultMessage) {
      // No await between the two writes: atomic by construction.
      requireSession(answer.sessionId)
      if (answers.some((a) => a.sessionId === answer.sessionId && a.toolUseId === answer.toolUseId)) {
        throw new Error(`duplicate answer for toolUseId ${answer.toolUseId}`)
      }
      const row: AnswerRow = { ...answer, id: crypto.randomUUID(), createdAt: now() }
      answers.push(row)
      return { answer: row, message: appendSync(answer.sessionId, resultMessage) }
    },

    async listAnswers(f) {
      return answers.filter(
        (a) =>
          a.studentId === f.studentId &&
          a.lectureId === f.lectureId &&
          (f.sessionId === undefined || a.sessionId === f.sessionId) &&
          (f.nodeId === undefined || a.nodeId === f.nodeId),
      )
    },
    async listAnswersForLecture(lectureId) {
      return answers.filter((a) => a.lectureId === lectureId)
    },

    async listConceptNotes(courseId, studentId) {
      return [...notes.values()].filter((n) => n.courseId === courseId && n.studentId === studentId)
    },
    async upsertConceptNote(note) {
      const key = `${note.courseId}:${note.studentId}:${note.slug}`
      const row: ConceptNote = { ...note, id: notes.get(key)?.id ?? crypto.randomUUID(), updatedAt: now() }
      notes.set(key, row)
      return row
    },

    async appendTurnLog(log) {
      turnLogs.push({ ...log, id: crypto.randomUUID(), createdAt: now() })
    },
    async listTurnLogs(sessionId) {
      return turnLogs.filter((t) => t.sessionId === sessionId)
    },
  }
}
