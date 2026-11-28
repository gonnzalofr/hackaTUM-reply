/**
 * Hand-written follow-up bank for the integration example (DRAFT, to tailor).
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md). Server-only: holds answer keys.
 *
 * Each follow-up attacks one misconception (targetMisconceptionId), often with a concrete case where the
 * wrong idea visibly breaks: the Socratic counterexample. Difficulty is on the shared 1–10 scale
 * (difficulty.ts): low for frustrated students, high for bored ones.
 * Every correct answer is recomputed in tests/socratic-generator.test.ts.
 */
import type { Mcq } from '../followup'

export const integrationFollowUps: Mcq[] = [
  // ── Area of basic shapes ──────────────────────────────────────────────────
  {
    id: 'fu-area-half-1',
    conceptId: 'area-basic-shapes',
    targetMisconceptionId: 'area-forgets-half',
    intendedDifficulty: 2,
    stem: 'The triangle with corners (0, 0), (4, 0) and (4, 8) fits inside a 4 × 8 rectangle and covers exactly half of it. What is the triangle’s area?',
    options: [
      { id: 'A', text: '32', correct: false, misconceptionId: 'area-forgets-half', whyWrong: '32 is the whole rectangle; the triangle covers only half of it.' },
      { id: 'B', text: '16', correct: true, misconceptionId: null },
      { id: 'C', text: '0', correct: false, misconceptionId: 'area-endpoint-height', whyWrong: '0 = 4 × the height at x = 0; the height grows along the base.' },
    ],
    explanation: 'Half of the 4 × 8 rectangle: ½ · 4 · 8 = 16.',
  },
  {
    id: 'fu-area-endpoint-1',
    conceptId: 'area-basic-shapes',
    targetMisconceptionId: 'area-endpoint-height',
    intendedDifficulty: 3,
    stem: 'Under y = x from x = 2 to x = 6, the height is 2 at the left end and 6 at the right end. What is the area of that region?',
    options: [
      { id: 'A', text: '24', correct: false, misconceptionId: 'area-endpoint-height', whyWrong: '24 = 4 × 6 uses only the right-end height; the region is lower on the left.' },
      { id: 'B', text: '32', correct: false, misconceptionId: 'area-forgets-half', whyWrong: '32 = (2 + 6) × 4 forgets the ½: use the average height.' },
      { id: 'C', text: '16', correct: true, misconceptionId: null },
    ],
    explanation: 'A trapezoid with heights 2 and 6 and width 4: ½(2 + 6) · 4 = 16, i.e. the average height 4 times the width.',
  },
  {
    id: 'fu-area-mixed-3',
    conceptId: 'area-basic-shapes',
    targetMisconceptionId: 'area-forgets-half',
    intendedDifficulty: 7,
    stem: 'What is the total area under y = 3 − x from x = 0 to x = 3, plus the area under y = 2 from x = 3 to x = 5?',
    options: [
      { id: 'A', text: '8.5', correct: true, misconceptionId: null },
      { id: 'B', text: '13', correct: false, misconceptionId: 'area-forgets-half', whyWrong: '13 = 9 + 4 counts the whole 3 × 3 square instead of the triangle (half of it).' },
      { id: 'C', text: '4', correct: false, misconceptionId: 'area-endpoint-height', whyWrong: '4 = 3 × f(3) + 4 uses the height 0 at x = 3 for the whole triangle.' },
    ],
    explanation: 'Triangle: ½ · 3 · 3 = 4.5. Rectangle: 2 · 2 = 4. Total 8.5.',
  },

  // ── Sigma notation ────────────────────────────────────────────────────────
  {
    id: 'fu-sigma-constant-1',
    conceptId: 'sigma-notation',
    targetMisconceptionId: 'sigma-constant-once',
    intendedDifficulty: 1,
    stem: 'Written out term by term, Σ 3 for i = 1 to 4 is 3 + 3 + 3 + 3. What is its value?',
    options: [
      { id: 'A', text: '3', correct: false, misconceptionId: 'sigma-constant-once', whyWrong: 'There is one 3 for each value of i, and i takes 4 values.' },
      { id: 'B', text: '12', correct: true, misconceptionId: null },
      { id: 'C', text: '9', correct: false, misconceptionId: 'sigma-term-count', whyWrong: 'i = 1, 2, 3, 4 is 4 terms, not 3.' },
    ],
    explanation: 'Four terms of 3: 4 · 3 = 12.',
  },
  {
    id: 'fu-sigma-count-1',
    conceptId: 'sigma-notation',
    targetMisconceptionId: 'sigma-term-count',
    intendedDifficulty: 2,
    stem: 'List the values of i in a sum from i = 2 to 7. How many terms does the sum have?',
    options: [
      { id: 'A', text: '5', correct: false, misconceptionId: 'sigma-term-count', whyWrong: '7 − 2 = 5 forgets that both ends are included: 2, 3, 4, 5, 6, 7.' },
      { id: 'B', text: '7', correct: false, misconceptionId: 'sigma-term-count', whyWrong: '7 is the top index, but counting starts at i = 2, not 1.' },
      { id: 'C', text: '6', correct: true, misconceptionId: null },
    ],
    explanation: 'i = 2, 3, 4, 5, 6, 7: that is 7 − 2 + 1 = 6 terms.',
  },
  {
    id: 'fu-sigma-product-2',
    conceptId: 'sigma-notation',
    targetMisconceptionId: 'sigma-product-splits',
    intendedDifficulty: 4,
    stem: 'What is Σ i² for i = 1 to 3?',
    options: [
      { id: 'A', text: '36', correct: false, misconceptionId: 'sigma-product-splits', whyWrong: '36 = (1 + 2 + 3)²; squaring the sum is not the sum of the squares.' },
      { id: 'B', text: '14', correct: true, misconceptionId: null },
      { id: 'C', text: '5', correct: false, misconceptionId: 'sigma-term-count', whyWrong: '5 = 1 + 4 stops one term early; i = 3 is included.' },
    ],
    explanation: '1² + 2² + 3² = 1 + 4 + 9 = 14.',
  },
  {
    id: 'fu-sigma-constant-3',
    conceptId: 'sigma-notation',
    targetMisconceptionId: 'sigma-constant-once',
    intendedDifficulty: 7,
    stem: 'What is Σ (2i − 1) for i = 1 to 10?',
    options: [
      { id: 'A', text: '109', correct: false, misconceptionId: 'sigma-constant-once', whyWrong: '109 = 2 · 55 − 1 subtracts the 1 only once; it is subtracted in each of the 10 terms.' },
      { id: 'B', text: '81', correct: false, misconceptionId: 'sigma-term-count', whyWrong: '81 = 1 + 3 + … + 17 stops at i = 9; i = 10 is included.' },
      { id: 'C', text: '100', correct: true, misconceptionId: null },
    ],
    explanation: '2 · (1 + 2 + … + 10) − 10 · 1 = 2 · 55 − 10 = 100.',
  },

  // ── Partitions ────────────────────────────────────────────────────────────
  {
    id: 'fu-partition-pieces-1',
    conceptId: 'partitions',
    targetMisconceptionId: 'partition-n-minus-1',
    intendedDifficulty: 2,
    stem: 'Split [0, 12] into 4 equal subintervals. Where does the first subinterval end?',
    options: [
      { id: 'A', text: '3', correct: true, misconceptionId: null },
      { id: 'B', text: '4', correct: false, misconceptionId: 'partition-n-minus-1', whyWrong: '4 = 12/3 divides by the 3 cuts; there are 4 pieces, so each is 12/4 = 3 long.' },
      { id: 'C', text: '0', correct: false, misconceptionId: 'partition-first-right-is-a', whyWrong: '0 is where the first subinterval starts, not where it ends.' },
      { id: 'D', text: '1', correct: false, misconceptionId: 'partition-step-one', whyWrong: '1 = 0 + 1 steps by 1; the step is the width, 3.' },
    ],
    explanation: 'Δx = 12/4 = 3, so the first subinterval is [0, 3] and ends at 3.',
  },
  {
    id: 'fu-partition-step-1',
    conceptId: 'partitions',
    targetMisconceptionId: 'partition-step-one',
    intendedDifficulty: 3,
    stem: '[10, 11] is split into 5 equal subintervals of width 0.2. What is the right endpoint of the 2nd subinterval?',
    options: [
      { id: 'A', text: '12', correct: false, misconceptionId: 'partition-step-one', whyWrong: '12 = 10 + 2 steps by 1; each step is 0.2, and 12 is not even in [10, 11].' },
      { id: 'B', text: '10.2', correct: false, misconceptionId: 'partition-first-right-is-a', whyWrong: '10.2 is the right end of the FIRST subinterval; the 2nd ends one step later.' },
      { id: 'C', text: '10.4', correct: true, misconceptionId: null },
    ],
    explanation: 'Right endpoints are 10.2, 10.4, 10.6, …; the 2nd is 10 + 2 · 0.2 = 10.4.',
  },
  {
    id: 'fu-partition-first-1',
    conceptId: 'partitions',
    targetMisconceptionId: 'partition-first-right-is-a',
    intendedDifficulty: 2,
    stem: '[4, 6] is split into 4 equal subintervals of width 0.5. What is the right endpoint of the first subinterval?',
    options: [
      { id: 'A', text: '4', correct: false, misconceptionId: 'partition-first-right-is-a', whyWrong: '4 is where the first subinterval starts (its left end); it ends one width later.' },
      { id: 'B', text: '4.5', correct: true, misconceptionId: null },
      { id: 'C', text: '5', correct: false, misconceptionId: 'partition-step-one', whyWrong: '5 = 4 + 1 steps by 1; the step is the width, 0.5.' },
    ],
    explanation: 'The first subinterval is [4, 4 + 0.5] = [4, 4.5], so its right endpoint is 4.5.',
  },
  {
    id: 'fu-partition-pieces-3',
    conceptId: 'partitions',
    targetMisconceptionId: 'partition-n-minus-1',
    intendedDifficulty: 6,
    stem: 'Split [−1, 2] into 6 equal subintervals. What is the right endpoint x₄ of the 4th subinterval?',
    options: [
      { id: 'A', text: '1.4', correct: false, misconceptionId: 'partition-n-minus-1', whyWrong: '1.4 uses Δx = 3/5; 6 pieces means Δx = 3/6 = 0.5.' },
      { id: 'B', text: '1', correct: true, misconceptionId: null },
      { id: 'C', text: '3', correct: false, misconceptionId: 'partition-step-one', whyWrong: '3 = −1 + 4 steps by 1 instead of 0.5, and lands outside [−1, 2].' },
    ],
    explanation: 'Δx = (2 − (−1))/6 = 0.5, so x₄ = −1 + 4 · 0.5 = 1.',
  },
]
