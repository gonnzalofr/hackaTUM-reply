/**
 * Example lesson plan (DRAFT, to tailor): precalculus foundations for the calculus lecture
 * "The definite integral as area under a curve (Riemann sums)".
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md). Server-only: holds answer keys and corrections.
 *
 * Three prerequisites, all meeting in the lecture's first formula Σ f(xᵢ)Δx:
 *   1. Area of basic shapes   2. Sigma notation   3. Partitions (Δx and sample points)
 * Every wrong option maps to a misconception; every correct answer is recomputed in
 * tests/socratic-integration-example.test.ts, so a maths typo fails CI.
 */
import type { Mcq } from '../followup'
import type { LecturePlan, PrerequisiteLesson } from '../lesson'

/** Professor questions are neutral (no target misconception); difficulty is on the 1–10 scale. */
const mcq = (q: Omit<Mcq, 'targetMisconceptionId'> & Partial<Mcq>): Mcq => ({
  targetMisconceptionId: null,
  ...q,
})

// ── 1. Area of basic shapes ─────────────────────────────────────────────────

const area: PrerequisiteLesson = {
  conceptId: 'area-basic-shapes',
  name: 'Area of basic shapes',
  keyConcept:
    'A triangle is half the rectangle with the same base and height (½·b·h); a trapezoid is the average of its parallel sides times the height (½(a+b)·h). The region under a straight line between two x-values is one of these shapes.',
  misconceptions: [
    {
      id: 'area-forgets-half',
      text: "Triangles and trapezoids don't need the ½: area is base × height, or (sum of parallel sides) × height",
      correction: 'A triangle is half of a rectangle, so it needs the ½; a trapezoid uses the AVERAGE of its parallel sides.',
    },
    {
      id: 'area-endpoint-height',
      text: 'The area under a line from a to b is (b − a) × the height at one end, as if the graph were flat',
      correction: 'That is only true for a horizontal line; a sloped line makes a trapezoid or triangle, so both heights matter.',
    },
  ],
  pool: [
    mcq({
      id: 'area-1',
      conceptId: 'area-basic-shapes',
      intendedDifficulty: 4,
      stem: 'What is the area of the region under y = x + 1, above the x-axis, between x = 0 and x = 2?',
      options: [
        { id: 'A', text: '4', correct: true, misconceptionId: null },
        { id: 'B', text: '8', correct: false, misconceptionId: 'area-forgets-half', whyWrong: '8 = (1 + 3) × 2 forgets the ½: a trapezoid uses the average of the two heights.' },
        { id: 'C', text: '6', correct: false, misconceptionId: 'area-endpoint-height', whyWrong: '6 = 2 × 3 uses only the height at x = 2, as if the line were flat there.' },
      ],
      explanation: 'The region is a trapezoid with heights f(0) = 1 and f(2) = 3 and width 2: ½(1 + 3)·2 = 4.',
    }),
    mcq({
      id: 'area-2',
      conceptId: 'area-basic-shapes',
      intendedDifficulty: 4,
      stem: 'What is the area of the region under y = 6 − 2x, above the x-axis, between x = 0 and x = 3?',
      options: [
        { id: 'A', text: '18', correct: false, misconceptionId: 'area-forgets-half', whyWrong: '18 = 3 × 6 is the whole rectangle; the triangle is half of it.' },
        { id: 'B', text: '9', correct: true, misconceptionId: null },
        { id: 'C', text: '0', correct: false, misconceptionId: 'area-endpoint-height', whyWrong: '0 = 3 × f(3) uses only the height at x = 3, where the line touches the axis.' },
      ],
      explanation: 'The region is a triangle with base 3 and height f(0) = 6: ½·3·6 = 9.',
    }),
    mcq({
      id: 'area-3',
      conceptId: 'area-basic-shapes',
      intendedDifficulty: 4,
      stem: 'What is the area of the region under y = x + 2, above the x-axis, between x = 1 and x = 3?',
      options: [
        { id: 'A', text: '10', correct: false, misconceptionId: 'area-endpoint-height', whyWrong: '10 = 2 × 5 uses only the height at x = 3.' },
        { id: 'B', text: '16', correct: false, misconceptionId: 'area-forgets-half', whyWrong: '16 = (3 + 5) × 2 forgets the ½.' },
        { id: 'C', text: '8', correct: true, misconceptionId: null },
      ],
      explanation: 'A trapezoid with heights f(1) = 3 and f(3) = 5 and width 2: ½(3 + 5)·2 = 8.',
    }),
  ],
}

// ── 2. Sigma notation ───────────────────────────────────────────────────────

const sigma: PrerequisiteLesson = {
  conceptId: 'sigma-notation',
  name: 'Sigma notation',
  keyConcept:
    'Σ aᵢ for i = m to n means: add aᵢ for every integer i from m to n, both ends included, so there are n − m + 1 terms. A constant c added over n terms gives n·c.',
  misconceptions: [
    {
      id: 'sigma-constant-once',
      text: 'Summing a constant just gives the constant: Σ c = c',
      correction: 'The constant is added once per term, so over n terms it gives n·c.',
    },
    {
      id: 'sigma-term-count',
      text: 'A sum from i = m to n has n − m terms',
      correction: 'Both ends are included, so there are n − m + 1 terms.',
    },
    {
      id: 'sigma-product-splits',
      text: 'The sum of a product is the product of the sums: Σ aᵢbᵢ = (Σ aᵢ)(Σ bᵢ)',
      correction: 'Sums split over addition, not multiplication.',
    },
  ],
  pool: [
    mcq({
      id: 'sigma-1',
      conceptId: 'sigma-notation',
      intendedDifficulty: 4,
      stem: 'What is Σ (2i + 1) for i = 1 to 4?',
      options: [
        { id: 'A', text: '21', correct: false, misconceptionId: 'sigma-constant-once', whyWrong: '21 = 2·(1+2+3+4) + 1 adds the +1 only once; it is added in each of the 4 terms.' },
        { id: 'B', text: '15', correct: false, misconceptionId: 'sigma-term-count', whyWrong: '15 = 3 + 5 + 7 stops one term early; i = 4 is included too.' },
        { id: 'C', text: '24', correct: true, misconceptionId: null },
      ],
      explanation: 'The terms are 3, 5, 7, 9 (i = 1, 2, 3, 4), and 3 + 5 + 7 + 9 = 24.',
    }),
    mcq({
      id: 'sigma-2',
      conceptId: 'sigma-notation',
      intendedDifficulty: 3,
      stem: 'What is Σ 5 for i = 3 to 6?',
      options: [
        { id: 'A', text: '20', correct: true, misconceptionId: null },
        { id: 'B', text: '5', correct: false, misconceptionId: 'sigma-constant-once', whyWrong: 'The 5 is added once for every value of i, not just once.' },
        { id: 'C', text: '15', correct: false, misconceptionId: 'sigma-term-count', whyWrong: 'i = 3, 4, 5, 6 is 4 terms (6 − 3 + 1), not 3.' },
      ],
      explanation: 'i takes the 4 values 3, 4, 5, 6, so the sum is 4·5 = 20.',
    }),
    mcq({
      id: 'sigma-3',
      conceptId: 'sigma-notation',
      intendedDifficulty: 5,
      stem: 'If Σ aᵢ for i = 1 to 3 equals 6, what is Σ (aᵢ + 2) for i = 1 to 3?',
      options: [
        { id: 'A', text: '8', correct: false, misconceptionId: 'sigma-constant-once', whyWrong: 'The +2 appears in each of the 3 terms, so it contributes 3·2, not 2.' },
        { id: 'B', text: '12', correct: true, misconceptionId: null },
        { id: 'C', text: '10', correct: false, misconceptionId: 'sigma-term-count', whyWrong: 'i = 1 to 3 is 3 terms, not 2, so the +2 adds up to 6.' },
      ],
      explanation: 'Split the sum: Σ aᵢ + Σ 2 = 6 + 3·2 = 12.',
    }),
  ],
}

// ── 3. Partitions ───────────────────────────────────────────────────────────

const partitions: PrerequisiteLesson = {
  conceptId: 'partitions',
  name: 'Splitting an interval into equal pieces',
  keyConcept:
    'Splitting [a, b] into n equal subintervals gives width Δx = (b − a)/n. The right endpoint of the i-th subinterval is xᵢ = a + i·Δx, so the first right endpoint is a + Δx.',
  misconceptions: [
    {
      id: 'partition-n-minus-1',
      text: 'With n subintervals you divide the length by n − 1',
      correction: 'n pieces have n + 1 boundary points; the width is the length divided by the number of PIECES, n.',
    },
    {
      id: 'partition-step-one',
      text: 'The i-th point is a + i: you step by 1, not by Δx',
      correction: 'Each step is one subinterval wide, so the i-th right endpoint is a + i·Δx.',
    },
    {
      id: 'partition-first-right-is-a',
      text: 'The first right endpoint is a itself',
      correction: 'a is the LEFT end of the first subinterval; its right end is a + Δx.',
    },
  ],
  pool: [
    mcq({
      id: 'partition-1',
      conceptId: 'partitions',
      intendedDifficulty: 4,
      stem: 'Split [2, 10] into 4 equal subintervals. What are their width Δx and the right endpoint x₃ of the third one?',
      options: [
        { id: 'A', text: 'Δx = 8/3, x₃ = 10', correct: false, misconceptionId: 'partition-n-minus-1', whyWrong: '8/3 divides by 3 = n − 1; 4 pieces means dividing the length 8 by 4.' },
        { id: 'B', text: 'Δx = 2, x₃ = 8', correct: true, misconceptionId: null },
        { id: 'C', text: 'Δx = 2, x₃ = 5', correct: false, misconceptionId: 'partition-step-one', whyWrong: 'x₃ = 2 + 3 steps by 1; each step is Δx = 2 wide, so x₃ = 2 + 3·2.' },
      ],
      explanation: 'Δx = (10 − 2)/4 = 2, so the right endpoints are 4, 6, 8, 10 and x₃ = 8.',
    }),
    mcq({
      id: 'partition-2',
      conceptId: 'partitions',
      intendedDifficulty: 4,
      stem: 'Split [0, 3] into 6 equal subintervals. What is the right endpoint of the 4th subinterval?',
      options: [
        { id: 'A', text: '2.4', correct: false, misconceptionId: 'partition-n-minus-1', whyWrong: '2.4 uses Δx = 3/5; 6 pieces means Δx = 3/6 = 0.5.' },
        { id: 'B', text: '4', correct: false, misconceptionId: 'partition-step-one', whyWrong: '4 = 0 + 4 steps by 1 instead of by Δx = 0.5.' },
        { id: 'C', text: '2', correct: true, misconceptionId: null },
      ],
      explanation: 'Δx = 3/6 = 0.5, so the 4th right endpoint is 0 + 4·0.5 = 2.',
    }),
    mcq({
      id: 'partition-3',
      conceptId: 'partitions',
      intendedDifficulty: 4,
      stem: 'Split [1, 5] into 8 equal subintervals. What are Δx and the right endpoint x₁ of the first subinterval?',
      options: [
        { id: 'A', text: 'Δx = 0.5, x₁ = 1.5', correct: true, misconceptionId: null },
        { id: 'B', text: 'Δx = 4/7, x₁ = 11/7', correct: false, misconceptionId: 'partition-n-minus-1', whyWrong: '4/7 divides by 7 = n − 1; 8 pieces means 4/8 = 0.5.' },
        { id: 'C', text: 'Δx = 0.5, x₁ = 1', correct: false, misconceptionId: 'partition-first-right-is-a', whyWrong: '1 is the LEFT end of the first subinterval; its right end is 1 + 0.5.' },
        { id: 'D', text: 'Δx = 0.5, x₁ = 2', correct: false, misconceptionId: 'partition-step-one', whyWrong: '2 = 1 + 1 steps by 1; the step is Δx = 0.5.' },
      ],
      explanation: 'Δx = (5 − 1)/8 = 0.5, and the first subinterval is [1, 1.5], so x₁ = 1.5.',
    }),
  ],
}

// ── The plan ────────────────────────────────────────────────────────────────

export const integrationPlan: LecturePlan = {
  lecture: {
    conceptId: 'riemann-sums',
    name: 'The definite integral as area under a curve',
    summary:
      'Approximate the area under f on [a, b] with n rectangles of width Δx and heights f(xᵢ): Σ f(xᵢ)Δx. As n grows, the sum becomes the definite integral.',
  },
  prerequisites: [area, sigma, partitions],
  edges: [
    { from: 'area-basic-shapes', to: 'riemann-sums' },
    { from: 'sigma-notation', to: 'riemann-sums' },
    { from: 'partitions', to: 'riemann-sums' },
  ],
}
