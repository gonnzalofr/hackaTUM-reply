/**
 * Assessment orchestrator: grader → guardrails in code → Assessment.
 * OWNER: Teammate C.
 *
 * Guardrails (rules in code, not only in the prompt):
 *  1. Evidence check: a live "covered" verdict must quote the learner verbatim, else it drops to "partial".
 *  2. Follow-up policy: code decides IF there is a follow-up (missing claims + turn budget); the model only phrases it.
 *  3. Leak check: a follow-up that restates a key claim is replaced by our authored probe.
 *  4. Score is computed from claim statuses, never taken from the model.
 *  5. Invalid model output → one retry → offline heuristic, flagged source="fallback".
 */
import {
  MAX_FOLLOW_UPS,
  type AssessRequestSchema,
  type Assessment,
  type AssessmentSource,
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

function evidenceInTranscript(evidence: string | null, transcript: string): boolean {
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

  const allCovered = claims.every((c) => c.status === 'covered')
  const final = allCovered || req.turns.length >= MAX_FOLLOW_UPS

  // Guardrails 2 + 3: follow-up policy and leak check.
  let followUp: string | null = null
  if (!final) {
    const target = claims.find((c) => c.status === 'missing') ?? claims.find((c) => c.status === 'partial')!
    const asked = new Set(req.turns.map((t) => t.followUp))
    const modelQ = raw.followUp?.trim() || null
    const leaks = modelQ ? q.keyClaims.some((kc) => leaksClaim(modelQ, kc.text)) : false
    followUp = modelQ && !leaks && !asked.has(modelQ) ? modelQ : target.kc.probe
    if (asked.has(followUp)) {
      const alt = claims.find((c) => c.status !== 'covered' && !asked.has(c.kc.probe))
      followUp = alt ? alt.kc.probe : followUp
    }
    if (modelQ && leaks) deps.log?.({ event: 'followup_leak_replaced', questionId: q.id })
  }

  const misconceptions = q.misconceptions
    .filter((m) => raw.misconceptionIds.includes(m.id))
    .map((m) => ({ id: m.id, text: m.text }))

  const result: Assessment = {
    questionId: q.id,
    claims: claims.map(({ kc, status, evidence }) => ({
      claimId: kc.id,
      label: kc.label,
      status,
      evidence,
      text: status === 'covered' || final ? kc.text : null,
    })),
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
    final,
    latencyMs: result.meta.latencyMs,
    attempts,
  })
  return result
}
