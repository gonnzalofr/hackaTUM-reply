/**
 * Foundational questions for the seeded demo lecture "Limits & Derivatives Intuition" (`lecture-precalc-1`),
 * one lesson per roadmap node, built on the professor's own material: TU/e Calculus 2WBB0, Week 3 Lecture 1
 * "Limits and Continuity" (difference quotient, cautionary tales, domain of compositions, epsilon-delta) and the
 * pre-lecture notes for Lecture 3.2 (tangents to y = x^2).
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md). Server-only: holds answer keys.
 *
 * Every student answers every foundational question of a node, in this order. Every wrong option maps to a
 * misconception of the node; every correct answer is recomputed in tests/socratic-mode.test.ts.
 * Maths is LaTeX, as the shared question-tools prompt requires.
 */
import type { Mcq } from '../followup'
import type { KnownMisconception } from '../explain'
import type { PrerequisiteLesson } from '../lesson'

const mcq = (q: Omit<Mcq, 'targetMisconceptionId'>): Mcq => ({ targetMisconceptionId: null, ...q })

/** Used by several nodes: the expansion every difference quotient relies on. */
const squareDistributes: KnownMisconception = {
  id: 'square-distributes',
  text: '$(a+h)^2$ is $a^2 + h^2$',
  correction: '$(a+h)^2 = a^2 + 2ah + h^2$: the cross term $2ah$ is exactly what survives in a difference quotient.',
}

// ── 1. Functions and graphs ─────────────────────────────────────────────────

const functionsAndGraphs: PrerequisiteLesson = {
  conceptId: 'functions-and-graphs',
  name: 'Functions and graphs',
  keyConcept:
    '$f(a+h)$ means: put $a+h$ into $f$ wherever $x$ was. A function\'s domain is fixed by its formula as given: $\\operatorname{dom}(f \\circ g) = \\{x \\in \\operatorname{dom}(g) : g(x) \\in \\operatorname{dom}(f)\\}$, even if the formula simplifies afterwards.',
  misconceptions: [
    squareDistributes,
    { id: 'fx-plus-h-adds', text: '$f(x+h)$ is $f(x) + h$', correction: '$f(x+h)$ is the output at the input $x+h$; for most functions it is not $f(x) + h$.' },
    { id: 'fx-distributes', text: '$f(a+b)$ is $f(a) + f(b)$', correction: 'Only functions of the form $f(x) = kx$ split over a sum; in general you evaluate $f$ at the sum.' },
    { id: 'domain-from-simplified', text: 'The domain can be read off the simplified formula', correction: 'Simplifying can hide a point where the original formula is undefined; the domain comes from the formula as given.' },
    { id: 'excludes-numerator-zeros', text: 'Points where the numerator is $0$ are left out of the domain', correction: 'Only a zero denominator makes a fraction undefined; a zero numerator just gives the value $0$.' },
    { id: 'compose-is-multiply', text: '$(f \\circ g)(x)$ means $f(x) \\cdot g(x)$', correction: '$(f \\circ g)(x) = f(g(x))$: you feed the output of $g$ into $f$.' },
  ],
  pool: [
    mcq({
      id: 'fg-1',
      conceptId: 'functions-and-graphs',
      intendedDifficulty: 3,
      stem: 'Let $f(x) = x^2 + 1$. What is $f(a + h)$?',
      options: [
        { id: 'A', text: '$a^2 + 1 + h$', correct: false, misconceptionId: 'fx-plus-h-adds', whyWrong: 'That adds $h$ to the output $f(a)$ instead of putting $a + h$ into $f$.' },
        { id: 'B', text: '$a^2 + h^2 + 1$', correct: false, misconceptionId: 'square-distributes', whyWrong: '$(a+h)^2$ is not $a^2 + h^2$: the cross term $2ah$ is missing.' },
        { id: 'C', text: '$a^2 + 2ah + h^2 + 1$', correct: true, misconceptionId: null },
        { id: 'D', text: '$a^2 + h^2 + 2$', correct: false, misconceptionId: 'fx-distributes', whyWrong: 'That is $f(a) + f(h)$: $f$ does not split over a sum.' },
      ],
      explanation: 'Replace $x$ by $a + h$: $(a+h)^2 + 1 = a^2 + 2ah + h^2 + 1$.',
    }),
    mcq({
      id: 'fg-2',
      conceptId: 'functions-and-graphs',
      intendedDifficulty: 3,
      stem: 'What is the domain of $h(x) = \\dfrac{x^2 - 1}{x - 1}$?',
      options: [
        { id: 'A', text: 'All real numbers, because $h(x) = x + 1$', correct: false, misconceptionId: 'domain-from-simplified', whyWrong: 'At $x = 1$ the formula as given divides by $0$; simplifying afterwards does not change that.' },
        { id: 'B', text: 'All real $x$ except $x = 1$', correct: true, misconceptionId: null },
        { id: 'C', text: 'All real $x$ except $x = 1$ and $x = -1$', correct: false, misconceptionId: 'excludes-numerator-zeros', whyWrong: 'At $x = -1$ only the numerator is $0$, so $h(-1) = 0$ is perfectly defined.' },
      ],
      explanation: 'Only the denominator matters: $x - 1 = 0$ exactly at $x = 1$, so $\\operatorname{dom}(h) = \\mathbb{R} \\setminus \\{1\\}$.',
    }),
    mcq({
      id: 'fg-3',
      conceptId: 'functions-and-graphs',
      intendedDifficulty: 5,
      stem: 'Let $f(x) = \\frac{1}{x}$ and $g(x) = \\frac{1}{x}$. What is $(f \\circ g)(x)$, and for which $x$ is it defined?',
      options: [
        { id: 'A', text: '$x$, for all real $x$', correct: false, misconceptionId: 'domain-from-simplified', whyWrong: '$g(0)$ is undefined, so $0 \\notin \\operatorname{dom}(f \\circ g)$, even though the result simplifies to $x$.' },
        { id: 'B', text: '$\\frac{1}{x^2}$, for $x \\neq 0$', correct: false, misconceptionId: 'compose-is-multiply', whyWrong: 'That is $f(x) \\cdot g(x)$; composing means $f(g(x))$.' },
        { id: 'C', text: '$x$, for $x \\neq 0$', correct: true, misconceptionId: null },
      ],
      explanation: '$f(g(x)) = \\frac{1}{1/x} = x$, but only for $x \\in \\operatorname{dom}(g)$ with $g(x) \\in \\operatorname{dom}(f)$, so $x \\neq 0$.',
    }),
  ],
}

// ── 2. Average rate of change ───────────────────────────────────────────────

const averageRate: PrerequisiteLesson = {
  conceptId: 'average-rate-of-change',
  name: 'Average rate of change',
  keyConcept:
    'If $f(t)$ is position at time $t$, the average velocity on $[t_1, t_2]$ is the difference quotient $\\frac{f(t_2) - f(t_1)}{t_2 - t_1} = \\frac{f(t_1 + \\Delta t) - f(t_1)}{\\Delta t}$: change in position per unit of time, the slope of the secant line.',
  misconceptions: [
    squareDistributes,
    { id: 'arc-average-of-values', text: 'The average rate of change is the average of the values, $\\frac{f(t_1) + f(t_2)}{2}$', correction: 'A rate compares the change in output to the change in input; averaging positions measures where, not how fast.' },
    { id: 'arc-flipped', text: 'It is $\\frac{t_2 - t_1}{f(t_2) - f(t_1)}$', correction: 'Velocity is distance per time: the change in position goes on top.' },
    { id: 'arc-no-divide', text: 'It is just the change in position, $f(t_2) - f(t_1)$', correction: 'Without dividing by $t_2 - t_1$ you get the total distance covered, not the distance per hour.' },
    { id: 'arc-zero-means-still', text: 'An average velocity of $0$ means the car never moved', correction: 'It only means it ended where it started; it can drive away and back in between.' },
    { id: 'rate-vs-value', text: 'A rate of $0$ means the values themselves are $0$', correction: 'A rate measures change: a rate of $0$ says the start and end values are equal, not that they are $0$.' },
  ],
  pool: [
    mcq({
      id: 'arc-1',
      conceptId: 'average-rate-of-change',
      intendedDifficulty: 3,
      stem: 'A car\'s position after $t$ hours is $f(t) = 3t^2$ km. What is its average velocity for $t \\in [1, 3]$, in km/h?',
      options: [
        { id: 'A', text: '$15$', correct: false, misconceptionId: 'arc-average-of-values', whyWrong: '$15 = \\frac{3 + 27}{2}$ averages the positions instead of dividing the distance by the time.' },
        { id: 'B', text: '$24$', correct: false, misconceptionId: 'arc-no-divide', whyWrong: '$24 = f(3) - f(1)$ km is the distance; it took $2$ hours.' },
        { id: 'C', text: '$12$', correct: true, misconceptionId: null },
        { id: 'D', text: '$\\frac{1}{12}$', correct: false, misconceptionId: 'arc-flipped', whyWrong: 'That is hours per km: time over distance.' },
      ],
      explanation: '$\\frac{f(3) - f(1)}{3 - 1} = \\frac{27 - 3}{2} = 12$ km/h.',
    }),
    mcq({
      id: 'arc-2',
      conceptId: 'average-rate-of-change',
      intendedDifficulty: 5,
      stem: 'Let $f(t) = t^2 + t$. Simplify the difference quotient $\\frac{f(2 + \\Delta t) - f(2)}{\\Delta t}$ for $\\Delta t \\neq 0$.',
      options: [
        { id: 'A', text: '$5 + \\Delta t$', correct: true, misconceptionId: null },
        { id: 'B', text: '$1 + \\Delta t$', correct: false, misconceptionId: 'square-distributes', whyWrong: 'Using $(2 + \\Delta t)^2 = 4 + (\\Delta t)^2$ drops the cross term $4\\Delta t$.' },
        { id: 'C', text: '$5\\Delta t + (\\Delta t)^2$', correct: false, misconceptionId: 'arc-no-divide', whyWrong: 'That is the change in $f$; the quotient still divides it by $\\Delta t$.' },
      ],
      explanation: '$f(2 + \\Delta t) - f(2) = (4 + 4\\Delta t + (\\Delta t)^2 + 2 + \\Delta t) - 6 = 5\\Delta t + (\\Delta t)^2$; dividing by $\\Delta t$ gives $5 + \\Delta t$.',
    }),
    mcq({
      id: 'arc-3',
      conceptId: 'average-rate-of-change',
      intendedDifficulty: 4,
      stem: 'A car\'s average velocity for $t \\in [t_1, t_2]$ is $0$. What must be true?',
      options: [
        { id: 'A', text: 'The car never moved during $[t_1, t_2]$', correct: false, misconceptionId: 'arc-zero-means-still', whyWrong: 'It could drive $10$ km away and back: the average velocity is still $0$.' },
        { id: 'B', text: '$f(t_1) = f(t_2) = 0$', correct: false, misconceptionId: 'rate-vs-value', whyWrong: 'Only the change is $0$; the car can start and end at km $5$.' },
        { id: 'C', text: '$f(t_1) = f(t_2)$: it ends where it started', correct: true, misconceptionId: null },
      ],
      explanation: '$\\frac{f(t_2) - f(t_1)}{t_2 - t_1} = 0$ exactly when $f(t_2) = f(t_1)$; what happens in between does not enter the quotient.',
    }),
  ],
}

// ── 3. Limits ───────────────────────────────────────────────────────────────

const limits: PrerequisiteLesson = {
  conceptId: 'limits-intuition',
  name: 'Limits: what a value approaches',
  keyConcept:
    '$\\lim_{x \\to a} f(x) = L$ means $f(x)$ is as close to $L$ as we want for all $x$ close enough to $a$ (but not equal to $a$): $|f(x) - L| < \\varepsilon$ whenever $0 < |x - a| < \\delta$. It depends only on values near $a$, never on $f(a)$, and both sides must agree.',
  misconceptions: [
    { id: 'limit-is-value', text: 'The limit at $a$ is always $f(a)$', correction: 'The limit only looks at $x$ near $a$, never at $a$ itself; $f(a)$ can differ or be missing.' },
    { id: 'limit-undefined-point', text: 'If $f(a)$ is undefined or out of place, the limit does not exist', correction: 'What happens exactly at $a$ does not matter; only the values near $a$ do.' },
    { id: 'zero-over-zero', text: '$\\frac{0}{0}$ is $0$', correction: '$\\frac{0}{0}$ is undefined: it says simplify first, not that the answer is $0$.' },
    { id: 'reciprocal-small', text: '$\\frac{1}{x}$ gets small when $x$ gets small', correction: 'Dividing by a tiny number gives a huge one: $\\frac{1}{0.001} = 1000$.' },
    { id: 'one-side-enough', text: 'One side is enough to find a limit', correction: 'The two-sided limit exists only if the left and right limits exist and agree.' },
    { id: 'abs-ignore', text: '$|x - a| < \\delta$ just means $x - a < \\delta$', correction: '$|x - a| < \\delta$ is a distance: $x$ lies within $\\delta$ of $a$ on BOTH sides, $a - \\delta < x < a + \\delta$.' },
    { id: 'abs-centred-at-zero', text: '$|x - a| < \\delta$ means $-\\delta < x < \\delta$', correction: 'The interval is centred at $a$, not at $0$: $a - \\delta < x < a + \\delta$.' },
  ],
  pool: [
    mcq({
      id: 'lim-1',
      conceptId: 'limits-intuition',
      intendedDifficulty: 4,
      stem: 'Let $f(x) = \\frac{x^2 - 1}{x - 1}$. What happens to $f(x)$ as $x$ gets close to $1$?',
      options: [
        { id: 'A', text: 'It gets close to $0$, because $\\frac{0}{0} = 0$', correct: false, misconceptionId: 'zero-over-zero', whyWrong: '$\\frac{0}{0}$ is undefined, not $0$; simplify first.' },
        { id: 'B', text: 'It gets close to $2$', correct: true, misconceptionId: null },
        { id: 'C', text: 'It approaches nothing, because $f(1)$ is undefined', correct: false, misconceptionId: 'limit-undefined-point', whyWrong: 'The limit ignores $x = 1$ itself; near $1$, $f(x) = x + 1$ is close to $2$.' },
      ],
      explanation: 'For $x \\neq 1$, $f(x) = \\frac{(x - 1)(x + 1)}{x - 1} = x + 1$, which gets close to $2$.',
    }),
    mcq({
      id: 'lim-2',
      conceptId: 'limits-intuition',
      intendedDifficulty: 4,
      stem: 'Let $f(x) = x$ for $x \\neq 2$, and $f(2) = 1$. What is $\\lim_{x \\to 2} f(x)$?',
      options: [
        { id: 'A', text: '$1$', correct: false, misconceptionId: 'limit-is-value', whyWrong: '$1$ is the value AT $2$; the limit looks at values NEAR $2$, which are close to $2$.' },
        { id: 'B', text: 'It does not exist, because the graph jumps at $2$', correct: false, misconceptionId: 'limit-undefined-point', whyWrong: 'One out-of-place point does not stop the nearby values from approaching $2$.' },
        { id: 'C', text: '$2$', correct: true, misconceptionId: null },
      ],
      explanation: 'For $x$ near $2$ (but not $2$), $f(x) = x$ is close to $2$; the value $f(2) = 1$ does not enter the limit.',
    }),
    mcq({
      id: 'lim-3',
      conceptId: 'limits-intuition',
      intendedDifficulty: 5,
      stem: 'What is $\\lim_{x \\to 0} \\frac{1}{x}$?',
      options: [
        { id: 'A', text: '$0$', correct: false, misconceptionId: 'reciprocal-small', whyWrong: 'Dividing $1$ by a tiny number gives a huge number: $\\frac{1}{0.001} = 1000$.' },
        { id: 'B', text: '$+\\infty$', correct: false, misconceptionId: 'one-side-enough', whyWrong: 'That is only the right-hand side; from the left, $\\frac{1}{x} \\to -\\infty$.' },
        { id: 'C', text: 'It does not exist: from the left it goes to $-\\infty$, from the right to $+\\infty$', correct: true, misconceptionId: null },
      ],
      explanation: '$\\lim_{x \\to 0^-} \\frac{1}{x} = -\\infty$ and $\\lim_{x \\to 0^+} \\frac{1}{x} = +\\infty$ disagree, so the two-sided limit does not exist.',
    }),
    mcq({
      id: 'lim-4',
      conceptId: 'limits-intuition',
      intendedDifficulty: 3,
      stem: 'In the definition of the limit we use conditions like $|x - a| < \\delta$. Which $x$ satisfy $|x - 2| < 0.1$?',
      options: [
        { id: 'A', text: '$1.9 < x < 2.1$', correct: true, misconceptionId: null },
        { id: 'B', text: '$x < 2.1$', correct: false, misconceptionId: 'abs-ignore', whyWrong: 'Dropping the absolute value lets $x = -5$ in, which is far from $2$.' },
        { id: 'C', text: '$-0.1 < x < 0.1$', correct: false, misconceptionId: 'abs-centred-at-zero', whyWrong: 'That is the interval around $0$; $|x - 2|$ measures the distance to $2$.' },
      ],
      explanation: '$|x - 2| < 0.1$ means the distance from $x$ to $2$ is less than $0.1$: $2 - 0.1 < x < 2 + 0.1$.',
    }),
  ],
}

// ── 4. From secant to tangent ───────────────────────────────────────────────

const secantToTangent: PrerequisiteLesson = {
  conceptId: 'secant-to-tangent',
  name: 'From secant to tangent',
  keyConcept:
    'The secant through $(x_0, f(x_0))$ and $(x_0 + h, f(x_0 + h))$ has slope $\\frac{f(x_0 + h) - f(x_0)}{h}$. For smaller and smaller $h$ it approaches the tangent: its slope is $\\lim_{h \\to 0} \\frac{f(x_0 + h) - f(x_0)}{h}$, and the tangent line is $y = m(x - x_0) + y_0$.',
  misconceptions: [
    squareDistributes,
    { id: 'plug-h-zero', text: 'Just set $h = 0$ in $\\frac{f(x_0 + h) - f(x_0)}{h}$; $\\frac{0}{0}$ means the slope is $0$ or cannot be found', correction: 'At $h = 0$ the quotient is undefined; simplify for $h \\neq 0$ first, then let $h \\to 0$.' },
    { id: 'secant-is-tangent', text: 'A secant slope already is the tangent slope', correction: 'A secant uses two points a distance $h$ apart; only its limit as $h \\to 0$ is the tangent slope.' },
    { id: 'line-through-origin', text: 'A line with slope $m$ is always $y = mx$', correction: '$y = mx$ passes through $(0, 0)$; a line through $(x_0, y_0)$ is $y = m(x - x_0) + y_0$.' },
    { id: 'slope-is-value', text: 'The slope at a point is the function value there', correction: '$f(x_0)$ is the height of the point; the slope is the limit of the difference quotient.' },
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
      explanation: 'As $h \\to 0$, $2 + h \\to 2$: the tangent to $y = x^2$ at $x = 1$ has slope $2$.',
    }),
    mcq({
      id: 'st-2',
      conceptId: 'secant-to-tangent',
      intendedDifficulty: 6,
      stem: 'What is the slope of the tangent to $y = x^2$ at $x = a$, that is $\\lim_{h \\to 0} \\frac{(a + h)^2 - a^2}{h}$?',
      options: [
        { id: 'A', text: '$2a$', correct: true, misconceptionId: null },
        { id: 'B', text: '$0$, because $(a + h)^2 - a^2 = h^2$ and $\\frac{h^2}{h} = h \\to 0$', correct: false, misconceptionId: 'square-distributes', whyWrong: '$(a + h)^2 - a^2 = 2ah + h^2$, not $h^2$: the $2ah$ is what gives the slope.' },
        { id: 'C', text: 'It cannot be found, because $h = 0$ gives $\\frac{0}{0}$', correct: false, misconceptionId: 'plug-h-zero', whyWrong: 'Simplify first: $\\frac{2ah + h^2}{h} = 2a + h \\to 2a$.' },
      ],
      explanation: '$\\frac{(a + h)^2 - a^2}{h} = \\frac{2ah + h^2}{h} = 2a + h \\to 2a$ as $h \\to 0$.',
    }),
    mcq({
      id: 'st-3',
      conceptId: 'secant-to-tangent',
      intendedDifficulty: 6,
      stem: 'The tangent to $y = x^2$ at the point $(1, 1)$ has slope $2$. What is its equation?',
      options: [
        { id: 'A', text: '$y = 2x$', correct: false, misconceptionId: 'line-through-origin', whyWrong: '$y = 2x$ passes through $(0, 0)$ and $(1, 2)$, not through $(1, 1)$.' },
        { id: 'B', text: '$y - 1 = 2(x - 1)$', correct: true, misconceptionId: null },
        { id: 'C', text: '$y - 1 = 1 \\cdot (x - 1)$', correct: false, misconceptionId: 'slope-is-value', whyWrong: 'That uses the height $f(1) = 1$ as the slope; the slope is $2$.' },
      ],
      explanation: 'A line with slope $m$ through $(x_0, y_0)$ is $y - y_0 = m(x - x_0)$, here $y - 1 = 2(x - 1)$, i.e. $y = 2x - 1$.',
    }),
  ],
}

/** Lessons keyed by roadmap node id (`conceptId` = node id). */
export const precalcDemoLessons: PrerequisiteLesson[] = [functionsAndGraphs, averageRate, limits, secantToTangent]
