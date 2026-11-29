/**
 * A SIMULATED class for the demo of the professor's Socratic report: 30 students' answers to the demo lecture's
 * foundational questions, follow-ups and reveals. Not real students: the report labels them "simulated", and real
 * answers are added on top. Deterministic (seeded), so the demo shows the same numbers every time.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * Model: each student has an ability; each question a target first-try accuracy. A wrong first try picks a wrong
 * option by the question's misconception weights (or answers "I don't know"); then up to 3 follow-ups, each right
 * with a chance that grows with ability; still wrong after 3 = the answer is revealed. 3 students have not started,
 * 5 stopped part-way. Not model output: plain seed data (CLAUDE.md allows precomputed demo material).
 */
import type { AnswerRow } from '../../db/ports'
import type { PrerequisiteLesson } from '../lesson'
import { precalcDemoLessons } from './precalc-demo'

export const SIMULATED_STUDENTS = 30

const HAND_WRITTEN_QUESTIONS = new Set(precalcDemoLessons.flatMap((l) => l.pool.map((q) => q.id)))

/**
 * The simulated class answered the hand-written demo questions: a professor's own plan replaces them, and then there is
 * no simulated class. The one check behind "is a simulated class available", used by the Socratic report and by the
 * readiness overview so the two screens always agree (vacuously true for a lecture without questions).
 */
export const onlyHandWrittenQuestions = (lessons: readonly PrerequisiteLesson[]): boolean =>
  lessons.every((l) => l.pool.every((q) => HAND_WRITTEN_QUESTIONS.has(q.id)))

/** Target first-try accuracy per question (a realistic spread: some questions are clearly harder). */
const TARGET: Record<string, number> = {
  'fg-1': 0.45, 'fg-2': 0.7, 'fg-3': 0.55,
  'arc-1': 0.65, 'arc-2': 0.45, 'arc-3': 0.78,
  'lim-1': 0.62, 'lim-2': 0.5, 'lim-3': 0.55, 'lim-4': 0.85,
  'st-1': 0.72, 'st-2': 0.38, 'st-3': 0.6,
}

/** Which wrong options students who miss a question tend to pick (by option id); unlisted = equal weights. */
const WRONG_WEIGHTS: Record<string, Record<string, number>> = {
  'fg-1': { A: 0.3, B: 0.7, D: 0 }, // (a+h)^2 = a^2 + h^2 dominates; nobody splits f over the sum
  'arc-1': { A: 0.55, B: 0.3, D: 0.15 },
  'arc-2': { B: 0.75, C: 0.25 },
  'lim-1': { A: 0.4, C: 0.6 },
  'lim-2': { A: 0.7, B: 0.3 },
  'st-2': { B: 0.7, C: 0.3 },
}

/** mulberry32: a small, deterministic PRNG. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))
const logit = (p: number) => Math.log(p / (1 - p))

export function simulatedClassAnswers(lectureId: string, lessons: readonly PrerequisiteLesson[], seed = 2026): AnswerRow[] {
  const rand = rng(seed)
  const normal = () => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand())
  const rows: AnswerRow[] = []
  const start = Date.parse('2026-11-28T17:00:00Z')

  for (let s = 1; s <= SIMULATED_STUDENTS; s++) {
    const studentId = `sim-${String(s).padStart(2, '0')}`
    const ability = normal()
    if (s > SIMULATED_STUDENTS - 3) continue // 3 have not started
    const stopsAfterNodes = s > SIMULATED_STUDENTS - 8 ? 2 : lessons.length // 5 stopped part-way
    let t = start + Math.floor(rand() * 6 * 3600_000) // they start at different times
    let seq = 0
    const push = (nodeId: string, correct: boolean, dontKnow: boolean, meta: Record<string, unknown>) => {
      t += 25_000 + Math.floor(rand() * 95_000)
      seq++
      rows.push({
        id: `${studentId}-${seq}`,
        sessionId: `sim-session-${studentId}`,
        studentId,
        lectureId,
        nodeId,
        toolUseId: `${studentId}-tool-${seq}`,
        mode: 'socratic',
        questionKind: 'ask_socratic',
        correct,
        confidence: dontKnow ? null : Math.round(correct ? 60 + rand() * 35 : 30 + rand() * 60),
        dontKnow,
        studentText: null,
        meta,
        createdAt: new Date(t).toISOString(),
      })
    }

    lessons.slice(0, stopsAfterNodes).forEach((lesson) => {
      for (const q of lesson.pool) {
        const p = sigmoid(logit(TARGET[q.id] ?? 0.6) + 1.1 * ability)
        const correctOpt = q.options.find((o) => o.correct)!
        if (rand() < p) {
          push(lesson.conceptId, true, false, { source: 'foundational', questionId: q.id, stem: q.stem, pickedLabel: correctOpt.text, misconceptionId: null, difficulty: q.intendedDifficulty })
          continue
        }
        // Wrong first try: "I don't know" sometimes, else a misconception by weight
        const wrongOpts = q.options.filter((o) => !o.correct)
        const w = WRONG_WEIGHTS[q.id]
        const weights = wrongOpts.map((o) => (w ? (w[o.id] ?? 0) : 1))
        const sum = weights.reduce((a, b) => a + b, 0) || 1
        let r = rand() * sum
        const picked = wrongOpts.find((_, i) => (r -= weights[i]) < 0) ?? wrongOpts[0]
        const dontKnow = rand() < 0.07
        push(lesson.conceptId, false, dontKnow, {
          source: 'foundational',
          questionId: q.id,
          stem: q.stem,
          pickedLabel: dontKnow ? null : picked.text,
          misconceptionId: dontKnow ? null : picked.misconceptionId,
          difficulty: q.intendedDifficulty,
        })
        // Up to 3 follow-ups on the picked misconception; still wrong after 3 = revealed
        for (let f = 0; f < 3; f++) {
          const ok = rand() < sigmoid(0.2 + 0.9 * ability + 0.35 * f)
          push(lesson.conceptId, ok, false, { source: 'followup', questionId: null, stem: 'simulated follow-up', pickedLabel: null, misconceptionId: ok ? null : picked.misconceptionId, difficulty: null })
          if (ok) break
        }
      }
    })
  }
  return rows
}
