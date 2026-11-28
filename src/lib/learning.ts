/**
 * Pure learning logic shared by UI and server. No I/O, fully unit-tested.
 * OWNER: Teammate A.
 */
import type {
  AttemptRecord,
  ClaimStatus,
  LearnerState,
  PublicQuestion,
} from '../types/contracts'

export const EMPTY_STATE: LearnerState = { attempts: [], mastery: {} }

/** Covered = 1, partial = 0.5, missing = 0, averaged over claims. */
export function scoreClaims(statuses: ClaimStatus[]): number {
  if (statuses.length === 0) return 0
  const pts = statuses.reduce((s, st) => s + (st === 'covered' ? 1 : st === 'partial' ? 0.5 : 0), 0)
  return Math.round((pts / statuses.length) * 100) / 100
}

/** Map 1..5 confidence to 0..1 so it is comparable with a score. */
export function confidenceToProb(confidence: number): number {
  return (confidence - 1) / 4
}

/**
 * Mean of (stated confidence − first-answer score) across attempts.
 * > 0 means overconfident, < 0 underconfident. Uses the FIRST score because
 * that is what the learner was predicting.
 */
export function calibrationGap(attempts: AttemptRecord[]): number | null {
  if (attempts.length === 0) return null
  const sum = attempts.reduce((s, a) => s + (confidenceToProb(a.confidence) - a.firstScore), 0)
  return Math.round((sum / attempts.length) * 100) / 100
}

/**
 * Rounds where the learner's FIRST answer already corrected Kai's planted belief.
 * "Show your reasoning": spotting the mistake unprompted is the skill we want to see grow.
 */
export function mistakesSpotted(attempts: AttemptRecord[]): { spotted: number; total: number } {
  return { spotted: attempts.filter((a) => a.spottedMistake).length, total: attempts.length }
}

export type CalibrationLabel = 'overconfident' | 'calibrated' | 'underconfident'
export function calibrationLabel(gap: number): CalibrationLabel {
  if (gap > 0.2) return 'overconfident'
  if (gap < -0.2) return 'underconfident'
  return 'calibrated'
}

const MASTERY_WEIGHT = 0.5

export function recordAttempt(state: LearnerState, attempt: AttemptRecord): LearnerState {
  const prev = state.mastery[attempt.conceptId] ?? 0
  // Weight the first answer more than the after-hints answer: hints inflate the final score.
  const observed = 0.7 * attempt.firstScore + 0.3 * attempt.finalScore
  const next = prev === 0 && !state.attempts.some((a) => a.conceptId === attempt.conceptId)
    ? observed
    : (1 - MASTERY_WEIGHT) * prev + MASTERY_WEIGHT * observed
  return {
    attempts: [...state.attempts, attempt],
    mastery: { ...state.mastery, [attempt.conceptId]: Math.round(next * 100) / 100 },
  }
}

export type NextReason =
  | 'targets-misconception'
  | 'prerequisite-gap'
  | 'harder-same-concept'
  | 'retry-same-level'
  | 'weakest-concept'
  | 'unseen'
  | 'review'

export interface NextPick {
  questionId: string
  reason: NextReason
}

/**
 * Adaptation rule (Bonus 1), in priority order:
 *  1. The learner agreed with a misconception at any point last round → an unseen question that targets it.
 *  2. Last first-score ≥ 0.8 → harder unseen question in the same concept.
 *  3. Last first-score < 0.5 → unseen question in same concept at same or lower level.
 *  4. Otherwise → unseen question from the weakest concept.
 *  5. Everything seen → the question with the lowest final score (review).
 */
export function selectNext(state: LearnerState, bank: PublicQuestion[]): NextPick | null {
  if (bank.length === 0) return null
  const seen = new Set(state.attempts.map((a) => a.questionId))
  const unseen = bank.filter((q) => !seen.has(q.id))
  const last = state.attempts.at(-1)

  if (!last) {
    const first = [...bank].sort((a, b) => a.difficulty - b.difficulty)[0]
    return { questionId: first.id, reason: 'unseen' }
  }

  if (last.misconceptionIds.length > 0) {
    const target = unseen.find((q) => q.targetsMisconceptions.some((m) => last.misconceptionIds.includes(m)))
    if (target) return { questionId: target.id, reason: 'targets-misconception' }
  }

  const sameConcept = unseen.filter((q) => q.conceptId === last.conceptId)
  if (last.firstScore >= 0.8) {
    const harder = sameConcept.filter((q) => q.difficulty > last.difficulty).sort((a, b) => a.difficulty - b.difficulty)[0]
    if (harder) return { questionId: harder.id, reason: 'harder-same-concept' }
  } else if (last.firstScore < 0.5) {
    const retry = sameConcept.filter((q) => q.difficulty <= last.difficulty).sort((a, b) => b.difficulty - a.difficulty)[0]
    if (retry) return { questionId: retry.id, reason: 'retry-same-level' }
  }

  if (unseen.length > 0) {
    const weakest = [...unseen].sort(
      (a, b) => (state.mastery[a.conceptId] ?? 0) - (state.mastery[b.conceptId] ?? 0) || a.difficulty - b.difficulty,
    )[0]
    return { questionId: weakest.id, reason: 'weakest-concept' }
  }

  const byScore = new Map<string, number>()
  for (const a of state.attempts) byScore.set(a.questionId, a.finalScore)
  const review = [...bank].sort((a, b) => (byScore.get(a.id) ?? 0) - (byScore.get(b.id) ?? 0))[0]
  return { questionId: review.id, reason: 'review' }
}

export const NEXT_REASON_TEXT: Record<NextReason, string> = {
  'targets-misconception': 'Picked because you went along with a mistake last round. Let’s make sure it’s gone.',
  'prerequisite-gap': 'Let’s shore up the underlying idea first before coming back to that one.',
  'harder-same-concept': 'You set Kai straight right away, so here is a harder one on the same topic.',
  'retry-same-level': 'Same topic, same level: let’s make it stick.',
  'weakest-concept': 'Switching to your weakest topic.',
  unseen: 'Starting with the basics.',
  review: 'Reviewing your weakest answer so far.',
}
