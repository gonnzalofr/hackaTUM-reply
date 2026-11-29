/**
 * Three more demo courses next to pre-calculus (two current, one past), so the student dashboard and sidebar read as a
 * list of courses that fold open to their lectures, and the knowledge graph spans courses. Pre-calculus stays the course the demo is driven through (server/db/seed.ts, untouched).
 * Same teacher, no documents and no foundational questions: the lecture page, the roadmap graph and the readiness
 * views work from the approved base roadmap alone. Dates are relative to the seed run, like the pre-calculus lectures.
 * There is no enrollment table: every student sees every course, so Alex, Sam and the demo sandbox copies get these
 * courses without any extra row. No progress is seeded: a student's node states are derived from their session
 * messages and answers on every turn (a seeded `nodeStates` with no records behind it would reset to upcoming).
 * Concept notes are different: they are stored records (only ever upserted by slug), so `extraNotesFor` seeds them.
 */
import type { NodeState } from '../../shared/core'
import type { RoadmapEdge, RoadmapNode } from '../../shared/roadmap'
import type { NewConceptNote } from './ports'

const DAY_MS = 24 * 3600 * 1000

export const EXTRA_IDS = {
  linalg: 'course-linalg',
  linalg1: 'lecture-linalg-1',
  linalg2: 'lecture-linalg-2',
  linalg3: 'lecture-linalg-3',
  physics: 'course-physics',
  physics1: 'lecture-physics-1',
  physics2: 'lecture-physics-2',
  methods: 'course-methods',
  methods1: 'lecture-methods-1',
  methods2: 'lecture-methods-2',
  methods3: 'lecture-methods-3',
} as const

export interface ExtraLecture {
  id: string
  title: string
  /** Days from the seed run (negative: already past). */
  inDays: number
  nodes: RoadmapNode[]
  edges: RoadmapEdge[]
}

export interface ExtraCourse {
  id: string
  title: string
  subjectType: string
  lectures: ExtraLecture[]
}

const node = (id: string, title: string, summary: string, isKey: boolean, sceneIds?: string[]): RoadmapNode => ({
  id,
  title,
  summary,
  isKey,
  ...(sceneIds ? { sceneIds } : {}),
})

const chain = (...ids: string[]): RoadmapEdge[] => ids.slice(1).map((to, i) => ({ from: ids[i]!, to }))

export const EXTRA_COURSES: ExtraCourse[] = [
  {
    id: EXTRA_IDS.linalg,
    title: 'Linear Algebra I',
    subjectType: 'math',
    lectures: [
      {
        id: EXTRA_IDS.linalg1,
        title: 'Vectors and Linear Combinations',
        inDays: -4,
        nodes: [
          node('vectors', 'Vectors as arrows and coordinates', 'A vector is an arrow with a length and a direction; in coordinates it is a list of numbers, one per axis.', false),
          node('vector-operations', 'Adding and scaling vectors', 'Add vectors tip to tail or component by component; scaling stretches, shrinks or flips an arrow without turning it.', false),
          node('linear-combinations', 'Linear combinations', 'A sum of scaled vectors, c1 v1 + c2 v2: the basic way to build new vectors from given ones.', true),
          node('span', 'Span: everything you can reach', 'The span of some vectors is the set of all their linear combinations: a line, a plane, or more.', true),
          node('linear-independence', 'Linear independence', 'Vectors are independent when none is a combination of the others; each one adds a new direction to the span.', true),
        ],
        edges: [
          ...chain('vectors', 'vector-operations', 'linear-combinations', 'span'),
          { from: 'span', to: 'linear-independence' },
        ],
      },
      {
        id: EXTRA_IDS.linalg2,
        title: 'Matrices as Linear Maps',
        inDays: 3,
        nodes: [
          node('matrix-vector-product', 'The matrix-vector product', 'Ax is the linear combination of the columns of A with the entries of x as weights.', true),
          node('linear-maps', 'Linear maps of the plane', 'A 2x2 matrix moves the whole plane at once: grid lines stay straight and the origin stays put.', true, ['linalg-matrix-transform', 'matrix-2d']),
          node('matrix-multiplication', 'Matrix multiplication as composition', 'The product AB applies B first and then A, which is why AB and BA are usually different.', false),
          node('determinant', 'The determinant as area scaling', 'The determinant says by what factor a map scales areas; a negative sign means the plane is flipped.', true, ['matrix-2d']),
          node('inverse-matrix', 'The inverse matrix', 'The inverse undoes the map; it exists exactly when the determinant is not zero.', false),
        ],
        edges: [
          ...chain('matrix-vector-product', 'linear-maps', 'matrix-multiplication'),
          { from: 'linear-maps', to: 'determinant' },
          { from: 'determinant', to: 'inverse-matrix' },
        ],
      },
      {
        id: EXTRA_IDS.linalg3,
        title: 'Linear Systems and Elimination',
        inDays: 10,
        nodes: [
          node('systems-geometry', 'A linear system as intersecting lines and planes', 'Each equation is a line (or plane); the solutions are the points where all of them meet.', true, ['planes-3d']),
          node('augmented-matrix', 'The augmented matrix', 'Write the coefficients and the right-hand sides in one array so the equations can be manipulated row by row.', false),
          node('gaussian-elimination', 'Gaussian elimination', 'Row operations turn the system into a triangular one that is solved from the bottom up.', true),
          node('solution-sets', 'No, one or infinitely many solutions', 'Parallel lines give none, crossing lines give one, coinciding lines or planes give infinitely many.', true),
          node('rank-and-pivots', 'Pivots and rank', 'The number of pivots after elimination is the rank: it counts the independent equations.', false),
        ],
        edges: [
          ...chain('systems-geometry', 'augmented-matrix', 'gaussian-elimination', 'solution-sets'),
          { from: 'gaussian-elimination', to: 'rank-and-pivots' },
        ],
      },
    ],
  },
  {
    id: EXTRA_IDS.physics,
    title: 'Physics I: Mechanics',
    subjectType: 'physics',
    lectures: [
      {
        id: EXTRA_IDS.physics1,
        title: 'Kinematics in One Dimension',
        inDays: 5,
        nodes: [
          node('sign-conventions', 'Axes and sign conventions', 'Pick an axis and a positive direction first: every velocity and acceleration then carries a sign.', false),
          node('position-velocity-acceleration', 'Position, velocity and acceleration', 'Velocity is the rate of change of position, acceleration the rate of change of velocity.', true),
          node('motion-graphs', 'Reading motion graphs', 'The slope of a position-time graph is the velocity; the slope of a velocity-time graph is the acceleration.', true),
          node('constant-acceleration', 'Motion with constant acceleration', 'With constant a, velocity grows linearly in time and position quadratically: v = v0 + at, x = x0 + v0 t + a t^2 / 2.', true),
          node('free-fall', 'Free fall', 'Near the ground every falling object has the same downward acceleration g, about 9.8 m/s^2, if air resistance is ignored.', false),
        ],
        edges: [
          ...chain('sign-conventions', 'position-velocity-acceleration', 'motion-graphs'),
          { from: 'position-velocity-acceleration', to: 'constant-acceleration' },
          { from: 'constant-acceleration', to: 'free-fall' },
        ],
      },
      {
        id: EXTRA_IDS.physics2,
        title: 'Newton\'s Laws and Forces',
        inDays: 12,
        nodes: [
          node('inertia', 'Inertia: Newton\'s first law', 'Without a net force an object keeps its velocity: at rest it stays at rest, moving it keeps going straight at a constant speed.', true),
          node('net-force-second-law', 'Net force and the second law', 'The net force on an object equals its mass times its acceleration, F = m a, and points the way it accelerates.', true),
          node('free-body-diagrams', 'Free-body diagrams', 'Draw one object alone with every force acting on it as an arrow, then add the arrows to find the net force.', true),
          node('action-reaction', 'Action and reaction pairs', 'Forces come in pairs of equal size and opposite direction, and the two act on different objects.', false),
          node('friction', 'Friction', 'Friction opposes sliding and is at most the coefficient times the normal force; it can also hold a resting object in place.', false),
        ],
        edges: [
          ...chain('inertia', 'net-force-second-law', 'free-body-diagrams'),
          { from: 'net-force-second-law', to: 'action-reaction' },
          { from: 'free-body-diagrams', to: 'friction' },
        ],
      },
    ],
  },
  {
    id: EXTRA_IDS.methods,
    title: 'Mathematical Methods',
    subjectType: 'math',
    lectures: [
      {
        id: EXTRA_IDS.methods1,
        title: 'Complex Numbers',
        inDays: -84,
        nodes: [
          node('complex-numbers', 'Complex numbers as points of the plane', 'A complex number a + bi is a point (a, b); the imaginary unit i is defined by i^2 = -1.', true),
          node('complex-arithmetic', 'Adding and multiplying complex numbers', 'Add real and imaginary parts separately; multiply by expanding the brackets and using i^2 = -1.', true),
          node('polar-form', 'Polar form: modulus and argument', 'Write z = r(cos t + i sin t): the modulus r is the distance from 0, the argument t the angle from the real axis.', true, ['precalc-unit-circle-euler', 'unit-circle']),
          node('roots-of-unity', 'De Moivre and roots of unity', 'Powers multiply the modulus and add the angle, so z^n = 1 has n solutions spread evenly on the unit circle.', false),
        ],
        edges: chain('complex-numbers', 'complex-arithmetic', 'polar-form', 'roots-of-unity'),
      },
      {
        id: EXTRA_IDS.methods2,
        title: 'Vectors in the Plane',
        inDays: -70,
        nodes: [
          node('vectors-2d', 'Vectors in 2D', 'A plane vector has two components; its length comes from Pythagoras and its direction from the angle it makes with the x-axis.', true),
          node('dot-product', 'The dot product', 'a . b = |a| |b| cos t: it measures how far two vectors point the same way and is zero for perpendicular vectors.', true),
          node('projection', 'Projection onto a direction', 'The projection of a onto b is the part of a that lies along b: (a . b / b . b) b.', false),
          node('parametric-lines', 'Lines in parametric form', 'A line is a point plus a multiple of a direction vector, p + t d, which works in any dimension.', false),
        ],
        edges: [
          ...chain('vectors-2d', 'dot-product', 'projection'),
          { from: 'vectors-2d', to: 'parametric-lines' },
        ],
      },
      {
        id: EXTRA_IDS.methods3,
        title: 'Exponentials, Logarithms and Integration',
        inDays: -56,
        nodes: [
          node('exponential-function', 'The exponential function', 'e^x grows at a rate equal to its own value, which is why it models unchecked growth and decay.', true),
          node('logarithm', 'The logarithm as the inverse', 'ln x undoes e^x: it answers "which power gives this number?" and turns products into sums.', true),
          node('basic-integration', 'Basic integration', 'An integral adds up infinitely many thin slices: the area under a curve, found by reversing differentiation.', true, ['calc-riemann-ftc', 'riemann']),
          node('substitution', 'Integration by substitution', 'Rename an inner function u to turn a complicated integral into a standard one, the chain rule in reverse.', false),
        ],
        edges: [
          ...chain('exponential-function', 'logarithm'),
          { from: 'logarithm', to: 'basic-integration' },
          { from: 'basic-integration', to: 'substitution' },
        ],
      },
    ],
  },
]

/** Spacing of the courses' `created_at`, which orders the dashboard: pre-calculus first, then Linear Algebra, then Physics. */
export const COURSE_ORDER_STEP_MS = 1000

/** The scheduled time of an extra lecture for a seed run at `now`. */
export const extraLectureDate = (inDays: number, now: number = Date.now()): string => new Date(now + inDays * DAY_MS).toISOString()

// --- concept notes outside pre-calculus ----------------------------------------------------------------------------
// The same shape as `notesFor` in seed.ts (`meta.definition`, `meta.state`, `meta.sourceLectureId`). Slugs are unique
// per student across all courses, so a `requires` link can point into another course: Physics velocity needs the
// pre-calculus derivative (`secant-to-tangent`), Linear Algebra span needs `vectors-2d` of Mathematical Methods, and
// basic integration needs the pre-calculus limit (`limits-intuition`).

interface NoteDef {
  slug: string
  title: string
  courseId: string
  lectureId: string
  body: string
  requires: string[]
  aliases?: string[]
  /** Known slip, appended for the struggling student when the note is not consolidated. */
  slip?: string
  /** The student's state per persona; absent = that student has no note on it. */
  sam?: NodeState
  alex?: NodeState
}

const M = EXTRA_IDS

const EXTRA_NOTE_DEFS: NoteDef[] = [
  { slug: 'complex-numbers', title: 'Complex numbers as points of the plane', courseId: M.methods, lectureId: M.methods1, requires: [], aliases: ['complex number', 'imaginary unit'], body: 'A complex number a + bi is the point (a, b) of the plane; i is defined by i^2 = -1.', sam: 'consolidated', alex: 'introduced' },
  { slug: 'complex-arithmetic', title: 'Adding and multiplying complex numbers', courseId: M.methods, lectureId: M.methods1, requires: ['complex-numbers'], body: 'Add real and imaginary parts separately; multiply by expanding and replacing i^2 with -1.', sam: 'consolidated' },
  { slug: 'polar-form', title: 'Polar form: modulus and argument', courseId: M.methods, lectureId: M.methods1, requires: ['complex-arithmetic'], aliases: ['modulus', 'argument'], body: 'A complex number is z = r(cos t + i sin t) with distance r from 0 and angle t from the real axis.', sam: 'consolidated' },
  { slug: 'vectors-2d', title: 'Vectors in 2D', courseId: M.methods, lectureId: M.methods2, requires: [], aliases: ['plane vector', 'vector components'], body: 'A plane vector has two components; its length follows from Pythagoras.', sam: 'consolidated', alex: 'introduced' },
  { slug: 'dot-product', title: 'The dot product', courseId: M.methods, lectureId: M.methods2, requires: ['vectors-2d'], aliases: ['scalar product'], body: 'a . b = |a| |b| cos t measures how far two vectors point the same way; it is 0 for perpendicular vectors.', sam: 'consolidated' },
  { slug: 'projection', title: 'Projection onto a direction', courseId: M.methods, lectureId: M.methods2, requires: ['dot-product'], body: 'The projection of a onto b is the part of a along b: (a . b / b . b) b.', slip: 'Divides by |b| instead of b . b and gets a vector of the wrong length.', sam: 'introduced' },
  { slug: 'exponential-function', title: 'The exponential function', courseId: M.methods, lectureId: M.methods3, requires: [], aliases: ['exponential growth', 'e^x'], body: 'e^x grows at a rate equal to its own value, the model of unchecked growth and decay.', sam: 'consolidated', alex: 'introduced' },
  { slug: 'logarithm', title: 'The logarithm as the inverse', courseId: M.methods, lectureId: M.methods3, requires: ['exponential-function'], aliases: ['ln', 'natural logarithm'], body: 'ln x undoes e^x and turns products into sums.', sam: 'consolidated' },
  { slug: 'basic-integration', title: 'Basic integration', courseId: M.methods, lectureId: M.methods3, requires: ['limits-intuition'], aliases: ['integral', 'antiderivative'], body: 'An integral adds up infinitely many thin slices: the area under a curve, found by reversing differentiation.', slip: 'Forgets the constant of integration and the sign of area below the axis.', sam: 'introduced', alex: 'struggling' },
  { slug: 'vectors', title: 'Vectors as arrows and coordinates', courseId: M.linalg, lectureId: M.linalg1, requires: [], aliases: ['vector'], body: 'A vector is an arrow with a length and a direction; in coordinates it is a list of numbers.', sam: 'consolidated', alex: 'introduced' },
  { slug: 'linear-combinations', title: 'Linear combinations', courseId: M.linalg, lectureId: M.linalg1, requires: ['vectors'], aliases: ['linear combination'], body: 'A sum of scaled vectors, c1 v1 + c2 v2: the basic way to build new vectors.', slip: 'Scales only one of the vectors and forgets the other can be scaled too.', sam: 'introduced' },
  { slug: 'span', title: 'Span: everything you can reach', courseId: M.linalg, lectureId: M.linalg1, requires: ['linear-combinations', 'vectors-2d'], body: 'The span of some vectors is the set of all their linear combinations: a line, a plane, or more.', slip: 'Takes the span to be the vectors themselves, not everything they can reach.', sam: 'struggling' },
  { slug: 'position-velocity-acceleration', title: 'Position, velocity and acceleration', courseId: M.physics, lectureId: M.physics1, requires: ['secant-to-tangent'], aliases: ['velocity', 'acceleration'], body: 'Velocity is the rate of change of position, acceleration the rate of change of velocity: the derivative at work.', slip: 'Mixes up average velocity over an interval with velocity at one instant.', sam: 'introduced', alex: 'introduced' },
]

/** The pre-calculus note slugs (server/db/seed.ts) that the extra notes may link to. */
const PRECALC_SLUGS = ['functions-and-graphs', 'average-rate-of-change', 'limits-intuition', 'secant-to-tangent']

/**
 * Concept notes of a demo student in the extra courses (any student id: the demo sandboxes too). Sam (`struggling`) has
 * notes on most of Mathematical Methods and on the held Linear Algebra lecture; Alex fewer, with weaker states. A link is
 * kept only when its target is a note this student has, in the extra courses or in pre-calculus (`notesFor`).
 */
export function extraNotesFor(studentId: string, persona: unknown): NewConceptNote[] {
  const struggling = persona === 'struggling'
  const mine = EXTRA_NOTE_DEFS.filter((d) => (struggling ? d.sam : d.alex) !== undefined)
  const known = new Set([...mine.map((d) => d.slug), ...PRECALC_SLUGS])
  return mine.map((d) => {
    const state = (struggling ? d.sam : d.alex)!
    return {
      slug: d.slug,
      title: d.title,
      aliases: d.aliases ?? [],
      requires: d.requires.filter((r) => known.has(r)),
      contrastsWith: [],
      exerciseTypes: [],
      courseId: d.courseId,
      studentId,
      parentSlug: null,
      markdown: `${d.body}${struggling && d.slip && state !== 'consolidated' ? `\n\nKnown slip: ${d.slip}` : ''}`,
      status: 'active',
      meta: { seeded: true, definition: d.body, state, sourceLectureId: d.lectureId },
    }
  })
}
