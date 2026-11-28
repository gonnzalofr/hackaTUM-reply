/**
 * Assessment orchestrator: grader → guardrails in code → Assessment.
 * OWNER: Teammate C.
 *
 * Frame: the learner is teaching Kai, an AI classmate who opened the round with a
 * wrong belief (the question's `planted` misconception). Kai's follow-up is the
 * Socratic question; Kai never knows the answer.
 *
 * Guardrails (rules in code, not only in the prompt):
 *  1. Evidence check: a live "covered" verdict must quote the learner verbatim, else it drops to "partial".
 *  2. Follow-up policy: code decides IF there is a follow-up (missing claims, a misconception the learner
 *     agreed with, turn budget) and what it targets first; the model only phrases it.
 *  3. Leak check: a follow-up that restates a key claim or a misconception's correction is replaced by our authored probe.
 *  4. Score and Kai's belief status are computed in code from claim statuses, never taken from the model.
 *  5. Invalid model output → one retry → offline heuristic, flagged source="fallback".
 *  6. Reveal policy: claim texts and corrections reach the client only once earned (covered/corrected) or the round is final.
 */
import {
  MAX_FOLLOW_UPS,
  type AssessRequestSchema,
  type Assessment,
  type AssessmentSource,
  type BeliefStatus,
  type Question,
} from '../src/types/contracts'
import { scoreClaims } from '../src/lib/learning'
import type { z } from 'zod'
import { heuristicGrade, type RawGrade } from './heuristic'

type Req = z.output<typeof AssessRequestSchema>

export type Grader = (q: Question, firstAnswer: string, turns: Req['turns']) => Promise<RawGrade>

export interface AssessDeps {
  demoMode: boolean
  model: string
  grade: Grader
  log?: (entry: Record<string, unknown>) => void
}

const words = (s: string) =>
  s.toLowerCase().replace(/[^\p{L}\p{N}|]+/gu, ' ').trim()

/** Lower-case, punctuation-free, single-spaced text: the one normaliser for all text comparisons. */
export const normaliseText = words

/** True if `followUp` gives away the content of `claimText`. */
export function leaksClaim(followUp: string, claimText: string): boolean {
  const f = words(followUp)
  const c = words(claimText)
  if (c.length > 0 && f.includes(c)) return true
  const content = [...new Set(c.split(' ').filter((w) => w.length > 3))]
  if (content.length < 5) return false
  const fw = new Set(f.split(' '))
  const overlap = content.filter((w) => fw.has(w)).length / content.length
  return overlap >= 0.6
}

/** True if `evidence` is a verbatim (normalised) quote from `transcript`. */
export function evidenceInTranscript(evidence: string | null, transcript: string): boolean {
  if (!evidence) return false
  const e = words(evidence)
  return e.length > 0 && words(transcript).includes(e)
}

function isRetryable(err: unknown): boolean {
  // Retry once only when the model answered but the answer was unusable.
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err)
  return /ZodError|unparseable|did not grade|invalid/i.test(msg)
}

export async function assess(q: Question, req: Req, deps: AssessDeps): Promise<Assessment> {
  const t0 = Date.now()
  const answers = [req.answer, ...req.turns.map((t) => t.answer)]
  const transcript = answers.join('\n')

  let raw: RawGrade
  let source: AssessmentSource
  let attempts = 0

  if (deps.demoMode) {
    raw = heuristicGrade(q, answers)
    source = 'demo'
  } else {
    let lastErr: unknown
    raw = null as unknown as RawGrade
    source = 'fallback'
    for (attempts = 1; attempts <= 2; attempts++) {
      try {
        raw = await deps.grade(q, req.answer, req.turns)
        source = 'live'
        break
      } catch (err) {
        lastErr = err
        if (!isRetryable(err)) break
      }
    }
    if (source !== 'live') {
      deps.log?.({ event: 'llm_error', questionId: q.id, error: String(lastErr) })
      raw = heuristicGrade(q, answers)
      attempts = Math.min(attempts, 2)
    }
  }

  // Guardrail 1: evidence must be real for live verdicts.
  const byId = new Map(raw.claims.map((c) => [c.claimId, c]))
  const claims = q.keyClaims.map((kc) => {
    const r = byId.get(kc.id)
    let status = r?.status ?? 'missing'
    if (source === 'live' && status === 'covered' && !evidenceInTranscript(r?.evidence ?? null, transcript)) {
      status = 'partial'
    }
    return { kc, status, evidence: r?.evidence ?? null }
  })

  // Misconceptions the latest answer agreed with; the planted one first.
  const endorsed = q.misconceptions
    .filter((m) => raw.misconceptionIds.includes(m.id))
    .sort((a, b) => Number(b.id === q.planted.misconceptionId) - Number(a.id === q.planted.misconceptionId))

  // Guardrail 4: Kai's belief status is decided here, from statuses we already validated.
  const planted = q.misconceptions.find((m) => m.id === q.planted.misconceptionId)!
  const fixingClaim = claims.find((c) => c.kc.id === q.planted.correctedBy)!
  const beliefStatus: BeliefStatus = endorsed.some((m) => m.id === planted.id)
    ? 'reinforced'
    : fixingClaim.status === 'covered'
      ? 'corrected'
      : 'unresolved'

  const allCovered = claims.every((c) => c.status === 'covered')
  const final = (allCovered && endorsed.length === 0) || req.turns.length >= MAX_FOLLOW_UPS

  // Guardrails 2 + 3: follow-up policy and leak check.
  let followUp: string | null = null
  if (!final) {
    // Priority: a misconception the learner agreed with (Kai doubles down), then a missing claim, then a partial one.
    const probes = [
      ...endorsed.map((m) => m.probe),
      ...claims.filter((c) => c.status === 'missing').map((c) => c.kc.probe),
      ...claims.filter((c) => c.status === 'partial').map((c) => c.kc.probe),
    ]
    const asked = new Set(req.turns.map((t) => t.followUp))
    const modelQ = raw.followUp?.trim() || null
    const secrets = [...q.keyClaims.map((kc) => kc.text), ...q.misconceptions.map((m) => m.correction)]
    const leaks = modelQ ? secrets.some((text) => leaksClaim(modelQ, text)) : false
    // Re-asking the top probe is fine if the learner dodged it; prefer a fresh one when there is one.
    followUp = modelQ && !leaks && !asked.has(modelQ) ? modelQ : (probes.find((p) => !asked.has(p)) ?? probes[0])
    if (modelQ && leaks) deps.log?.({ event: 'followup_leak_replaced', questionId: q.id })
  }

  const misconceptions = endorsed.map((m) => ({ id: m.id, text: m.text, correction: final ? m.correction : null }))

  const result: Assessment = {
    questionId: q.id,
    claims: claims.map(({ kc, status, evidence }) => ({
      claimId: kc.id,
      label: kc.label,
      status,
      evidence,
      text: status === 'covered' || final ? kc.text : null,
    })),
    belief: {
      misconceptionId: planted.id,
      text: planted.text,
      status: beliefStatus,
      correction: beliefStatus === 'corrected' || final ? planted.correction : null,
    },
    misconceptions,
    followUp,
    final,
    score: scoreClaims(claims.map((c) => c.status)),
    source,
    meta: { model: source === 'live' ? deps.model : 'offline-heuristic', latencyMs: Date.now() - t0, attempts },
  }

  deps.log?.({
    event: 'assess',
    questionId: q.id,
    turn: req.turns.length,
    source,
    score: result.score,
    statuses: result.claims.map((c) => `${c.claimId}:${c.status}`),
    misconceptions: misconceptions.map((m) => m.id),
    belief: beliefStatus,
    final,
    latencyMs: result.meta.latencyMs,
    attempts,
  })
  return result
}
