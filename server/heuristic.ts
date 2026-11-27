/**
 * Offline keyword grader. Used in DEMO_MODE and as the fallback when the model
 * call fails or returns something invalid. Deterministic and instant.
 * OWNER: Teammate C (keywords themselves are D's, in src/mocks/questions.ts).
 */
import type { ClaimStatus, Question } from '../src/types/contracts'

export interface RawGrade {
  claims: { claimId: string; status: ClaimStatus; evidence: string | null }[]
  misconceptionIds: string[]
  /** Model-written follow-up; the heuristic never writes one (code picks the authored probe). */
  followUp: string | null
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ')
}

/**
 * Start indexes of `k` in `t` where `k` begins a word ("heap" must not match inside "cheapest").
 * The end is left open on purpose so "chain" still matches "chains".
 */
function occurrences(t: string, k: string): number[] {
  const out: number[] = []
  for (let i = t.indexOf(k); i !== -1; i = t.indexOf(k, i + 1)) {
    if (i === 0 || !/[\p{L}\p{N}]/u.test(t[i - 1])) out.push(i)
  }
  return out
}

function hits(text: string, keywords: string[]): string[] {
  const t = normalize(text)
  return [...new Set(keywords.map(normalize))].filter((k) => occurrences(t, k).length > 0)
}

/**
 * Words that flip a misconception keyword into a rejection of it. The learner is
 * correcting Kai, so "it doesn't loop forever" quotes the misconception to deny it.
 */
const NEGATION = /(\bnot\b|\bno\b|\bnever\b|n't\b|\bnope\b|\bwrong\b|\bisnt\b|\bdoesnt\b|\bdont\b)/
const NEGATION_WINDOW = 30

/** Misconception keywords asserted (not denied) in `text`. */
function asserted(text: string, keywords: string[]): string[] {
  const t = normalize(text)
  return [...new Set(keywords.map(normalize))].filter((k) =>
    occurrences(t, k).some((i) => {
      // Only look back within the same clause.
      const before = t.slice(Math.max(0, i - NEGATION_WINDOW), i).split(/[.;:!?]/).at(-1) ?? ''
      return !NEGATION.test(before)
    }),
  )
}

/** Grade the whole transcript (first answer + follow-up answers) against the question's claims. */
export function heuristicGrade(question: Question, answers: string[]): RawGrade {
  const transcript = answers.join('\n')
  return {
    claims: question.keyClaims.map((c) => {
      const h = hits(transcript, c.keywords)
      const status: ClaimStatus = h.length >= 2 ? 'covered' : h.length === 1 ? 'partial' : 'missing'
      return { claimId: c.id, status, evidence: h.length ? `mentions “${h.join('”, “')}”` : null }
    }),
    // Only the latest answer counts for misconceptions: if the learner fixed it, drop it.
    misconceptionIds: question.misconceptions
      .filter((m) => asserted(answers.at(-1) ?? '', m.keywords).length > 0)
      .map((m) => m.id),
    followUp: null,
  }
}
