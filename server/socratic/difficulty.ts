/**
 * Difficulty for the Socratic mode: a 1–10 scale with anchored descriptions, and a per-student target
 * that moves by a step set by the student's engagement state.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * - Each concept starts at its foundational (anchor) question's difficulty (team decision: reset per
 *   concept, so every concept is a clean comparison point for the lecturer report).
 * - After each answer the target moves: high frustration −3, moderate −2, low −1, sweet spot 0,
 *   low boredom +1, moderate +2, high +3, clamped to 1–10. Background: adaptive "staircase" procedures,
 *   which move difficulty after each response to converge on a target success rate.
 * - A candidate question is on target within ±DIFFICULTY_TOLERANCE. Labels are the generator's or the
 *   professor's estimate; to be calibrated from real answers later (docs/socratic-to-revise.md).
 *
 * ⚠ PRELIMINARY step sizes and tolerance: listed in docs/socratic-to-revise.md.
 */
import type { EngagementLevel, EngagementState, EngagementZone } from './engagement'

export const MIN_DIFFICULTY = 1
export const MAX_DIFFICULTY = 10
export const DIFFICULTY_TOLERANCE = 1
/** Cap for a quick confirmation question, e.g. after a slip. */
export const CONFIRMATION_DIFFICULTY = 2

/** Shared meaning of each level, used in prompts and by question authors. */
export const DIFFICULTY_SCALE = `Difficulty scale (1–10):
1–2: one step, every number given (e.g. half of a 4 × 8 rectangle).
3–4: one step, the student finds the numbers themselves (e.g. reads heights off a function).
5–6: two steps or a less familiar form (e.g. a trapezoid under a function on an interval).
7–8: several steps or combined pieces (e.g. a triangle plus a rectangle).
9–10: an edge case or transfer (e.g. negative values, unusual intervals, a general formula).`

const STEP: Record<EngagementZone, Partial<Record<EngagementLevel, number>>> = {
  frustration: { low: -1, moderate: -2, high: -3 },
  sweet_spot: { none: 0 },
  boredom: { low: 1, moderate: 2, high: 3 },
}

export function clampDifficulty(d: number): number {
  return Math.min(MAX_DIFFICULTY, Math.max(MIN_DIFFICULTY, Math.round(d)))
}

export function isValidDifficulty(d: number): boolean {
  return Number.isInteger(d) && d >= MIN_DIFFICULTY && d <= MAX_DIFFICULTY
}

/** The step for a state: −3 … +3. */
export function difficultyStep(engagement: Pick<EngagementState, 'zone' | 'level'>): number {
  return STEP[engagement.zone][engagement.level] ?? 0
}

/** Move the target after an answer, given the student's updated engagement. */
export function nextTargetDifficulty(current: number, engagement: Pick<EngagementState, 'zone' | 'level'>): number {
  return clampDifficulty(current + difficultyStep(engagement))
}

/** The difficulty to ask for now: the target, never above the student's cap. */
export function desiredDifficulty(student: { targetDifficulty: number; maxDifficulty?: number }): number {
  const cap = student.maxDifficulty ?? MAX_DIFFICULTY
  return clampDifficulty(Math.min(student.targetDifficulty, cap))
}

/** Signed distance of a candidate from the desired difficulty (positive = harder). */
export function difficultyGap(intended: number, desired: number): number {
  return intended - desired
}
