import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import manifest from '../public/visuals/manifest.json'
import { resolveSceneId } from '../shared/modes/visual'
import { createMemoryStore } from '../server/db/memory-store'
import { createPgDb } from '../server/db/pg-store'
import type { DataStore, NewAnswer, NewMessage } from '../server/db/ports'
import { createSeededMemoryStore, DEMO_NODES, EXAM_QUESTIONS, SEED_IDS } from '../server/db/seed'
import { EXTRA_COURSES, EXTRA_IDS, extraNotesFor } from '../server/db/seed-extra'
import { roadmapProblem } from '../server/routes/teacher'
import { RoadmapEdgeSchema, RoadmapNodeSchema } from '../shared/roadmap'
import * as schema from '../server/db/schema'
import { createBlobStore, createLocalBlobStore } from '../server/ingestion/blob-store'
import { chunkPages, chunkText, CHUNK_CHARS, createIngestDocument, MAX_CHUNKS, ingestPdf, OVERLAP_CHARS } from '../server/ingestion/ingest'
import { extractPdfPages, IngestError, MAX_PDF_BYTES } from '../server/ingestion/pdf-extract'

/** A minimal one-page PDF; `text` empty gives a page with no text (what a scan looks like to the extractor). */
function makePdf(text: string): Uint8Array {
  const stream = text ? `BT /F1 12 Tf 20 100 Td (${text}) Tj ET` : ''
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objs.forEach((o, i) => {
    offsets.push(out.length)
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new TextEncoder().encode(out)
}

const SECANT_TEXT = 'The secant slope is the average rate of change between two points of the graph.'

describe('chunker', () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ')

  it('keeps short text as one chunk and drops empty text', () => {
    expect(chunkText('  one slide  ')).toEqual(['one slide'])
    expect(chunkText('   ')).toEqual([])
  })

  it('cuts long text into windows of at most CHUNK_CHARS that overlap and lose no word', () => {
    const text = words(1200)
    const chunks = chunkText(text)
    expect(chunks.length).toBeGreaterThan(2)
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(CHUNK_CHARS)
    for (let i = 1; i < chunks.length; i++) {
      // The next chunk starts inside the tail of the previous one.
      const firstWord = chunks[i]!.split(' ')[0]!
      expect(chunks[i - 1]!.slice(-(OVERLAP_CHARS + 20))).toContain(firstWord)
    }
    const covered = new Set(chunks.flatMap((c) => c.split(' ')))
    for (let i = 0; i < 1200; i++) expect(covered.has(`word${i}`)).toBe(true)
  })

  it('terminates on text without any break point', () => {
    const chunks = chunkText('x'.repeat(CHUNK_CHARS * 3))
    expect(chunks.length).toBeGreaterThanOrEqual(3)
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(CHUNK_CHARS)
  })

  it('numbers chunks gaplessly with their page and caps at MAX_CHUNKS', () => {
    const pages = [
      { pageNum: 1, text: 'first page' },
      { pageNum: 2, text: 'second page' },
    ]
    expect(chunkPages(pages).chunks).toEqual([
      { chunkIndex: 0, pageNum: 1, content: 'first page' },
      { chunkIndex: 1, pageNum: 2, content: 'second page' },
    ])
    const many = Array.from({ length: MAX_CHUNKS + 25 }, (_, i) => ({ pageNum: i + 1, text: `slide ${i}` }))
    const capped = chunkPages(many)
    expect(capped.chunks).toHaveLength(MAX_CHUNKS)
    expect(capped.truncated).toBe(true)
    expect(capped.chunks.at(-1)!.chunkIndex).toBe(MAX_CHUNKS - 1)
  })
})

describe('pdf extraction', () => {
  it('extracts the text of each page', async () => {
    const pages = await extractPdfPages(makePdf(SECANT_TEXT))
    expect(pages).toHaveLength(1)
    expect(pages[0]!.text).toContain('secant slope')
  })

  it('rejects a scanned PDF (no text) with 422', async () => {
    const err = await extractPdfPages(makePdf('')).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(IngestError)
    expect((err as IngestError).status).toBe(422)
  })

  it('rejects a PDF with fewer than 50 characters of text with 422', async () => {
    const err = await extractPdfPages(makePdf('too short')).catch((e: unknown) => e)
    expect((err as IngestError).status).toBe(422)
  })

  it('rejects files over 20 MB with 413 and non-PDF bytes with 422', async () => {
    const big = await extractPdfPages(new Uint8Array(MAX_PDF_BYTES + 1)).catch((e: unknown) => e)
    expect((big as IngestError).status).toBe(413)
    const text = await extractPdfPages(new TextEncoder().encode('hello, not a pdf')).catch((e: unknown) => e)
    expect((text as IngestError).status).toBe(422)
  })
})

describe('blob store (local fallback)', () => {
  let dir: string
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'vitruvian-blobs-'))
  })
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('round-trips bytes under nested keys', async () => {
    const blobs = createLocalBlobStore(dir)
    await blobs.put('uploads/l1/a.bin', new Uint8Array([1, 2, 3]))
    expect([...(await blobs.get('uploads/l1/a.bin'))]).toEqual([1, 2, 3])
  })

  it('refuses a key that escapes the root', async () => {
    const blobs = createLocalBlobStore(dir)
    await expect(blobs.put('../evil.bin', new Uint8Array([1]))).rejects.toThrow(/escapes/)
  })

  it('uses the local volume when no bucket is configured', async () => {
    const blobs = createBlobStore({ s3Bucket: '', uploadDir: dir })
    await blobs.put('x/y.bin', new Uint8Array([9]))
    expect(await readdir(join(dir, 'x'))).toEqual(['y.bin'])
  })
})

describe('ingestPdf', () => {
  it('writes the file, the document and searchable chunks', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'vitruvian-ingest-'))
    try {
      const store = createMemoryStore()
      const blobs = createLocalBlobStore(dir)
      const bytes = makePdf(SECANT_TEXT)
      const res = await ingestPdf({ store, blobs, lectureId: 'l1', kind: 'slides', filename: 'My Slides (1).pdf', bytes })
      expect(res.document.status).toBe('ready')
      expect(res.document.storageKey).toMatch(/^uploads\/l1\/.+My_Slides_1_\.pdf$/)
      expect(res.chunkCount).toBe(1)
      expect([...(await blobs.get(res.document.storageKey))]).toEqual([...bytes])
      const hits = await store.searchChunks('l1', 'secant slope', 5)
      expect(hits.map((h) => h.documentId)).toEqual([res.document.id])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('writes nothing when the PDF is scanned', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'vitruvian-ingest-'))
    try {
      const store = createMemoryStore()
      await expect(
        ingestPdf({ store, blobs: createLocalBlobStore(dir), lectureId: 'l1', kind: 'slides', filename: 's.pdf', bytes: makePdf('') }),
      ).rejects.toMatchObject({ status: 422 })
      expect(await store.listDocuments('l1')).toEqual([])
      expect(await readdir(dir)).toEqual([])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('createIngestDocument', () => {
  it('is the frozen factory: ingests an upload into the store', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'vitruvian-ingest-'))
    try {
      const store = createMemoryStore()
      const ingest = createIngestDocument(store, createLocalBlobStore(dir))
      const res = await ingest({ lectureId: 'l1', kind: 'textbook', filename: 'book.pdf', bytes: makePdf(SECANT_TEXT) })
      expect(res.chunkCount).toBe(1)
      expect((await store.listDocuments('l1'))[0]).toMatchObject({ id: res.document.id, kind: 'textbook', status: 'ready' })
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('getStore', () => {
  it('returns the in-memory store without DATABASE_URL and Postgres with it (connecting lazily)', async () => {
    const saved = process.env.DATABASE_URL
    try {
      delete process.env.DATABASE_URL
      vi.resetModules()
      const memory = (await import('../server/db/index')).getStore()
      expect(await memory.listUsers()).toEqual([])

      process.env.DATABASE_URL = 'postgres://nobody:nobody@127.0.0.1:1/none'
      vi.resetModules()
      const mod = await import('../server/db/index') // importing and getStore() must not throw or connect
      const pg = mod.getStore()
      await expect(pg.listUsers()).rejects.toBeDefined() // only the first query reaches for the database
      await mod.closeStore()
    } finally {
      if (saved === undefined) delete process.env.DATABASE_URL
      else process.env.DATABASE_URL = saved
    }
  })
})

describe('demo seed', () => {
  it('builds a published roadmap whose scenes all exist in the visual manifest', async () => {
    const store = await createSeededMemoryStore()
    const rm = await store.getRoadmap(SEED_IDS.lecture, 'published')
    expect(rm?.nodes.map((n) => n.id)).toEqual(['functions-and-graphs', 'average-rate-of-change', 'limits-intuition', 'secant-to-tangent'])
    expect(DEMO_NODES.some((n) => n.isKey)).toBe(true)
    for (const n of rm!.nodes) {
      expect(n.sceneIds?.length).toBeGreaterThan(0)
      for (const sceneId of n.sceneIds!) expect(resolveSceneId(manifest, { sceneId }).ok, `${n.id}: ${sceneId}`).toBe(true)
    }
  })

  it('shows the first node (functions and graphs) with the function-machine lab, not the unit circle', () => {
    const first = DEMO_NODES.find((n) => n.id === 'functions-and-graphs')!
    expect(first.sceneIds).toContain('function-machine')
    expect(first.sceneIds).not.toContain('precalc-unit-circle-euler')
  })

  it('seeds users, a slide document with chunks, an exam with at least 5 questions, and notes for both students', async () => {
    const store = await createSeededMemoryStore()
    expect((await store.listUsers()).map((u) => u.id).sort()).toEqual(['prof-mueller', 'student-alex', 'student-sam'])
    expect((await store.listCourses('student-sam')).map((c) => c.id)).toEqual([SEED_IDS.course, EXTRA_IDS.linalg, EXTRA_IDS.physics, EXTRA_IDS.methods])
    const docs = await store.listDocuments(SEED_IDS.lecture)
    const exam = docs.find((d) => d.kind === 'exam')
    expect((exam?.meta.questions as unknown[] | undefined)?.length ?? 0).toBeGreaterThanOrEqual(5)
    expect(EXAM_QUESTIONS.every((q) => q.topics.every((id) => DEMO_NODES.some((n) => n.id === id)))).toBe(true)
    const hits = await store.searchChunks(SEED_IDS.lecture, 'secant slope', 3)
    expect(hits[0]?.filename).toMatch(/slides|limits/)
    expect(hits[0]?.content).toContain('secant')
    expect(await store.listConceptNotes(SEED_IDS.course, 'student-alex')).toHaveLength(4)
    expect(await store.listConceptNotes(SEED_IDS.course, 'student-sam')).toHaveLength(4)
  })
})

describe('extra demo courses', () => {
  const DAY = 24 * 3600 * 1000

  it('gives the demo teacher four courses, pre-calculus first and the past course last, and every student all four with their lectures', async () => {
    const store = await createSeededMemoryStore()
    const titles = (await store.listCourses(SEED_IDS.teacher)).map((c) => c.title)
    expect(titles).toEqual(['Pre-Calculus: Preparing for Calculus', 'Linear Algebra I', 'Physics I: Mechanics', 'Mathematical Methods'])
    for (const student of [SEED_IDS.sam, SEED_IDS.alex]) {
      const courses = await store.listCourses(student)
      expect(courses.map((c) => c.id)).toEqual([SEED_IDS.course, EXTRA_IDS.linalg, EXTRA_IDS.physics, EXTRA_IDS.methods])
      const counts = await Promise.all(courses.map(async (c) => (await store.listLectures(c.id)).length))
      expect(counts).toEqual([2, 3, 2, 3])
    }
  })

  it('dates the new lectures relative to the seed run and leaves pre-calculus as it was', async () => {
    const store = await createSeededMemoryStore()
    const days = async (courseId: string) =>
      (await store.listLectures(courseId)).map((l) => Math.round((new Date(l.scheduledAt!).getTime() - Date.now()) / DAY))
    expect(await days(EXTRA_IDS.linalg)).toEqual([-4, 3, 10])
    expect(await days(EXTRA_IDS.physics)).toEqual([5, 12])
    expect(await days(EXTRA_IDS.methods)).toEqual([-84, -70, -56]) // 12, 10 and 8 weeks ago
    expect((await store.listLectures(SEED_IDS.course)).map((l) => l.id)).toEqual([SEED_IDS.lecture, SEED_IDS.lecture2])
    expect((await store.getRoadmap(SEED_IDS.lecture, 'published'))?.nodes).toEqual(DEMO_NODES)
  })

  it('publishes a roadmap of 4 to 5 concepts for every new lecture, with a key concept, a valid graph and known scenes', async () => {
    const store = await createSeededMemoryStore()
    for (const course of EXTRA_COURSES) {
      for (const lecture of course.lectures) {
        const rm = await store.getRoadmap(lecture.id, 'published')
        expect(rm, lecture.id).not.toBeNull()
        expect(rm!.nodes.length).toBeGreaterThanOrEqual(4)
        expect(rm!.nodes.length).toBeLessThanOrEqual(5)
        expect(rm!.nodes.some((n) => n.isKey)).toBe(true)
        expect(roadmapProblem(rm!.nodes, rm!.edges), lecture.id).toBeNull()
        expect(RoadmapNodeSchema.array().safeParse(rm!.nodes).success).toBe(true)
        expect(RoadmapEdgeSchema.array().safeParse(rm!.edges).success).toBe(true)
        for (const n of rm!.nodes) for (const sceneId of n.sceneIds ?? []) expect(resolveSceneId(manifest, { sceneId }).ok, `${n.id}: ${sceneId}`).toBe(true)
      }
    }
  })

  it('starts every new lecture with no seeded progress: states are derived from session records, never seeded', async () => {
    const store = await createSeededMemoryStore()
    for (const course of EXTRA_COURSES) {
      for (const lecture of course.lectures) {
        for (const student of [SEED_IDS.sam, SEED_IDS.alex]) {
          expect(await store.getStudentOverlay(student, lecture.id), `${student} ${lecture.id}`).toEqual({ addedNodes: [], nodeStates: {} })
        }
        expect(await store.listSessionsForLecture(lecture.id)).toEqual([])
      }
    }
  })

  it('lists the courses in a fixed order by created_at: pre-calculus, Linear Algebra, Physics, then the past course', async () => {
    const store = await createSeededMemoryStore()
    const times = (await store.listCourses(SEED_IDS.teacher)).map((c) => Date.parse(c.createdAt))
    expect(times[0]).toBeLessThan(times[1]!)
    expect(times[1]).toBeLessThan(times[2]!)
    expect(times[2]).toBeLessThan(times[3]!)
  })

  const allNotes = async (store: DataStore, student: string) =>
    (await Promise.all((await store.listCourses(student)).map((c) => store.listConceptNotes(c.id, student)))).flat()

  it('gives Sam concept notes in at least three courses, with every link pointing at a note he has', async () => {
    const store = await createSeededMemoryStore()
    const notes = await allNotes(store, SEED_IDS.sam)
    expect(new Set(notes.map((n) => n.courseId)).size).toBeGreaterThanOrEqual(3)
    const slugs = notes.map((n) => n.slug)
    expect(new Set(slugs).size, 'a slug is used in two courses').toBe(slugs.length)
    for (const n of notes) {
      for (const link of [...n.requires, ...n.contrastsWith]) expect(slugs, `${n.slug} -> ${link}`).toContain(link)
      expect(n.meta.sourceLectureId, n.slug).toEqual(expect.any(String))
      expect(await store.getLecture(n.meta.sourceLectureId as string), n.slug).not.toBeNull()
      expect((await store.getLecture(n.meta.sourceLectureId as string))!.courseId, n.slug).toBe(n.courseId)
      expect(['introduced', 'struggling', 'consolidated']).toContain(n.meta.state)
    }
    const methods = notes.filter((n) => n.courseId === EXTRA_IDS.methods)
    expect(methods.length).toBeGreaterThanOrEqual(6)
    expect(methods.filter((n) => n.meta.state === 'consolidated').length).toBeGreaterThan(methods.length / 2)
    expect(notes.filter((n) => n.courseId === EXTRA_IDS.linalg).map((n) => n.slug).sort()).toEqual(['linear-combinations', 'span', 'vectors'])
  })

  it('links the courses: velocity needs the derivative, span needs vectors in 2D, integration needs the limit', async () => {
    const store = await createSeededMemoryStore()
    for (const student of [SEED_IDS.sam, SEED_IDS.alex]) {
      const bySlug = new Map((await allNotes(store, student)).map((n) => [n.slug, n]))
      expect(bySlug.get('position-velocity-acceleration')?.requires, student).toContain('secant-to-tangent')
      expect(bySlug.get('basic-integration')?.requires, student).toContain('limits-intuition')
    }
    const sam = new Map((await allNotes(store, SEED_IDS.sam)).map((n) => [n.slug, n]))
    expect(sam.get('span')?.requires).toContain('vectors-2d')
  })

  it('gives Alex fewer notes than Sam, with weaker states, and keeps every link valid', async () => {
    const store = await createSeededMemoryStore()
    const sam = await allNotes(store, SEED_IDS.sam)
    const alex = await allNotes(store, SEED_IDS.alex)
    const extra = (ns: typeof sam) => ns.filter((n) => n.courseId !== SEED_IDS.course)
    expect(extra(alex).length).toBeGreaterThan(0)
    expect(extra(alex).length).toBeLessThan(extra(sam).length)
    expect(extra(alex).filter((n) => n.meta.state === 'consolidated').length).toBeLessThan(extra(sam).filter((n) => n.meta.state === 'consolidated').length)
    const slugs = alex.map((n) => n.slug)
    for (const n of alex) for (const link of n.requires) expect(slugs, `${n.slug} -> ${link}`).toContain(link)
  })

  it('seeds the same notes every time (same keys, same content), so a second seed run changes nothing', () => {
    for (const persona of ['strong', 'struggling']) {
      expect(extraNotesFor('s1', persona)).toEqual(extraNotesFor('s1', persona))
      const keys = extraNotesFor('s1', persona).map((n) => `${n.courseId}:${n.slug}`)
      expect(new Set(keys).size).toBe(keys.length)
    }
  })

  it('puts the sign convention before velocity and acceleration in the first physics roadmap', () => {
    const lecture = EXTRA_COURSES.find((c) => c.id === EXTRA_IDS.physics)!.lectures[0]!
    expect(lecture.nodes.map((n) => n.id).indexOf('sign-conventions')).toBeLessThan(lecture.nodes.map((n) => n.id).indexOf('position-velocity-acceleration'))
  })
})

// --- DataStore contract: the same behaviours on the memory store (always) and on Postgres -------------
interface Ctx {
  store: DataStore
  teacherId: string
  studentId: string
  otherStudentId: string
  courseId: string
  /** A course of another teacher. */
  otherCourseId: string
  lectureId: string
}

async function memoryCtx(): Promise<Ctx> {
  const ids = { teacherId: 't1', studentId: 's1', otherStudentId: 's2', courseId: 'c1', otherCourseId: 'c2', lectureId: 'l1' }
  const store = createMemoryStore({
    users: [
      { id: 't1', role: 'teacher', name: 'T', profile: {} },
      { id: 's1', role: 'student', name: 'S1', profile: {} },
      { id: 's2', role: 'student', name: 'S2', profile: {} },
    ],
    courses: [
      { id: 'c1', teacherId: 't1', title: 'Course', subjectType: 'math', createdAt: new Date().toISOString() },
      { id: 'c2', teacherId: 'other-teacher', title: 'Not mine', subjectType: 'math', createdAt: new Date().toISOString() },
    ],
    lectures: [{ id: 'l1', courseId: 'c1', title: 'L1', scheduledAt: null, orderIndex: 1, meta: {} }],
  })
  return { store, ...ids }
}

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL

async function pgCtx(): Promise<Ctx> {
  const { db } = createPgDb(TEST_DATABASE_URL!)
  const { createPgStoreFromDb } = await import('../server/db/pg-store')
  const run = crypto.randomUUID().slice(0, 8)
  const ids = {
    teacherId: `t-${run}`,
    studentId: `s1-${run}`,
    otherStudentId: `s2-${run}`,
    courseId: `c-${run}`,
    otherCourseId: `c2-${run}`,
    lectureId: `l-${run}`,
  }
  await db.insert(schema.users).values([
    { id: ids.teacherId, role: 'teacher', name: 'T' },
    { id: `t2-${run}`, role: 'teacher', name: 'T2' },
    { id: ids.studentId, role: 'student', name: 'S1' },
    { id: ids.otherStudentId, role: 'student', name: 'S2' },
  ])
  await db.insert(schema.courses).values([
    { id: ids.courseId, teacherId: ids.teacherId, title: 'Course' },
    { id: ids.otherCourseId, teacherId: `t2-${run}`, title: 'Not mine' },
  ])
  await db.insert(schema.lectures).values({ id: ids.lectureId, courseId: ids.courseId, title: 'L1', orderIndex: 1 })
  return { store: createPgStoreFromDb(db), ...ids }
}

const backends: Array<[string, () => Promise<Ctx>]> = [['memory store', memoryCtx]]
if (TEST_DATABASE_URL) backends.push(['pg store', pgCtx])

const msg = (sessionId: string, text: string, role: NewMessage['role'] = 'user'): NewMessage => ({
  sessionId,
  role,
  mode: 'socratic',
  modelId: null,
  content: [{ type: 'text', text }],
  uiPayload: null,
  status: 'ok',
})

const answerFor = (c: Ctx, sessionId: string, toolUseId: string): NewAnswer => ({
  sessionId,
  studentId: c.studentId,
  lectureId: c.lectureId,
  nodeId: 'secant-to-tangent',
  toolUseId,
  mode: 'socratic',
  questionKind: 'ask_check',
  correct: true,
  confidence: 90,
  dontKnow: false,
  studentText: null,
  meta: {},
})

describe.each(backends)('DataStore contract: %s', (_name, make) => {
  it('reads users, courses and lectures', async () => {
    const c = await make()
    expect((await c.store.getUser(c.studentId))?.role).toBe('student')
    expect(await c.store.getUser('nobody')).toBeNull()
    expect((await c.store.listLectures(c.courseId)).map((l) => l.id)).toEqual([c.lectureId])
    expect((await c.store.getLecture(c.lectureId))?.scheduledAt).toBeNull()
    const mine = (await c.store.listCourses(c.teacherId)).map((x) => x.id)
    expect(mine).toContain(c.courseId)
    expect(mine).not.toContain(c.otherCourseId)
    const seen = (await c.store.listCourses(c.studentId)).map((x) => x.id)
    expect(seen).toContain(c.courseId)
    expect(seen).toContain(c.otherCourseId)
  })

  it('getOrCreateSession is idempotent per (user, lecture, kind) and keeps the first mode', async () => {
    const c = await make()
    const a = await c.store.getOrCreateSession({ userId: c.studentId, lectureId: c.lectureId, kind: 'student', mode: 'visual' })
    const b = await c.store.getOrCreateSession({ userId: c.studentId, lectureId: c.lectureId, kind: 'student', mode: 'practice' })
    expect(b.id).toBe(a.id)
    expect(b.mode).toBe('visual')
    const [x, y] = await Promise.all([
      c.store.getOrCreateSession({ userId: c.otherStudentId, lectureId: c.lectureId, kind: 'student', mode: 'visual' }),
      c.store.getOrCreateSession({ userId: c.otherStudentId, lectureId: c.lectureId, kind: 'student', mode: 'visual' }),
    ])
    expect(x.id).toBe(y.id)
    const upd = await c.store.updateSession(a.id, { mode: 'socratic', currentNodeId: 'limits-intuition' })
    expect(upd).toMatchObject({ mode: 'socratic', currentNodeId: 'limits-intuition' })
    expect(await c.store.updateSession(a.id, { currentNodeId: null })).toMatchObject({ mode: 'socratic', currentNodeId: null })
  })

  it('takes the turn lock once, until unlock or until the lock is older than the ttl', async () => {
    const c = await make()
    const s = await c.store.getOrCreateSession({ userId: c.studentId, lectureId: c.lectureId, kind: 'student', mode: 'visual' })
    expect(await c.store.tryLockSession(s.id, 60_000)).toBe(true)
    expect(await c.store.tryLockSession(s.id, 60_000)).toBe(false)
    await c.store.unlockSession(s.id)
    expect(await c.store.tryLockSession(s.id, 60_000)).toBe(true)
    await new Promise((r) => setTimeout(r, 30))
    expect(await c.store.tryLockSession(s.id, 10)).toBe(true) // stale: older than 10 ms
    await expect(c.store.tryLockSession('missing', 1000)).rejects.toThrow(/unknown session/)
  })

  it('lets exactly one of many concurrent callers take the lock', async () => {
    const c = await make()
    const s = await c.store.getOrCreateSession({ userId: c.studentId, lectureId: c.lectureId, kind: 'student', mode: 'visual' })
    const results = await Promise.all(Array.from({ length: 12 }, () => c.store.tryLockSession(s.id, 60_000)))
    expect(results.filter(Boolean)).toHaveLength(1)
  })

  it('appends messages with gapless seq, also under concurrency, and updates them', async () => {
    const c = await make()
    const s = await c.store.getOrCreateSession({ userId: c.studentId, lectureId: c.lectureId, kind: 'student', mode: 'visual' })
    await Promise.all(Array.from({ length: 10 }, (_, i) => c.store.appendMessage(s.id, msg(s.id, `m${i}`))))
    const list = await c.store.listMessages(s.id)
    expect(list.map((m) => m.seq)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    const upd = await c.store.updateMessage(list[0]!.id, { status: 'partial', content: [{ type: 'text', text: 'edited' }] })
    expect(upd).toMatchObject({ status: 'partial', seq: 1 })
    expect((await c.store.listMessages(s.id))[0]!.content).toEqual([{ type: 'text', text: 'edited' }])
    await expect(c.store.appendMessage('missing', msg('missing', 'x'))).rejects.toThrow()
  })

  it('saves an answer together with its tool_result message and lists it back', async () => {
    const c = await make()
    const s = await c.store.getOrCreateSession({ userId: c.studentId, lectureId: c.lectureId, kind: 'student', mode: 'socratic' })
    await c.store.appendMessage(s.id, msg(s.id, 'question', 'assistant'))
    const res = await c.store.saveAnswerWithResult(answerFor(c, s.id, 'tu_1'), msg(s.id, 'tool_result'))
    expect(res.message.seq).toBe(2)
    expect(res.answer.toolUseId).toBe('tu_1')
    expect(await c.store.listAnswers({ studentId: c.studentId, lectureId: c.lectureId, nodeId: 'secant-to-tangent' })).toHaveLength(1)
    expect(await c.store.listAnswers({ studentId: c.studentId, lectureId: c.lectureId, nodeId: 'other' })).toHaveLength(0)
    expect(await c.store.listAnswersForLecture(c.lectureId)).toHaveLength(1)
  })

  it('rejects a second answer for the same tool_use and leaves the transcript untouched', async () => {
    const c = await make()
    const s = await c.store.getOrCreateSession({ userId: c.studentId, lectureId: c.lectureId, kind: 'student', mode: 'socratic' })
    await c.store.saveAnswerWithResult(answerFor(c, s.id, 'tu_dup'), msg(s.id, 'first'))
    await expect(c.store.saveAnswerWithResult(answerFor(c, s.id, 'tu_dup'), msg(s.id, 'second'))).rejects.toThrow(/duplicate answer for toolUseId tu_dup/)
    expect((await c.store.listMessages(s.id)).map((m) => m.seq)).toEqual([1])
    expect(await c.store.listAnswers({ studentId: c.studentId, lectureId: c.lectureId })).toHaveLength(1)
  })

  it('writes the anchor message only for the caller that creates the session, also under concurrency', async () => {
    const c = await make()
    const input = { userId: c.studentId, lectureId: c.lectureId, kind: 'student' as const, mode: 'visual' as const }
    const sessions = await Promise.all(
      ['a', 'b', 'c', 'd'].map((x) => c.store.getOrCreateSession({ ...input, initialMessage: msg('ignored', `anchor-${x}`) })),
    )
    expect(new Set(sessions.map((s) => s.id)).size).toBe(1)
    const list = await c.store.listMessages(sessions[0]!.id)
    expect(list).toHaveLength(1)
    expect(list[0]!.seq).toBe(1)
    await c.store.getOrCreateSession({ ...input, initialMessage: msg('ignored', 'late') })
    expect(await c.store.listMessages(sessions[0]!.id)).toHaveLength(1)
  })

  it('versions the draft roadmap and publishes it with or without the teacher edit', async () => {
    const c = await make()
    const node = (id: string) => ({ id, title: id, summary: '', isKey: true })
    expect(await c.store.getRoadmap(c.lectureId, 'draft')).toBeNull()
    await expect(c.store.publishRoadmap(c.lectureId)).rejects.toThrow(/no draft/)
    const d1 = await c.store.saveDraftRoadmap(c.lectureId, [node('a')], [])
    const d2 = await c.store.saveDraftRoadmap(c.lectureId, [node('a'), node('b')], [{ from: 'a', to: 'b' }])
    expect([d1.version, d2.version]).toEqual([1, 2])
    const p1 = await c.store.publishRoadmap(c.lectureId)
    expect(p1).toMatchObject({ status: 'published', version: 1 })
    expect(p1.nodes.map((n) => n.id)).toEqual(['a', 'b'])
    const p2 = await c.store.publishRoadmap(c.lectureId, { nodes: [node('z')], edges: [] })
    expect(p2.version).toBe(2)
    expect((await c.store.getRoadmap(c.lectureId, 'published'))!.nodes.map((n) => n.id)).toEqual(['z'])
  })

  it('stores student overlays and lists them per lecture', async () => {
    const c = await make()
    expect(await c.store.getStudentOverlay(c.studentId, c.lectureId)).toEqual({ addedNodes: [], nodeStates: {} })
    const overlay = {
      addedNodes: [{ id: 'pre', title: 'Pre', attachesTo: 'a', reason: 'gap', addedAt: '2026-11-28T00:00:00.000Z' }],
      nodeStates: { a: 'struggling' as const },
    }
    await c.store.saveStudentOverlay(c.studentId, c.lectureId, overlay)
    await c.store.saveStudentOverlay(c.studentId, c.lectureId, { ...overlay, nodeStates: { a: 'consolidated' } })
    expect((await c.store.getStudentOverlay(c.studentId, c.lectureId)).nodeStates).toEqual({ a: 'consolidated' })
    expect(await c.store.listOverlaysForLecture(c.lectureId)).toEqual([
      { studentId: c.studentId, overlay: { ...overlay, nodeStates: { a: 'consolidated' } } },
    ])
  })

  it('upserts concept notes by (course, student, slug)', async () => {
    const c = await make()
    const note = {
      courseId: c.courseId, studentId: c.studentId, slug: 'limit', title: 'Limit', aliases: ['lim'], parentSlug: null,
      requires: [], contrastsWith: [], exerciseTypes: [], markdown: 'v1', status: 'active', meta: {},
    }
    const a = await c.store.upsertConceptNote(note)
    const b = await c.store.upsertConceptNote({ ...note, markdown: 'v2' })
    expect(b.id).toBe(a.id)
    const list = await c.store.listConceptNotes(c.courseId, c.studentId)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ markdown: 'v2', aliases: ['lim'] })
    expect(await c.store.listConceptNotes(c.courseId, c.otherStudentId)).toEqual([])
  })

  it('logs turns', async () => {
    const c = await make()
    const s = await c.store.getOrCreateSession({ userId: c.studentId, lectureId: c.lectureId, kind: 'student', mode: 'visual' })
    await c.store.appendTurnLog({
      sessionId: s.id, userId: c.studentId, mode: 'visual', conceptId: null, modelId: 'm', toolCalls: [{ name: 'show_visual' }],
      toolErrors: [], guardBlocks: [], visualIds: ['calc-derivative-tangent'], pressure: { level: 1 },
      inputTokens: 10, cachedTokens: 5, outputTokens: 3, latencyMs: 120, status: 'ok',
    })
    const logs = await c.store.listTurnLogs(s.id)
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ visualIds: ['calc-derivative-tangent'], pressure: { level: 1 }, toolCalls: [{ name: 'show_visual' }] })
  })

  describe('retrieval', () => {
    const chunk = (i: number, content: string) => ({ chunkIndex: i, pageNum: i + 1, content })

    it('ranks the better match first, replaces chunks, scopes to the lecture and falls back to substrings', async () => {
      const c = await make()
      const doc = await c.store.createDocument({
        lectureId: c.lectureId, kind: 'slides', filename: 'slides.pdf', storageKey: 'k', status: 'ready', meta: {},
      })
      await c.store.insertChunks(doc.id, c.lectureId, [
        chunk(0, 'Functions assign one output to each input.'),
        chunk(1, 'The secant slope of f is the average rate of change; the secant line joins two points.'),
        chunk(2, 'A tangent line touches the graph at one point.'),
      ])
      const hits = await c.store.searchChunks(c.lectureId, 'secant slope', 5)
      expect(hits[0]).toMatchObject({ chunkIndex: 1, filename: 'slides.pdf', pageNum: 2 })
      expect(hits.every((h) => h.rank > 0)).toBe(true)
      // Substring fallback: "tang" is no word, so full-text finds nothing and the substring match answers.
      expect((await c.store.searchChunks(c.lectureId, 'tang', 5)).map((h) => h.chunkIndex)).toEqual([2])
      expect(await c.store.searchChunks(c.lectureId, 'zzzzz', 5)).toEqual([])
      expect(await c.store.searchChunks(c.lectureId, '   ', 5)).toEqual([])
      expect(await c.store.searchChunks('another-lecture', 'secant', 5)).toEqual([])
      expect(await c.store.searchChunks(c.lectureId, 'point', 1)).toHaveLength(1)
      await c.store.insertChunks(doc.id, c.lectureId, [chunk(0, 'Only the limit remains.')])
      expect(await c.store.searchChunks(c.lectureId, 'secant', 5)).toEqual([])
      expect((await c.store.listDocuments(c.lectureId)).map((d) => d.id)).toEqual([doc.id])
      expect((await c.store.getDocument(doc.id))?.filename).toBe('slides.pdf')
    })
  })
})

describe.skipIf(!TEST_DATABASE_URL)('pg store only', () => {
  it('rolls the answer back when the tool_result message cannot be written (atomic answer + tool_result)', async () => {
    const c = await pgCtx()
    const s = await c.store.getOrCreateSession({ userId: c.studentId, lectureId: c.lectureId, kind: 'student', mode: 'socratic' })
    // Postgres jsonb rejects \u0000, so the message insert fails after the answer row was already inserted.
    await expect(c.store.saveAnswerWithResult(answerFor(c, s.id, 'tu_x'), msg(s.id, 'bad\u0000text'))).rejects.toBeDefined()
    expect(await c.store.listAnswers({ studentId: c.studentId, lectureId: c.lectureId })).toEqual([])
    expect(await c.store.listMessages(s.id)).toEqual([])
  })
})
