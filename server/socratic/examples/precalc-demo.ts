/**
 * Foundational questions for the seeded demo lecture "Limits & Derivatives Intuition" (`lecture-precalc-1`),
 * one lesson per roadmap node. PLACEHOLDER until the professor's precalculus material replaces it.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md). Server-only: holds answer keys.
 *
 * Every student answers every foundational question of a node, in this order. Every wrong option maps to a
 * misconception of the node; every correct answer is recomputed in tests/socratic-mode.test.ts.
 * Maths is LaTeX, as the shared question-tools prompt requires.
 */
import type { Mcq } from '../followup'
import type { PrerequisiteLesson } from '../lesson'

const mcq = (q: Omit<Mcq, 'targetMisconceptionId'>): Mcq => ({ targetMisconceptionId: null, ...q })

const functionsAndGraphs: PrerequisiteLesson = {
  conceptId: 'functions-and-graphs',
  name: 'Functions and graphs',
  keyConcept:
    'A function assigns each input exactly one output. $f(a)$ is the output at input $a$; $f(x+h)$ means: put $x+h$ into $f$ wherever $x$ was.',
  misconceptions: [
    { id: 'fx-plus-h-adds', text: '$f(x+h)$ is $f(x)+h$', correction: '$f(x+h)$ is the output at the input $x+h$; for most functions it is not $f(x)+h$.' },
    { id: 'fx-distributes', text: '$f(a+b)$ is $f(a)+f(b)$', correction: 'Only functions of the form $f(x)=kx$ split like that; in general you evaluate $f$ at the sum.' },
  ],
  pool: [
    mcq({
      id: 'fg-1',
      conceptId: 'functions-and-graphs',
      intendedDifficulty: 3,
      stem: 'Let $f(x) = x^2 + 1$. What is $f(2 + 1)$?',
      options: [
        { id: 'A', text: '$6$', correct: false, misconceptionId: 'fx-plus-h-adds', whyWrong: '$6 = f(2) + 1$ adds $1$ to the output instead of evaluating $f$ at $3$.' },
        { id: 'B', text: '$7$', correct: false, misconceptionId: 'fx-distributes', whyWrong: '$7 = f(2) + f(1)$ splits $f$ over the sum, which $x^2 + 1$ does not allow.' },
        { id: 'C', text: '$10$', correct: true, misconceptionId: null },
      ],
      explanation: '$2 + 1 = 3$, so $f(3) = 3^2 + 1 = 10$.',
    }),
    mcq({
      id: 'fg-2',
      conceptId: 'functions-and-graphs',
      intendedDifficulty: 4,
      stem: 'Let $f(x) = 3x - 2$. What is $f(x + h)$?',
      options: [
        { id: 'A', text: '$3x + 3h - 2$', correct: true, misconceptionId: null },
        { id: 'B', text: '$3x - 2 + h$', correct: false, misconceptionId: 'fx-plus-h-adds', whyWrong: 'Adding $h$ to $f(x)$ skips putting $x + h$ into $f$.' },
        { id: 'C', text: '$3x + 3h - 4$', correct: false, misconceptionId: 'fx-distributes', whyWrong: 'That is $f(x) + f(h)$: the $-2$ is counted twice.' },
      ],
      explanation: 'Replace every $x$ by $x + h$: $3(x + h) - 2 = 3x + 3h - 2$.',
    }),
  ],
}

const averageRate: PrerequisiteLesson = {
  conceptId: 'average-rate-of-change',
  name: 'Average rate of change',
  keyConcept:
    'The average rate of change of $f$ on $[a, b]$ is $\\frac{f(b) - f(a)}{b - a}$: the slope of the secant line through $(a, f(a))$ and $(b, f(b))$.',
  misconceptions: [
    { id: 'arc-average-of-values', text: 'The average rate of change is the average of the values, $\\frac{f(a) + f(b)}{2}$', correction: 'A rate compares the change in output to the change in input; averaging the outputs measures height, not change.' },
    { id: 'arc-flipped', text: 'It is $\\frac{b - a}{f(b) - f(a)}$', correction: 'Rate of change is change in output per change in input: output change on top.' },
    { id: 'arc-no-divide', text: 'It is just the change in output, $f(b) - f(a)$', correction: 'Without dividing by $b - a$ you get the total change, not the change per unit of input.' },
  ],
  pool: [
    mcq({
      id: 'arc-1',
      conceptId: 'average-rate-of-change',
      intendedDifficulty: 4,
      stem: 'Let $f(x) = x^2$. What is the average rate of change of $f$ on $[1, 3]$?',
      options: [
        { id: 'A', text: '$5$', correct: false, misconceptionId: 'arc-average-of-values', whyWrong: '$5 = \\frac{1 + 9}{2}$ averages the outputs instead of comparing their change to the change in $x$.' },
        { id: 'B', text: '$4$', correct: true, misconceptionId: null },
        { id: 'C', text: '$\\frac{1}{4}$', correct: false, misconceptionId: 'arc-flipped', whyWrong: '$\\frac{2}{8}$ puts the change in $x$ on top.' },
        { id: 'D', text: '$8$', correct: false, misconceptionId: 'arc-no-divide', whyWrong: '$8 = f(3) - f(1)$ is the total change; divide by $3 - 1$.' },
      ],
      explanation: '$\\frac{f(3) - f(1)}{3 - 1} = \\frac{9 - 1}{2} = 4$.',
    }),
    mcq({
      id: 'arc-2',
      conceptId: 'average-rate-of-change',
      intendedDifficulty: 5,
      stem: 'Let $f(x) = x^3$. What is the slope of the secant line through $(1, f(1))$ and $(3, f(3))$?',
      options: [
        { id: 'A', text: '$13$', correct: true, misconceptionId: null },
        { id: 'B', text: '$14$', correct: false, misconceptionId: 'arc-average-of-values', whyWrong: '$14 = \\frac{1 + 27}{2}$ averages the outputs.' },
        { id: 'C', text: '$26$', correct: false, misconceptionId: 'arc-no-divide', whyWrong: '$26 = f(3) - f(1)$ forgets to divide by $3 - 1 = 2$.' },
        { id: 'D', text: '$\\frac{1}{13}$', correct: false, misconceptionId: 'arc-flipped', whyWrong: 'The slope is rise over run, not run over rise.' },
      ],
      explanation: 'Slope $= \\frac{f(3) - f(1)}{3 - 1} = \\frac{27 - 1}{2} = 13$.',
    }),
  ],
}

const limits: PrerequisiteLesson = {
  conceptId: 'limits-intuition',
  name: 'Limits: what a value approaches',
  keyConcept:
    '$\\lim_{x \\to a} f(x)$ is the value $f(x)$ gets close to as $x$ gets close to $a$, not necessarily $f(a)$. It can exist even where $f(a)$ is undefined, e.g. $\\frac{x^2 - 1}{x - 1} \\to 2$ as $x \\to 1$.',
  misconceptions: [
    { id: 'limit-is-value', text: 'The limit at $a$ is always $f(a)$', correction: 'The limit only looks at inputs near $a$, never at $a$ itself; $f(a)$ can differ or be missing.' },
    { id: 'limit-undefined-point', text: 'If $f(a)$ is undefined or out of place, the limit does not exist', correction: 'What happens exactly at $a$ does not matter; only the values near $a$ do.' },
    { id: 'zero-over-zero', text: '$\\frac{0}{0}$ is $0$', correction: '$\\frac{0}{0}$ is undefined: it says the expression must be simplified or approached, not that the answer is $0$.' },
  ],
  pool: [
    mcq({
      id: 'lim-1',
      conceptId: 'limits-intuition',
      intendedDifficulty: 4,
      stem: 'Let $g(x) = \\frac{x^2 - 1}{x - 1}$. What happens to $g(x)$ as $x$ gets close to $1$?',
      options: [
        { id: 'A', text: 'It gets close to $0$, because $\\frac{0}{0} = 0$', correct: false, misconceptionId: 'zero-over-zero', whyWrong: '$\\frac{0}{0}$ is undefined, not $0$; simplify first.' },
        { id: 'B', text: 'It gets close to $2$', correct: true, misconceptionId: null },
        { id: 'C', text: 'It approaches nothing, because $g(1)$ is undefined', correct: false, misconceptionId: 'limit-undefined-point', whyWrong: 'The limit ignores $x = 1$ itself; near $1$, $g(x) = x + 1$ is close to $2$.' },
      ],
      explanation: 'For $x \\neq 1$, $g(x) = \\frac{(x - 1)(x + 1)}{x - 1} = x + 1$, which gets close to $2$.',
    }),
    mcq({
      id: 'lim-2',
      conceptId: 'limits-intuition',
      intendedDifficulty: 5,
      stem: 'Let $h(x) = 5$ for every $x \\neq 2$, and $h(2) = 0$. What does $h(x)$ approach as $x \\to 2$?',
      options: [
        { id: 'A', text: '$0$', correct: false, misconceptionId: 'limit-is-value', whyWrong: '$0$ is the value AT $2$; the limit looks at values NEAR $2$, which are all $5$.' },
        { id: 'B', text: 'Nothing: the limit does not exist', correct: false, misconceptionId: 'limit-undefined-point', whyWrong: 'One out-of-place point does not stop the nearby values from approaching $5$.' },
        { id: 'C', text: '$5$', correct: true, misconceptionId: null },
      ],
      explanation: 'Every input near $2$ (but not $2$) gives $5$, so $\\lim_{x \\to 2} h(x) = 5$, whatever $h(2)$ is.',
    }),
  ],
}

const secantToTangent: PrerequisiteLesson = {
  conceptId: 'secant-to-tangent',
  name: 'From secant to tangent',
  keyConcept:
    'The secant slope between $x = a$ and $x = a + h$ is $\\frac{f(a + h) - f(a)}{h}$. As $h \\to 0$ the secant turns into the tangent line, and its slope approaches the tangent slope.',
  misconceptions: [
    { id: 'plug-h-zero', text: 'Just set $h = 0$ in $\\frac{f(a + h) - f(a)}{h}$; $\\frac{0}{0}$ means the slope is $0$ or cannot be found', correction: 'At $h = 0$ the quotient is undefined; simplify for $h \\neq 0$ first, then let $h \\to 0$.' },
    { id: 'secant-is-tangent', text: 'A secant slope already is the tangent slope', correction: 'A secant uses two points a distance $h$ apart; only its limit as $h \\to 0$ is the tangent slope.' },
  ],
  pool: [
    mcq({
      id: 'st-1',
      conceptId: 'secant-to-tangent',
      intendedDifficulty: 5,
      stem: 'For $f(x) = x^2$, the secant slope between $x = 1$ and $x = 1 + h$ simplifies to $2 + h$. What does it approach as $h \\to 0$?',
      options: [
        { id: 'A', text: '$0$', correct: false, misconceptionId: 'plug-h-zero', whyWrong: 'Setting $h = 0$ in the original quotient gives $\\frac{0}{0}$, which is undefined, not $0$; use the simplified $2 + h$.' },
        { id: 'B', text: '$3$', correct: false, misconceptionId: 'secant-is-tangent', whyWrong: '$3$ is the secant slope for $h = 1$; the tangent needs $h \\to 0$.' },
        { id: 'C', text: '$2$', correct: true, misconceptionId: null },
      ],
      explanation: 'As $h \\to 0$, $2 + h \\to 2$: the tangent slope of $x^2$ at $x = 1$ is $2$.',
    }),
    mcq({
      id: 'st-2',
      conceptId: 'secant-to-tangent',
      intendedDifficulty: 6,
      stem: 'What is the slope of the tangent line to $f(x) = x^2$ at $x = 3$?',
      options: [
        { id: 'A', text: '$6$', correct: true, misconceptionId: null },
        { id: 'B', text: '$7$', correct: false, misconceptionId: 'secant-is-tangent', whyWrong: '$7 = \\frac{16 - 9}{1}$ is the secant slope from $3$ to $4$, not the tangent.' },
        { id: 'C', text: 'It cannot be found, because $h = 0$ gives $\\frac{0}{0}$', correct: false, misconceptionId: 'plug-h-zero', whyWrong: 'Simplify first: $\\frac{(3 + h)^2 - 9}{h} = 6 + h \\to 6$.' },
      ],
      explanation: '$\\frac{(3 + h)^2 - 9}{h} = 6 + h$, which approaches $6$ as $h \\to 0$.',
    }),
  ],
}

/** Lessons keyed by roadmap node id (`conceptId` = node id). */
export const precalcDemoLessons: PrerequisiteLesson[] = [functionsAndGraphs, averageRate, limits, secantToTangent]
