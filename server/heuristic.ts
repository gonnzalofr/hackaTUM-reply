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

function hits(text: string, keywords: string[]): string[] {
  const t = normalize(text)
  return [...new Set(keywords.map(normalize).filter((k) => t.includes(k)))]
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
      .filter((m) => hits(answers.at(-1) ?? '', m.keywords).length > 0)
      .map((m) => m.id),
    followUp: null,
  }
}
