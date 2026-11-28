/**
 * Engagement estimate for the Socratic agent: is the student frustrated, in the sweet spot, or bored?
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * ⚠ PRELIMINARY: a first, basic, non-AI version. Thresholds and the smoothing factor are educated
 * guesses, not tuned on real students. Listed in docs/socratic-to-revise.md, revisit after playtests.
 *
 * Idea: lean on quantitative data only, namely how often the student answers correctly.
 * - Sweet spot is ~85% correct ("85% rule", Wilson et al. 2019, https://www.nature.com/articles/s41467-019-12552-4;
 *   derived for machine learners, so treat it as a target, not proof).
 * - Below the sweet spot → frustration (low / moderate / high).
 * - Above the sweet spot → boredom (low / moderate / high).
 *
 * The success rate is a recency-weighted percentage of correct answers (exponential moving average):
 * recent answers count more than old ones, and it starts at the sweet spot so the first answer
 * doesn't swing the estimate to an extreme. With the defaults:
 * - 1 wrong answer → low frustration, 2 in a row → moderate, 3 in a row → high.
 * - 2 right answers in a row → low boredom, 5 → moderate, 8 → high.
 * Plain counts are returned too, so the UI or the teacher report can show "7 of 9 right".
 *
 * Pure functions, no I/O: easy to unit test and safe to run on the client or the server.
 */

export type EngagementZone = 'frustration' | 'sweet_spot' | 'boredom'
export type EngagementLevel = 'none' | 'low' | 'moderate' | 'high'

export interface EngagementState {
  /** Recency-weighted share of correct answers, 0..1. */
  successRate: number
  zone: EngagementZone
  /** 'none' only in the sweet spot. */
  level: EngagementLevel
  answered: number
  correct: number
}

export interface EngagementConfig {
  /** Target success rate. */
  sweetSpot: number
  /** Weight of the newest answer in the moving average, 0..1. Higher = reacts faster. */
  alpha: number
  /** Lower bounds (inclusive) of the sweet spot and each boredom level; upper bounds of each frustration level. */
  bands: {
    frustrationHighBelow: number
    frustrationModerateBelow: number
    frustrationLowBelow: number
    boredomLowFrom: number
    boredomModerateFrom: number
    boredomHighFrom: number
  }
}

// PRELIMINARY values; see docs/socratic-to-revise.md.
export const DEFAULT_ENGAGEMENT_CONFIG: EngagementConfig = {
  sweetSpot: 0.85,
  alpha: 0.2,
  bands: {
    frustrationHighBelow: 0.5,
    frustrationModerateBelow: 0.65,
    frustrationLowBelow: 0.8, // sweet spot is [0.80, 0.90)
    boredomLowFrom: 0.9,
    boredomModerateFrom: 0.94,
    boredomHighFrom: 0.97,
  },
}

/** Where a fresh session starts: in the sweet spot, nothing answered yet. */
export function initialEngagement(config: EngagementConfig = DEFAULT_ENGAGEMENT_CONFIG): EngagementState {
  return classify(config.sweetSpot, 0, 0, config)
}

/** Fold one graded answer into the estimate. */
export function recordAnswer(
  state: EngagementState,
  wasCorrect: boolean,
  config: EngagementConfig = DEFAULT_ENGAGEMENT_CONFIG,
): EngagementState {
  const observed = wasCorrect ? 1 : 0
  const successRate = config.alpha * observed + (1 - config.alpha) * state.successRate
  return classify(successRate, state.answered + 1, state.correct + observed, config)
}

/** Replay a whole history of answers, oldest first. */
export function engagementFrom(
  answers: readonly boolean[],
  config: EngagementConfig = DEFAULT_ENGAGEMENT_CONFIG,
): EngagementState {
  return answers.reduce((s, ok) => recordAnswer(s, ok, config), initialEngagement(config))
}

function classify(successRate: number, answered: number, correct: number, config: EngagementConfig): EngagementState {
  const b = config.bands
  const base = { successRate, answered, correct }
  if (successRate < b.frustrationHighBelow) return { ...base, zone: 'frustration', level: 'high' }
  if (successRate < b.frustrationModerateBelow) return { ...base, zone: 'frustration', level: 'moderate' }
  if (successRate < b.frustrationLowBelow) return { ...base, zone: 'frustration', level: 'low' }
  if (successRate >= b.boredomHighFrom) return { ...base, zone: 'boredom', level: 'high' }
  if (successRate >= b.boredomModerateFrom) return { ...base, zone: 'boredom', level: 'moderate' }
  if (successRate >= b.boredomLowFrom) return { ...base, zone: 'boredom', level: 'low' }
  return { ...base, zone: 'sweet_spot', level: 'none' }
}
