/**
 * Demo seed (`pnpm db:seed`), idempotent: run it twice and nothing changes except the lecture date, which is
 * moved to "now + 24 h" on every run so the demo always reads "lecture tomorrow".
 * Fixed ids (readable slugs) make every row an upsert. No binary files are committed: the slide and exam
 * documents are text written here; their `storageKey` points at a path that does not exist on disk.
 */
import { pathToFileURL } from 'node:url'
import { sql } from 'drizzle-orm'
import type { User } from '../../shared/core'
import type { Roadmap, RoadmapEdge, RoadmapNode } from '../../shared/roadmap'
import { chunkPages } from '../ingestion/ingest'
import { createMemoryStore } from './memory-store'
import { createPgDb, createPgStoreFromDb, type Db } from './pg-store'
import type { Course, DataStore, DocumentKind, Lecture, NewConceptNote } from './ports'
import * as t from './schema'

export const SEED_IDS = {
  teacher: 'prof-mueller',
  alex: 'student-alex',
  sam: 'student-sam',
  course: 'course-precalc',
  lecture: 'lecture-precalc-1',
  slides: 'doc-precalc-1-slides',
  exam: 'doc-precalc-1-exam',
} as const

export const DEMO_USERS: User[] = [
  { id: SEED_IDS.teacher, role: 'teacher', name: 'Prof. Müller', profile: { label: 'Teacher' } },
  {
    id: SEED_IDS.alex,
    role: 'student',
    name: 'Alex',
    profile: { label: 'Student: Alex (strong)', persona: 'strong', note: 'Quick, confident, usually right; needs depth, not repetition.' },
  },
  {
    id: SEED_IDS.sam,
    role: 'student',
    name: 'Sam',
    profile: { label: 'Student: Sam (struggling)', persona: 'struggling', note: 'Shaky on functions and graphs; skips steps, guesses on checks.' },
  },
]

const demoCourse = (): Course => ({
  id: SEED_IDS.course,
  teacherId: SEED_IDS.teacher,
  title: 'Pre-Calculus: Preparing for Calculus',
  subjectType: 'math',
  createdAt: new Date().toISOString(),
})

const demoLecture = (): Lecture => ({
  id: SEED_IDS.lecture,
  courseId: SEED_IDS.course,
  title: 'Limits & Derivatives Intuition',
  scheduledAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
  orderIndex: 1,
  meta: {},
})

/** Scene ids are `id` or `interactiveLab` values from public/visuals/manifest.json (checked in tests/data.test.ts). */
export const DEMO_NODES: RoadmapNode[] = [
  {
    id: 'functions-and-graphs',
    title: 'Functions and graphs',
    summary: 'Read a function as a machine and its graph as the picture of every input-output pair; spot slope, curvature and periodic behaviour.',
    isKey: false,
    sceneIds: ['precalc-functions-and-graphs', 'function-machine'],
  },
  {
    id: 'average-rate-of-change',
    title: 'Average rate of change',
    summary: 'The slope of the secant line between two points of a graph: change in output divided by change in input.',
    isKey: true,
    sceneIds: ['precalc-average-rate-of-change', 'secant-interval'],
  },
  {
    id: 'limits-intuition',
    title: 'Limits: what a value approaches',
    summary: 'What a quantity gets closer and closer to as the input approaches a point, even when the point itself is never reached.',
    isKey: true,
    sceneIds: ['precalc-limits-intuition', 'limits-approach'],
  },
  {
    id: 'secant-to-tangent',
    title: 'From secant to tangent',
    summary: 'Shrink the gap h between two points: the secant slopes approach one number, the slope of the tangent line, which is the derivative.',
    isKey: true,
    sceneIds: ['calc-derivative-tangent', 'derivative'],
  },
]

export const DEMO_EDGES: RoadmapEdge[] = [
  { from: 'functions-and-graphs', to: 'average-rate-of-change' },
  { from: 'average-rate-of-change', to: 'limits-intuition' },
  { from: 'limits-intuition', to: 'secant-to-tangent' },
]

export const SLIDE_PAGES = [
  `Lecture 1: Limits and derivatives, the intuition
Today's question: how fast is something changing at one exact moment? A speedometer answers it with a single number, but speed is defined over an interval of time. Calculus resolves this with the idea of a limit.`,
  `Functions and graphs
A function f assigns to every input x exactly one output f(x). The graph is the set of points (x, f(x)). Slope tells us how steeply the graph rises: a positive slope means f increases, a negative slope means f decreases, and a slope of zero means the graph is momentarily flat.`,
  `Average rate of change
For two inputs a and b, the average rate of change of f is (f(b) - f(a)) / (b - a): rise over run. Geometrically it is the secant slope, the slope of the straight line through the points (a, f(a)) and (b, f(b)). Example: f(x) = x^2 between x = 1 and x = 3 has secant slope (9 - 1) / 2 = 4.`,
  `Limits: what a value approaches
We write lim x->c g(x) = L when g(x) gets arbitrarily close to L as x gets close to c, from either side. The value of g at c itself does not matter, and g(c) may not even exist. Example: (x^2 - 1) / (x - 1) is undefined at x = 1 but equals x + 1 elsewhere, so its limit at 1 is 2.`,
  `From secant to tangent
Fix a point a and let the second point be a + h. The secant slope is (f(a + h) - f(a)) / h. Let h shrink towards 0: the secant line rotates and settles into the tangent line. The number the secant slope approaches is the slope of the tangent, called the derivative f'(a). For f(x) = x^2 at a = 2 the secant slope is 4 + h, which approaches 4.`,
  `Common mistakes
Dividing by h before simplifying gives 0/0, which is not a number: simplify first, then let h go to 0. A limit is not "plug in the value": the limit can exist where the function is undefined. A secant slope is an average over an interval; the tangent slope is the rate at one instant.`,
]

export const EXAM_QUESTIONS = [
  {
    id: 'exam-q1',
    topics: ['average-rate-of-change'],
    points: 4,
    statement:
      'Let f(x) = x^2. (a) Compute the average rate of change of f between x = 1 and x = 3. (b) What does this number mean geometrically on the graph of f?',
    teacherSolution:
      '(a) (f(3) - f(1)) / (3 - 1) = (9 - 1) / 2 = 4. (b) It is the slope of the secant line through the points (1, 1) and (3, 9).',
    hints: ['Write the formula for the average rate of change first.', 'Which line passes through two points of a graph?'],
  },
  {
    id: 'exam-q2',
    topics: ['limits-intuition', 'secant-to-tangent'],
    points: 6,
    statement:
      'For f(x) = x^2, the secant slope through (2, f(2)) and (2 + h, f(2 + h)) equals 4 + h. (a) What number does this slope approach as h goes to 0? (b) What does that number represent for the graph of f at x = 2?',
    teacherSolution:
      '(a) 4 + h approaches 4 as h goes to 0. (b) It is the slope of the tangent line to the graph at x = 2, that is the derivative f\'(2) = 4.',
    hints: ['What happens to 4 + h when h becomes very small?', 'Think of the secant line as the second point slides towards the first.'],
  },
]

const NOTE_DEFS: Array<Pick<NewConceptNote, 'slug' | 'title' | 'aliases' | 'requires' | 'contrastsWith' | 'exerciseTypes'> & { body: string; slip: string }> = [
  {
    slug: 'functions-and-graphs',
    title: 'Functions and graphs',
    aliases: ['function', 'graph of a function'],
    requires: [],
    contrastsWith: [],
    exerciseTypes: ['read-a-graph'],
    body: 'A function sends each input x to exactly one output f(x); its graph is the set of points (x, f(x)).',
    slip: 'Confuses f(x) with the graph itself and loses track of which axis is the input.',
  },
  {
    slug: 'average-rate-of-change',
    title: 'Average rate of change',
    aliases: ['secant slope', 'difference quotient'],
    requires: ['functions-and-graphs'],
    contrastsWith: ['secant-to-tangent'],
    exerciseTypes: ['compute-secant-slope'],
    body: 'The average rate of change of f from a to b is (f(b) - f(a)) / (b - a), the slope of the secant line through both points.',
    slip: 'Swaps the order of subtraction in numerator and denominator, flipping the sign.',
  },
  {
    slug: 'limits-intuition',
    title: 'Limits: what a value approaches',
    aliases: ['limit', 'approaching a value'],
    requires: ['functions-and-graphs'],
    contrastsWith: [],
    exerciseTypes: ['evaluate-limit'],
    body: 'The limit of g(x) as x approaches c is the value g(x) gets arbitrarily close to; g(c) itself may be undefined.',
    slip: 'Treats a limit as "plug in x = c" and gets stuck when that gives 0/0.',
  },
  {
    slug: 'secant-to-tangent',
    title: 'From secant to tangent',
    aliases: ['derivative as a limit', 'tangent slope'],
    requires: ['average-rate-of-change', 'limits-intuition'],
    contrastsWith: ['average-rate-of-change'],
    exerciseTypes: ['limit-of-difference-quotient'],
    body: 'As the gap h shrinks, the secant slope (f(a + h) - f(a)) / h approaches the tangent slope: the derivative f\'(a).',
    slip: 'Sets h = 0 before simplifying and concludes the slope is undefined.',
  },
]

/** Concept notes of one student; `struggling` adds the known slips (Sam's persona), for any student id (demo sandboxes too). */
export function notesFor(studentId: string, struggling: boolean = studentId === SEED_IDS.sam): NewConceptNote[] {
  return NOTE_DEFS.map(({ body, slip, ...def }) => ({
    ...def,
    courseId: SEED_IDS.course,
    studentId,
    parentSlug: null,
    markdown: `${body}${struggling ? `\n\nKnown slip: ${slip}` : ''}`,
    status: 'active',
    meta: { seeded: true },
  }))
}

interface SeedDocument {
  id: string
  kind: DocumentKind
  filename: string
  meta: Record<string, unknown>
  pages: Array<{ pageNum: number; text: string }>
}

const SEED_DOCUMENTS: SeedDocument[] = [
  {
    id: SEED_IDS.slides,
    kind: 'slides',
    filename: 'lecture-1-limits-and-derivatives.pdf',
    meta: { seeded: true },
    pages: SLIDE_PAGES.map((text, i) => ({ pageNum: i + 1, text })),
  },
  {
    id: SEED_IDS.exam,
    kind: 'exam',
    filename: 'past-exam-precalculus-limits.pdf',
    meta: { seeded: true, questions: EXAM_QUESTIONS },
    pages: [
      {
        pageNum: 1,
        text: EXAM_QUESTIONS.map((q, i) => `Question ${i + 1} (${q.points} points). ${q.statement}`).join('\n\n'),
      },
    ],
  },
]

const storageKey = (d: SeedDocument) => `seed/${SEED_IDS.lecture}/${d.filename}`

/** Seed (or refresh) the demo into Postgres. Safe to run any number of times. */
export async function seedPostgres(db: Db): Promise<void> {
  const store = createPgStoreFromDb(db)
  const course = demoCourse()
  const lecture = demoLecture()

  await db.transaction(async (tx) => {
    for (const u of DEMO_USERS) {
      await tx
        .insert(t.users)
        .values(u)
        .onConflictDoUpdate({ target: t.users.id, set: { role: u.role, name: u.name, profile: u.profile } })
    }
    await tx
      .insert(t.courses)
      .values({ id: course.id, teacherId: course.teacherId, title: course.title, subjectType: course.subjectType })
      .onConflictDoUpdate({ target: t.courses.id, set: { title: course.title, teacherId: course.teacherId, subjectType: course.subjectType } })
    await tx
      .insert(t.lectures)
      .values({
        id: lecture.id,
        courseId: lecture.courseId,
        title: lecture.title,
        scheduledAt: new Date(lecture.scheduledAt!),
        orderIndex: lecture.orderIndex,
        meta: lecture.meta,
      })
      .onConflictDoUpdate({
        target: t.lectures.id,
        set: { title: lecture.title, scheduledAt: new Date(lecture.scheduledAt!), orderIndex: lecture.orderIndex },
      })
    // Published roadmap: same content every run, so the version stays put once created.
    await tx
      .insert(t.roadmaps)
      .values({ lectureId: lecture.id, status: 'published', version: 1, nodes: DEMO_NODES, edges: DEMO_EDGES })
      .onConflictDoUpdate({
        target: [t.roadmaps.lectureId, t.roadmaps.status],
        set: { nodes: DEMO_NODES, edges: DEMO_EDGES, updatedAt: sql`now()` },
      })
    for (const d of SEED_DOCUMENTS) {
      await tx
        .insert(t.documents)
        .values({ id: d.id, lectureId: lecture.id, kind: d.kind, filename: d.filename, storageKey: storageKey(d), status: 'ready', meta: d.meta })
        .onConflictDoUpdate({ target: t.documents.id, set: { filename: d.filename, storageKey: storageKey(d), status: 'ready', meta: d.meta } })
    }
  })

  for (const d of SEED_DOCUMENTS) {
    await store.insertChunks(d.id, lecture.id, chunkPages(d.pages).chunks)
  }
  for (const s of [SEED_IDS.alex, SEED_IDS.sam]) {
    for (const note of notesFor(s)) await store.upsertConceptNote(note)
  }
}

/** The same demo in an in-memory store: for tests and for running the server without Postgres. */
export async function createSeededMemoryStore(): Promise<DataStore> {
  const roadmap: Roadmap = {
    lectureId: SEED_IDS.lecture,
    status: 'published',
    version: 1,
    nodes: DEMO_NODES,
    edges: DEMO_EDGES,
    updatedAt: new Date().toISOString(),
  }
  const store = createMemoryStore({ users: DEMO_USERS, courses: [demoCourse()], lectures: [demoLecture()], roadmaps: [roadmap] })
  for (const d of SEED_DOCUMENTS) {
    const row = await store.createDocument({
      lectureId: SEED_IDS.lecture,
      kind: d.kind,
      filename: d.filename,
      storageKey: storageKey(d),
      status: 'ready',
      meta: d.meta,
    })
    await store.insertChunks(row.id, SEED_IDS.lecture, chunkPages(d.pages).chunks)
  }
  for (const s of [SEED_IDS.alex, SEED_IDS.sam]) {
    for (const note of notesFor(s)) await store.upsertConceptNote(note)
  }
  return store
}

async function main(): Promise<void> {
  await import('../env') // loads .env
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('db:seed needs DATABASE_URL (e.g. postgres://vitruvian:vitruvian@localhost:5432/vitruvian). Run `docker compose up -d db && pnpm db:push` first.')
    process.exitCode = 1
    return
  }
  const { db, close } = createPgDb(url)
  try {
    await seedPostgres(db)
    console.log('seeded: 3 users, 1 course, 1 lecture, 1 published roadmap (4 nodes), 2 documents, concept notes for both students')
  } finally {
    await close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: unknown) => {
    console.error(e)
    process.exitCode = 1
  })
}
