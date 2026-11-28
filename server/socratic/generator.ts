/**
 * Follow-up generators for the Socratic mode: produce the next multiple-choice question that attacks the
 * misconception the student just picked. Every candidate still goes through nextFollowUp()'s checks.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * Code decides WHAT to ask (target misconception, difficulty); a generator only produces a candidate:
 *   - bankGenerator: picks from hand-written, pre-checked follow-ups (offline, for testing and as a demo
 *     backup). No AI.
 *   - liveGenerator: Haiku writes a new question (see generateMcqLive in llm.ts). Code then shuffles the
 *     options and relabels them A, B, C…, so the correct answer isn't always first, and assigns ids.
 *
 * offlineFollowUpDeps() trusts the hand-written bank for the AI checks (no drift, judge or solver call)
 * but keeps every code check (structure, student fit, repeats, graph distance).
 */
import { randomUUID } from 'node:crypto'
import { desiredDifficulty, DIFFICULTY_TOLERANCE, MAX_DIFFICULTY } from './difficulty'
import type { ConceptGraph } from './digression'
import type { KnownMisconception } from './explain'
import type { FollowUpDeps, Mcq, McqGenerator, McqOption, RegenerationFeedback, StudentContext } from './followup'
import type { PrerequisiteLesson } from './lesson'

// ── What to ask (code) ──────────────────────────────────────────────────────

// Difficulty lives in difficulty.ts (1–10 target, steps by engagement state); re-exported for callers.
export { desiredDifficulty } from './difficulty'

export interface GeneratorContext {
  lesson: PrerequisiteLesson
  student: StudentContext
  /** Questions already asked in this concept: never repeat one. */
  asked: readonly Mcq[]
}

// ── Bank generator (offline) ────────────────────────────────────────────────

/**
 * Picks unused bank questions for this concept: only ones that target the student's misconception,
 * within ±DIFFICULTY_TOLERANCE of desiredDifficulty(), closest first (never above maxDifficulty), so it
 * never spends an attempt on a candidate the difficulty check would reject. Each call returns the
 * next best one, skipping candidates already rejected. Throws when nothing is left, which uses up an
 * attempt and lets nextFollowUp() fall back to the professor pool.
 */
export function bankGenerator(bank: readonly Mcq[], ctx: GeneratorContext): McqGenerator {
  const tried = new Set<string>()
  return async (feedback: RegenerationFeedback | null) => {
    if (feedback) tried.add(feedback.rejected.id)
    const askedIds = new Set(ctx.asked.map((q) => q.id))
    const target = ctx.student.pickedMisconception?.id ?? null
    const want = desiredDifficulty(ctx.student)
    const cap = ctx.student.maxDifficulty ?? MAX_DIFFICULTY
    const candidates = bank
      .filter((q) => q.conceptId === ctx.lesson.conceptId && !askedIds.has(q.id) && !tried.has(q.id))
      .filter((q) => q.intendedDifficulty <= cap && Math.abs(q.intendedDifficulty - want) <= DIFFICULTY_TOLERANCE)
      .filter((q) => target === null || q.targetMisconceptionId === target)
      .sort((a, b) => Math.abs(a.intendedDifficulty - want) - Math.abs(b.intendedDifficulty - want))
    const next = candidates[0]
    if (!next) throw new Error('no unused bank follow-up for this misconception and difficulty')
    tried.add(next.id)
    return next
  }
}

/**
 * Offline checks: trust the hand-written bank for the AI checks (its answers are recomputed in tests),
 * keep all code checks. The "solver" looks the answer up in the bank by stem; a question that isn't in
 * the bank fails the solver check, so nothing unverified gets through offline.
 */
export function offlineFollowUpDeps(graph: ConceptGraph, bank: readonly Mcq[]): FollowUpDeps {
  const keyByStem = new Map(bank.map((q) => [q.stem, q.options.find((o) => o.correct)?.id]))
  return {
    graph,
    scoreDrift: async () => 0,
    judge: async () => ({ helpsUnderstanding: true, targetsStudentMistake: true, difficultyFit: 'right', reason: 'hand-written bank question' }),
    solve: async (stem) => {
      const key = keyByStem.get(stem)
      if (!key) throw new Error('offline: question is not in the hand-written bank')
      return { chosenOptionId: key, alsoDefensibleOptionIds: [] }
    },
  }
}

// ── Live generator ──────────────────────────────────────────────────────────

/** What the model returns: a question without ids, conceptId or option order guarantees. */
export interface RawGeneratedMcq {
  stem: string
  options: Array<{ text: string; correct: boolean; misconceptionId: string | null; whyWrong: string | null }>
  explanation: string
  /** 1–10 on the shared scale. */
  intendedDifficulty: number
}

export interface GenerationRequest {
  keyConcept: string
  misconceptions: readonly KnownMisconception[]
  /** The misconception to attack, or null for a neutral confirmation question (after a slip). */
  target: KnownMisconception | null
  /** Desired difficulty, 1–10 on the shared scale. */
  difficulty: number
  /** Stems already asked in this concept, so the model doesn't repeat them. */
  askedStems: string[]
  /** The student's last exchanges (already in StudentContext). */
  recent: StudentContext['recent']
  /** Why the previous candidate was rejected, if this is a regeneration. */
  feedback: { stem: string; reason: string } | null
}

export type RawMcqGenerator = (req: GenerationRequest) => Promise<RawGeneratedMcq>

const LABELS = ['A', 'B', 'C', 'D']

/** Fisher–Yates shuffle with an injectable random source. */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Turn the model's output into an Mcq: shuffled, relabelled options, fresh id, the lesson's conceptId. */
export function toMcq(
  raw: RawGeneratedMcq,
  lesson: PrerequisiteLesson,
  targetMisconceptionId: string | null,
  random: () => number = Math.random,
  newId: () => string = randomUUID,
): Mcq {
  const options: McqOption[] = shuffled(raw.options.slice(0, LABELS.length), random).map((o, i) => ({
    id: LABELS[i],
    text: o.text.trim(),
    correct: o.correct,
    misconceptionId: o.correct ? null : o.misconceptionId,
    ...(o.correct || !o.whyWrong ? {} : { whyWrong: o.whyWrong.trim() }),
  }))
  return {
    id: `gen-${lesson.conceptId}-${newId()}`,
    conceptId: lesson.conceptId,
    stem: raw.stem.trim(),
    options,
    targetMisconceptionId,
    intendedDifficulty: raw.intendedDifficulty,
    explanation: raw.explanation.trim(),
  }
}

/** Live generator: asks the model for a candidate that attacks the student's misconception. */
export function liveGenerator(
  ctx: GeneratorContext,
  generateRaw: RawMcqGenerator,
  opts: { random?: () => number; newId?: () => string } = {},
): McqGenerator {
  return async (feedback) => {
    const picked = ctx.student.pickedMisconception
    const target = picked ? (ctx.lesson.misconceptions.find((m) => m.id === picked.id) ?? null) : null
    const raw = await generateRaw({
      keyConcept: ctx.lesson.keyConcept,
      misconceptions: ctx.lesson.misconceptions,
      target,
      difficulty: desiredDifficulty(ctx.student),
      askedStems: ctx.asked.map((q) => q.stem),
      recent: ctx.student.recent,
      feedback: feedback ? { stem: feedback.rejected.stem, reason: feedback.report.detail } : null,
    })
    return toMcq(raw, ctx.lesson, target?.id ?? null, opts.random, opts.newId)
  }
}
