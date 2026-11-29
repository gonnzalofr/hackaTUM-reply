/**
 * Demo seed (`pnpm db:seed`), idempotent: run it twice and nothing changes except the lecture dates, which move on
 * every run so the demo always reads "lecture 1 tomorrow" (now + 24 h) and "lecture 2 a week after it" (now + 8 days).
 * Lecture 2 follows lecture 1 in the same course: the students' concept notes come from lecture 1, so opening lecture 2
 * shows the tutor reading them (see `relatedNotes` in server/knowledge/notes.ts).
 * Fixed ids (readable slugs) make every row an upsert. No binary files are committed: the slide and exam
 * documents are text written here; their `storageKey` points at a path that does not exist on disk.
 * Three more courses (Linear Algebra I, Physics I, the past Mathematical Methods) and the students' notes on them are defined in `seed-extra.ts` and seeded after this one.
 */
import { pathToFileURL } from 'node:url'
import { sql } from 'drizzle-orm'
import type { NodeState, User } from '../../shared/core'
import type { Roadmap, RoadmapEdge, RoadmapNode } from '../../shared/roadmap'
import { chunkPages } from '../ingestion/ingest'
import { createMemoryStore } from './memory-store'
import { createPgDb, createPgStoreFromDb, type Db } from './pg-store'
import type { Course, DataStore, DocumentKind, Lecture, NewConceptNote } from './ports'
import * as t from './schema'
import { COURSE_ORDER_STEP_MS, EXTRA_COURSES, extraLectureDate, extraNotesFor } from './seed-extra'

export const SEED_IDS = {
  teacher: 'prof-mueller',
  alex: 'student-alex',
  sam: 'student-sam',
  course: 'course-precalc',
  lecture: 'lecture-precalc-1',
  lecture2: 'lecture-precalc-2',
  slides: 'doc-precalc-1-slides',
  exam: 'doc-precalc-1-exam',
  slides2: 'doc-precalc-2-slides',
  exam2: 'doc-precalc-2-exam',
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

const demoCourse = (now: number = Date.now()): Course => ({
  id: SEED_IDS.course,
  teacherId: SEED_IDS.teacher,
  title: 'Pre-Calculus: Preparing for Calculus',
  subjectType: 'math',
  createdAt: new Date(now).toISOString(),
})

const DAY_MS = 24 * 3600 * 1000

const demoLectures = (): Lecture[] => [
  {
    id: SEED_IDS.lecture,
    courseId: SEED_IDS.course,
    title: 'Limits & Derivatives Intuition',
    scheduledAt: new Date(Date.now() + DAY_MS).toISOString(),
    orderIndex: 1,
    meta: {},
  },
  {
    id: SEED_IDS.lecture2,
    courseId: SEED_IDS.course,
    title: 'The Derivative as a Function',
    scheduledAt: new Date(Date.now() + 8 * DAY_MS).toISOString(),
    orderIndex: 2,
    meta: {},
  },
]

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
      'Let $f(x) = x^2$. (a) Compute the average rate of change of $f$ between $x = 1$ and $x = 3$. (b) What does this number mean geometrically on the graph of $f$?',
    teacherSolution:
      '(a) $\\frac{f(3) - f(1)}{3 - 1} = \\frac{9 - 1}{2} = 4$. (b) It is the slope of the secant line through the points $(1, 1)$ and $(3, 9)$.',
    hints: ['Write the formula for the average rate of change first.', 'Which line passes through two points of a graph?'],
  },
  {
    id: 'exam-q2',
    topics: ['limits-intuition', 'secant-to-tangent'],
    points: 6,
    statement:
      'For $f(x) = x^2$, the secant slope through $(2, f(2))$ and $(2 + h, f(2 + h))$ equals $4 + h$. (a) What number does this slope approach as $h$ goes to $0$? (b) What does that number represent for the graph of $f$ at $x = 2$?',
    teacherSolution:
      '(a) $4 + h$ approaches $4$ as $h$ goes to $0$. (b) It is the slope of the tangent line to the graph at $x = 2$, that is the derivative $f\'(2) = 4$.',
    hints: ['What happens to $4 + h$ when $h$ becomes very small?', 'Think of the secant line as the second point slides towards the first.'],
  },
  {
    id: 'exam-q3',
    topics: ['functions-and-graphs', 'average-rate-of-change'],
    points: 4,
    statement:
      'Let $g(x) = \\frac{1}{x}$. (a) Compute the average rate of change of $g$ on the interval $[1, 4]$. (b) What does the sign of your answer say about the graph of $g$ on that interval?',
    teacherSolution:
      '(a) $\\frac{g(4) - g(1)}{4 - 1} = \\frac{\\frac{1}{4} - 1}{3} = -\\frac{1}{4}$. (b) It is negative: the secant line falls, so on average $g$ decreases from $x = 1$ to $x = 4$.',
    hints: ['Evaluate $g$ at both endpoints first.', 'A negative slope means the line goes which way?'],
  },
  {
    id: 'exam-q4',
    topics: ['limits-intuition'],
    points: 5,
    statement:
      'Consider $h(x) = \\frac{x^2 - 9}{x - 3}$. (a) Why can you not find $\\lim_{x \\to 3} h(x)$ by substituting $x = 3$? (b) Compute the limit.',
    teacherSolution:
      '(a) Substituting gives $\\frac{0}{0}$, which is not a number; $h(3)$ is undefined. (b) For $x \\neq 3$, $h(x) = \\frac{(x - 3)(x + 3)}{x - 3} = x + 3$, so the limit is $3 + 3 = 6$.',
    hints: ['What do numerator and denominator give at $x = 3$?', 'Factor the numerator as a difference of squares.'],
  },
  {
    id: 'exam-q5',
    topics: ['limits-intuition'],
    points: 5,
    statement:
      'Let $p(x) = x + 1$ for $x < 2$ and $p(x) = x^2$ for $x \\geq 2$. (a) Find the limits of $p(x)$ as $x$ approaches $2$ from the left and from the right. (b) Does $\\lim_{x \\to 2} p(x)$ exist? Explain.',
    teacherSolution:
      '(a) From the left $p(x) = x + 1 \\to 3$; from the right $p(x) = x^2 \\to 4$. (b) No: the two one-sided limits differ ($3 \\neq 4$), so the graph jumps at $x = 2$ and the limit does not exist, even though $p(2) = 4$ is defined.',
    hints: ['Use the piece that applies on each side of $x = 2$.', 'A two-sided limit needs both sides to approach the same number.'],
  },
  {
    id: 'exam-q6',
    topics: ['secant-to-tangent'],
    points: 6,
    statement:
      'Let $f(x) = x^2$ and $a = 3$. (a) Simplify the secant slope $\\frac{f(3 + h) - f(3)}{h}$ for $h \\neq 0$. (b) Use it to find the slope of the tangent line at $x = 3$.',
    teacherSolution:
      '(a) $\\frac{(3 + h)^2 - 9}{h} = \\frac{6h + h^2}{h} = 6 + h$. (b) As $h$ goes to $0$ the secant slope $6 + h$ approaches $6$, so the tangent slope at $x = 3$ is $f\'(3) = 6$.',
    hints: ['Expand $(3 + h)^2$ before dividing.', 'Simplify first, then let $h$ shrink.'],
  },
]

/**
 * Lecture 2 builds on lecture 1. A roadmap has no cross-lecture edges, so the link is in the prose: each summary
 * names the lecture 1 concept it builds on, and the notes relevance filter picks those notes up by title and alias.
 */
export const DEMO_NODES_2: RoadmapNode[] = [
  {
    id: 'derivative-as-a-function',
    title: 'The derivative as a function',
    summary:
      'Slide the point along the graph: the tangent slope from lecture 1, taken at every input x, is a new function f\'(x) that tells the slope of f everywhere.',
    isKey: true,
    sceneIds: ['calc-derivative-tangent'],
  },
  {
    id: 'power-rule',
    title: 'The power rule',
    summary:
      'The derivative of x^n is n x^(n-1). It comes from simplifying the difference quotient before letting h go to 0, the same simplify-first step as the limit in lecture 1.',
    isKey: true,
    sceneIds: ['calc-derivative-tangent'],
  },
  {
    id: 'sum-and-constant-rules',
    title: 'Sum and constant-multiple rules',
    summary: 'Differentiate a polynomial term by term: the derivative of a sum is the sum of the derivatives, and a constant factor stays in front.',
    isKey: false,
    sceneIds: ['derivative'],
  },
  {
    id: 'reading-the-graph-of-f-prime',
    title: 'Reading f\' from the graph of f',
    summary: 'Where f rises, f\' is positive; where the graph is momentarily flat, f\' is zero; where f falls, f\' is negative. Sketch f\' from the slopes of the graph.',
    isKey: true,
    sceneIds: ['calc-derivative-tangent'],
  },
]

export const DEMO_EDGES_2: RoadmapEdge[] = [
  { from: 'derivative-as-a-function', to: 'power-rule' },
  { from: 'power-rule', to: 'sum-and-constant-rules' },
  { from: 'derivative-as-a-function', to: 'reading-the-graph-of-f-prime' },
]

export const SLIDE_PAGES_2 = [
  `Lecture 2: The derivative as a function
Last time we found the slope of the tangent at one chosen point. Today we stop choosing: we ask for that slope at every point at once, and the answer is a new function.`,
  `From a number to a function
For each x, the derivative f'(x) is the limit of (f(x + h) - f(x)) / h as h goes to 0, the same tangent slope as in lecture 1. Because it exists for every x we look at, f' is itself a function: feed it an input, get the slope of f there. For f(x) = x^2 the difference quotient is 2x + h, so f'(x) = 2x.`,
  `The power rule
For f(x) = x^n, expand f(x + h) and simplify the difference quotient: every term has a factor h, and after dividing by it only n x^(n-1) survives as h goes to 0. So the derivative of x^n is n x^(n-1). Examples: x^3 becomes 3x^2, x^5 becomes 5x^4, and x itself becomes 1.`,
  `Sum and constant-multiple rules
The derivative of f + g is f' + g', and the derivative of c f is c f' for a constant c. A constant on its own has slope 0. Together with the power rule this differentiates any polynomial term by term: 3x^2 - 5x + 7 has derivative 6x - 5.`,
  `Reading f' from the graph of f
Where the graph of f climbs, f' is positive; where it falls, f' is negative; where the graph is momentarily flat, a peak or a valley, f' is zero. You can sketch f' without a formula: read the slope of f at a few places and plot those numbers.`,
  `Common mistakes
The power rule lowers the exponent by one and brings the old exponent down in front: the derivative of x^3 is 3x^2, not x^2 and not 3x^3. A constant term disappears when you differentiate it. f'(a) is a number, f' is a function: do not mix the two.`,
]

export const EXAM_QUESTIONS_2 = [
  {
    id: 'exam2-q1',
    topics: ['power-rule', 'derivative-as-a-function'],
    points: 4,
    statement: 'Let $f(x) = x^3$. (a) Find $f\'(x)$. (b) Compute $f\'(2)$ and say what it means for the graph of $f$ at $x = 2$.',
    teacherSolution: '(a) By the power rule $f\'(x) = 3x^2$. (b) $f\'(2) = 3 \\cdot 4 = 12$: the tangent line to the graph at $x = 2$ has slope $12$.',
    hints: ['Bring the exponent down in front and lower it by one.', 'What does $f\'(a)$ measure on the graph?'],
  },
  {
    id: 'exam2-q2',
    topics: ['sum-and-constant-rules', 'reading-the-graph-of-f-prime'],
    points: 6,
    statement: 'Let $f(x) = 3x^2 - 5x + 7$. (a) Find $f\'(x)$. (b) At which $x$ is the graph of $f$ momentarily flat?',
    teacherSolution: '(a) $f\'(x) = 6x - 5$, term by term (the constant $7$ disappears). (b) The graph is flat where $f\'(x) = 0$, that is $6x - 5 = 0$, so $x = \\frac{5}{6}$.',
    hints: ['Differentiate each term separately.', 'What is the slope of a flat part of the graph?'],
  },
  {
    id: 'exam2-q3',
    topics: ['derivative-as-a-function'],
    points: 5,
    statement:
      'Let $f(x) = x^2 + x$. (a) Simplify the difference quotient $\\frac{f(x + h) - f(x)}{h}$ for $h \\neq 0$. (b) Use it to find $f\'(x)$ as a function of $x$.',
    teacherSolution:
      '(a) $\\frac{(x + h)^2 + (x + h) - x^2 - x}{h} = \\frac{2xh + h^2 + h}{h} = 2x + 1 + h$. (b) As $h$ goes to $0$ this approaches $2x + 1$, so $f\'(x) = 2x + 1$.',
    hints: ['Expand $f(x + h)$ and cancel what you can before dividing.', 'Which term still depends on $h$?'],
  },
  {
    id: 'exam2-q4',
    topics: ['power-rule', 'sum-and-constant-rules'],
    points: 4,
    statement: 'Let $f(x) = x^4 - 2x^3$. (a) Find $f\'(x)$. (b) Compute $f\'(1)$ and say whether $f$ is rising or falling at $x = 1$.',
    teacherSolution:
      '(a) $f\'(x) = 4x^3 - 6x^2$, by the power rule term by term. (b) $f\'(1) = 4 - 6 = -2 < 0$, so the graph of $f$ is falling at $x = 1$.',
    hints: ['Apply the power rule to each term and keep the constant factor $-2$ in front.', 'What does a negative slope tell you about the graph?'],
  },
  {
    id: 'exam2-q5',
    topics: ['reading-the-graph-of-f-prime', 'power-rule'],
    points: 6,
    statement:
      'Let $f(x) = x^3 - 3x$. (a) Find all $x$ where the graph of $f$ is momentarily flat. (b) On which intervals is $f$ increasing, and on which is it decreasing?',
    teacherSolution:
      '(a) $f\'(x) = 3x^2 - 3 = 0$ gives $x = -1$ and $x = 1$. (b) $f\'(x) > 0$ for $x < -1$ and $x > 1$, so $f$ increases there; $f\'(x) < 0$ for $-1 < x < 1$, so $f$ decreases there.',
    hints: ['Flat means the slope is zero: solve $f\'(x) = 0$.', 'Test the sign of $f\'$ at one point in each interval between the flat points.'],
  },
]

const NOTE_DEFS: Array<Pick<NewConceptNote, 'slug' | 'title' | 'aliases' | 'requires' | 'contrastsWith' | 'exerciseTypes'> & { body: string; slip: string; state: { strong: NodeState; struggling: NodeState } }> = [
  {
    slug: 'functions-and-graphs',
    title: 'Functions and graphs',
    aliases: ['function', 'graph of a function'],
    requires: [],
    contrastsWith: [],
    exerciseTypes: ['read-a-graph'],
    body: 'A function sends each input x to exactly one output f(x); its graph is the set of points (x, f(x)).',
    slip: 'Confuses f(x) with the graph itself and loses track of which axis is the input.',
    state: { strong: 'consolidated', struggling: 'struggling' },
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
    state: { strong: 'consolidated', struggling: 'introduced' },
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
    state: { strong: 'consolidated', struggling: 'struggling' },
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
    state: { strong: 'consolidated', struggling: 'struggling' },
  },
]

/** Concept notes of one student; `struggling` adds the known slips (Sam's persona), for any student id (demo sandboxes too). */
export function notesFor(studentId: string, struggling: boolean = studentId === SEED_IDS.sam): NewConceptNote[] {
  return NOTE_DEFS.map(({ body, slip, state, ...def }) => ({
    ...def,
    courseId: SEED_IDS.course,
    studentId,
    parentSlug: null,
    markdown: `${body}${struggling ? `\n\nKnown slip: ${slip}` : ''}`,
    status: 'active',
    // The shape the note extractor writes: the tutor's <concept_notes> block shows definition and state, and the
    // note says which lecture it came from. Both lecture 1 notes, so lecture 2 sessions read them as earlier work.
    meta: { seeded: true, definition: body, state: struggling ? state.struggling : state.strong, sourceLectureId: SEED_IDS.lecture },
  }))
}

interface SeedDocument {
  id: string
  lectureId: string
  kind: DocumentKind
  filename: string
  meta: Record<string, unknown>
  pages: Array<{ pageNum: number; text: string }>
}

const examPage = (qs: typeof EXAM_QUESTIONS) => ({
  pageNum: 1,
  text: qs.map((q, i) => `Question ${i + 1} (${q.points} points). ${q.statement}`).join('\n\n'),
})

const SEED_DOCUMENTS: SeedDocument[] = [
  {
    id: SEED_IDS.slides,
    lectureId: SEED_IDS.lecture,
    kind: 'slides',
    filename: 'lecture-1-limits-and-derivatives.pdf',
    meta: { seeded: true },
    pages: SLIDE_PAGES.map((text, i) => ({ pageNum: i + 1, text })),
  },
  {
    id: SEED_IDS.exam,
    lectureId: SEED_IDS.lecture,
    kind: 'exam',
    filename: 'past-exam-precalculus-limits.pdf',
    meta: { seeded: true, questions: EXAM_QUESTIONS },
    pages: [examPage(EXAM_QUESTIONS)],
  },
  {
    id: SEED_IDS.slides2,
    lectureId: SEED_IDS.lecture2,
    kind: 'slides',
    filename: 'lecture-2-the-derivative-as-a-function.pdf',
    meta: { seeded: true },
    pages: SLIDE_PAGES_2.map((text, i) => ({ pageNum: i + 1, text })),
  },
  {
    id: SEED_IDS.exam2,
    lectureId: SEED_IDS.lecture2,
    kind: 'exam',
    filename: 'past-exam-precalculus-derivatives.pdf',
    meta: { seeded: true, questions: EXAM_QUESTIONS_2 },
    pages: [examPage(EXAM_QUESTIONS_2)],
  },
]

const storageKey = (d: SeedDocument) => `seed/${d.lectureId}/${d.filename}`

/** The published roadmap of each seeded lecture. */
const SEED_ROADMAPS: Array<{ lectureId: string; nodes: RoadmapNode[]; edges: RoadmapEdge[] }> = [
  { lectureId: SEED_IDS.lecture, nodes: DEMO_NODES, edges: DEMO_EDGES },
  { lectureId: SEED_IDS.lecture2, nodes: DEMO_NODES_2, edges: DEMO_EDGES_2 },
]

/** The extra demo courses (server/db/seed-extra.ts) as store rows, dated from this seed run. */
function extraCourseRows(now: number): { courses: Course[]; lectures: Lecture[]; roadmaps: Roadmap[] } {
  const updatedAt = new Date(now).toISOString()
  const out = { courses: [] as Course[], lectures: [] as Lecture[], roadmaps: [] as Roadmap[] }
  EXTRA_COURSES.forEach((c, i) => {
    // Staggered after pre-calculus (demoCourse(now)), so the dashboard order is fixed whatever the insert order.
    const createdAt = new Date(now + (i + 1) * COURSE_ORDER_STEP_MS).toISOString()
    out.courses.push({ id: c.id, teacherId: SEED_IDS.teacher, title: c.title, subjectType: c.subjectType, createdAt })
    c.lectures.forEach((l, n) => {
      out.lectures.push({ id: l.id, courseId: c.id, title: l.title, scheduledAt: extraLectureDate(l.inDays, now), orderIndex: n + 1, meta: {} })
      out.roadmaps.push({ lectureId: l.id, status: 'published', version: 1, nodes: l.nodes, edges: l.edges, updatedAt })
    })
  })
  return out
}

/** Seed (or refresh) the demo into Postgres. Safe to run any number of times. */
export async function seedPostgres(db: Db): Promise<void> {
  const store = createPgStoreFromDb(db)
  const now = Date.now()
  const course = demoCourse(now)

  await db.transaction(async (tx) => {
    for (const u of DEMO_USERS) {
      await tx
        .insert(t.users)
        .values(u)
        .onConflictDoUpdate({ target: t.users.id, set: { role: u.role, name: u.name, profile: u.profile } })
    }
    await tx
      .insert(t.courses)
      .values({ id: course.id, teacherId: course.teacherId, title: course.title, subjectType: course.subjectType, createdAt: new Date(course.createdAt) })
      .onConflictDoUpdate({ target: t.courses.id, set: { title: course.title, teacherId: course.teacherId, subjectType: course.subjectType } })
    for (const lecture of demoLectures()) {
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
    }
    // Published roadmaps: same content every run, so the version stays put once created.
    for (const r of SEED_ROADMAPS) {
      await tx
        .insert(t.roadmaps)
        .values({ lectureId: r.lectureId, status: 'published', version: 1, nodes: r.nodes, edges: r.edges })
        .onConflictDoUpdate({
          target: [t.roadmaps.lectureId, t.roadmaps.status],
          set: { nodes: r.nodes, edges: r.edges, updatedAt: sql`now()` },
        })
    }
    for (const d of SEED_DOCUMENTS) {
      await tx
        .insert(t.documents)
        .values({ id: d.id, lectureId: d.lectureId, kind: d.kind, filename: d.filename, storageKey: storageKey(d), status: 'ready', meta: d.meta })
        .onConflictDoUpdate({ target: t.documents.id, set: { filename: d.filename, storageKey: storageKey(d), status: 'ready', meta: d.meta } })
    }
  })

  // The dashboard lists courses by `created_at`: explicit, staggered values (pre-calculus first) make the order the same
  // on a fresh database. They are inserted only, never in the conflict `set`, so an existing row keeps its date.
  const extra = extraCourseRows(now)
  await db.transaction(async (tx) => {
    for (const c of extra.courses) {
      await tx
        .insert(t.courses)
        .values({ id: c.id, teacherId: c.teacherId, title: c.title, subjectType: c.subjectType, createdAt: new Date(c.createdAt) })
        .onConflictDoUpdate({ target: t.courses.id, set: { title: c.title, teacherId: c.teacherId, subjectType: c.subjectType } })
    }
    for (const l of extra.lectures) {
      await tx
        .insert(t.lectures)
        .values({ id: l.id, courseId: l.courseId, title: l.title, scheduledAt: new Date(l.scheduledAt!), orderIndex: l.orderIndex, meta: l.meta })
        .onConflictDoUpdate({ target: t.lectures.id, set: { title: l.title, scheduledAt: new Date(l.scheduledAt!), orderIndex: l.orderIndex } })
    }
    for (const r of extra.roadmaps) {
      await tx
        .insert(t.roadmaps)
        .values({ lectureId: r.lectureId, status: 'published', version: 1, nodes: r.nodes, edges: r.edges })
        .onConflictDoUpdate({ target: [t.roadmaps.lectureId, t.roadmaps.status], set: { nodes: r.nodes, edges: r.edges, updatedAt: sql`now()` } })
    }
  })

  for (const d of SEED_DOCUMENTS) {
    await store.insertChunks(d.id, d.lectureId, chunkPages(d.pages).chunks)
  }
  for (const s of [SEED_IDS.alex, SEED_IDS.sam]) {
    for (const note of notesFor(s)) await store.upsertConceptNote(note)
    for (const note of extraNotesFor(s, s === SEED_IDS.sam ? 'struggling' : 'strong')) await store.upsertConceptNote(note)
  }
}

/** The same demo in an in-memory store: for tests and for running the server without Postgres. */
export async function createSeededMemoryStore(): Promise<DataStore> {
  const now = Date.now()
  const updatedAt = new Date(now).toISOString()
  const roadmaps: Roadmap[] = SEED_ROADMAPS.map((r) => ({ ...r, status: 'published', version: 1, updatedAt }))
  const extra = extraCourseRows(now)
  const store = createMemoryStore({
    users: DEMO_USERS,
    courses: [demoCourse(now), ...extra.courses],
    lectures: [...demoLectures(), ...extra.lectures],
    roadmaps: [...roadmaps, ...extra.roadmaps],
  })
  for (const d of SEED_DOCUMENTS) {
    const row = await store.createDocument({
      lectureId: d.lectureId,
      kind: d.kind,
      filename: d.filename,
      storageKey: storageKey(d),
      status: 'ready',
      meta: d.meta,
    })
    await store.insertChunks(row.id, d.lectureId, chunkPages(d.pages).chunks)
  }
  for (const s of [SEED_IDS.alex, SEED_IDS.sam]) {
    for (const note of notesFor(s)) await store.upsertConceptNote(note)
    for (const note of extraNotesFor(s, s === SEED_IDS.sam ? 'struggling' : 'strong')) await store.upsertConceptNote(note)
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
    console.log('seeded: 3 users, 4 courses (pre-calculus 2 lectures, Linear Algebra I 3, Physics I 2, Mathematical Methods 3) with a published roadmap each, slides and a past exam per pre-calculus lecture, lecture 1 concept notes and notes on the other courses for both students')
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
