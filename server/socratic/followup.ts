/**
 * Generated Socratic follow-up pipeline: generate → check → regenerate (max 2) → professor pool → explain & move on.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * The Socratic element lives in the multiple-choice design: every wrong option maps to a known
 * misconception, and a follow-up attacks the misconception the student just picked.
 *
 * Checks, cheapest first. Any failure rejects the candidate and uses one regeneration:
 *   1. Budget (code)       after `maxFollowUps` generated follow-ups → professor pool.
 *   2. Structure (code)    3–4 options, exactly one correct, every wrong option maps to a known
 *                          misconception of the concept, correct option maps to none, no duplicates,
 *                          the declared target misconception is among the wrong options.
 *   3. Student fit (code)  targets the misconception the student picked; difficulty suits their state.
 *   4. Repeat (code)       near-identical to a question already asked in this concept → reject.
 *   5. Digression          graph hops (code) + drift (small AI) → digression score (digression.ts).
 *   6. Judge + solver      in parallel (strong AI):
 *        judge  — knows the student: helps understanding? targets their mistake? difficulty fit?
 *        solver — answers the question blind (no key, options shuffled); code compares with the key
 *                 and rejects if another option is also defensible.
 *      Both can only veto. Errors fail closed (reject).
 *
 * Fallback when all attempts fail: an UNUSED professor question of the concept (anchor + twins): one within the student's difficulty cap if
 * possible, then the closest to their target difficulty, then the professor's order.
 * Pool empty → 'explain_and_move_on': show the explanation, flag the concept for the lecturer.
 *
 * ⚠ PRELIMINARY thresholds: listed in docs/socratic-to-revise.md.
 */
import { normaliseText as normalise } from './text'
import { desiredDifficulty, DIFFICULTY_TOLERANCE, difficultyGap, isValidDifficulty } from './difficulty'
import type { EngagementState } from './engagement'
import {
  checkDigression,
  hopReject,
  DEFAULT_DIGRESSION_CONFIG,
  type AnchorRef,
  type ConceptGraph,
  type DigressionConfig,
  type DigressionResult,
  type DriftScorer,
} from './digression'

// ── Types ───────────────────────────────────────────────────────────────────

export interface McqOption {
  id: string
  text: string
  correct: boolean
  /** The misconception this wrong option embodies; null for the correct option. */
  misconceptionId: string | null
  /** Wrong options: why it's wrong, shown only AFTER the student gets the question right. */
  whyWrong?: string
}

export interface Mcq {
  id: string
  conceptId: string
  stem: string
  options: McqOption[]
  /** The student mistake this question attacks (null for neutral anchor questions). */
  targetMisconceptionId: string | null
  /** 1–10 on the shared scale (difficulty.ts DIFFICULTY_SCALE): the author's or generator's estimate. */
  intendedDifficulty: number
  /** Short formal explanation of the correct answer, shown only after the student gets it right. */
  explanation?: string
}

export interface StudentContext {
  /** The misconception behind the wrong option the student just picked, if any. */
  pickedMisconception: { id: string; text: string } | null
  engagement: Pick<EngagementState, 'zone' | 'level'>
  /** Last 1–2 exchanges, oldest first, for the judge. */
  recent: Array<{ question: string; answer: string; correct: boolean }>
  /**
   * Target difficulty (1–10). Starts at the concept's foundational question and moves by the
   * engagement state after each answer (difficulty.ts nextTargetDifficulty).
   */
  targetDifficulty: number
  /** Cap on the next question's difficulty, e.g. CONFIRMATION_DIFFICULTY after a slip. */
  maxDifficulty?: number
}

export interface SolverAnswer {
  chosenOptionId: string
  /** Other options the solver thinks could also be defended as correct. */
  alsoDefensibleOptionIds: string[]
}
/** Strong AI: answer blind. Receives stem + shuffled options WITHOUT the key or misconception labels. */
export type McqSolver = (stem: string, options: ReadonlyArray<{ id: string; text: string }>) => Promise<SolverAnswer>

export interface JudgeVerdict {
  helpsUnderstanding: boolean
  targetsStudentMistake: boolean
  difficultyFit: 'too_easy' | 'right' | 'too_hard'
  reason: string
}
/** Strong AI: knows the anchor, the candidate and the student. */
export type FollowUpJudge = (anchor: AnchorRef, candidate: Mcq, student: StudentContext) => Promise<JudgeVerdict>

export interface FollowUpDeps {
  graph: ConceptGraph
  scoreDrift: DriftScorer
  judge: FollowUpJudge
  solve: McqSolver
  /** For shuffling options before the solver sees them. Default Math.random. */
  random?: () => number
}

export interface FollowUpConfig {
  maxFollowUps: number
  maxRegenerations: number
  /** Word-overlap (Jaccard) at or above which a candidate counts as a repeat. */
  repeatSimilarity: number
  digression: DigressionConfig
  /**
   * Which judge verdicts may reject a candidate. `helps` (helpsUnderstanding) always vetoes. `target` and
   * `difficulty` duplicate deterministic code checks (declared target among the wrong options; declared difficulty
   * within ±1); with Haiku 5.5 live, the judge's versions contradicted their own reasons, so a caller may log them only.
   */
  judgeVetoes: { target: boolean; difficulty: boolean }
}

// PRELIMINARY values; see docs/socratic-to-revise.md.
export const DEFAULT_FOLLOWUP_CONFIG: FollowUpConfig = {
  maxFollowUps: 3,
  maxRegenerations: 2,
  repeatSimilarity: 0.8,
  digression: DEFAULT_DIGRESSION_CONFIG,
  judgeVetoes: { target: true, difficulty: true },
}

export type RejectReason =
  | 'bad_structure'
  | 'wrong_target'
  | 'over_max_difficulty'
  | 'too_hard_for_frustrated'
  | 'too_easy_for_bored'
  | 'difficulty_off_target'
  | 'repeats_previous'
  | 'digression'
  | 'judge_not_helpful'
  | 'judge_misses_student_mistake'
  | 'judge_failed'
  | 'solver_disagrees'
  | 'ambiguous_options'
  | 'solver_failed'

export interface CandidateReport {
  verdict: 'approve' | 'reject'
  reason: RejectReason | 'approved'
  /** Human-readable detail, also fed back to the generator on regeneration. */
  detail: string
  digression: DigressionResult | null
  judge: JudgeVerdict | null
  solver: SolverAnswer | null
}

// ── Code-only checks (instant) ──────────────────────────────────────────────

/** Text the student sees: stem + options. Used for repeat and drift checks. */
export function mcqText(q: Pick<Mcq, 'stem' | 'options'>): string {
  return [q.stem, ...q.options.map((o) => `${o.id}) ${o.text}`)].join('\n')
}

/** Word-set Jaccard similarity, 0..1. */
export function textSimilarity(a: string, b: string): number {
  const wa = new Set(normalise(a).split(' ').filter(Boolean))
  const wb = new Set(normalise(b).split(' ').filter(Boolean))
  if (wa.size === 0 && wb.size === 0) return 1
  let shared = 0
  for (const w of wa) if (wb.has(w)) shared++
  return shared / (wa.size + wb.size - shared)
}

/** Returns a problem description, or null if the structure is valid. */
export function checkStructure(q: Mcq, knownMisconceptionIds: ReadonlySet<string>): string | null {
  if (q.options.length < 3 || q.options.length > 4) return `needs 3–4 options, has ${q.options.length}`
  const correct = q.options.filter((o) => o.correct)
  if (correct.length !== 1) return `needs exactly one correct option, has ${correct.length}`
  if (correct[0].misconceptionId !== null) return 'the correct option must not map to a misconception'
  for (const o of q.options) {
    if (!o.correct && (o.misconceptionId === null || !knownMisconceptionIds.has(o.misconceptionId))) {
      return `wrong option ${o.id} must map to a known misconception of this concept`
    }
  }
  if (new Set(q.options.map((o) => o.id)).size !== q.options.length) return 'duplicate option ids'
  if (new Set(q.options.map((o) => normalise(o.text))).size !== q.options.length) return 'duplicate option texts'
  if (q.targetMisconceptionId !== null && !q.options.some((o) => o.misconceptionId === q.targetMisconceptionId)) {
    return 'the target misconception must be one of the wrong options'
  }
  if (!isValidDifficulty(q.intendedDifficulty)) return `difficulty must be an integer from 1 to 10, is ${q.intendedDifficulty}`
  return null
}

/** Reject reason for a question that is too hard or too easy for the student's desired difficulty. */
function offTarget(direction: 'too_hard' | 'too_easy', student: StudentContext, detail: string): { reason: RejectReason; detail: string } {
  const { zone } = student.engagement
  if (direction === 'too_hard' && zone === 'frustration') return { reason: 'too_hard_for_frustrated', detail }
  if (direction === 'too_easy' && zone === 'boredom') return { reason: 'too_easy_for_bored', detail }
  return { reason: 'difficulty_off_target', detail }
}

/** Code-level student fit, from the generator's declarations. Returns a reject reason or null. */
export function checkStudentFit(q: Mcq, student: StudentContext): { reason: RejectReason; detail: string } | null {
  const picked = student.pickedMisconception
  if (picked && q.targetMisconceptionId !== picked.id) {
    return { reason: 'wrong_target', detail: `must target the student's misconception "${picked.id}"` }
  }
  if (student.maxDifficulty !== undefined && q.intendedDifficulty > student.maxDifficulty) {
    return { reason: 'over_max_difficulty', detail: `keep it at difficulty ${student.maxDifficulty} or below: a quick confirmation` }
  }
  const want = desiredDifficulty(student)
  const gap = difficultyGap(q.intendedDifficulty, want)
  if (Math.abs(gap) > DIFFICULTY_TOLERANCE) {
    return offTarget(gap > 0 ? 'too_hard' : 'too_easy', student, `difficulty ${q.intendedDifficulty} is off target: aim for ${want} (±${DIFFICULTY_TOLERANCE})`)
  }
  return null
}

/** Fisher–Yates shuffle with an injectable random source. */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ── One candidate ───────────────────────────────────────────────────────────

export async function assessCandidate(
  input: {
    anchor: AnchorRef
    candidate: Mcq
    student: StudentContext
    /** Every question already asked in this concept (anchor, follow-ups, twins). */
    asked: ReadonlyArray<Pick<Mcq, 'stem' | 'options'>>
    knownMisconceptionIds: ReadonlySet<string>
  },
  deps: FollowUpDeps,
  config: FollowUpConfig = DEFAULT_FOLLOWUP_CONFIG,
): Promise<CandidateReport> {
  const { anchor, candidate, student, asked, knownMisconceptionIds } = input
  const reject = (reason: RejectReason, detail: string, extra: Partial<CandidateReport> = {}): CandidateReport => ({
    verdict: 'reject',
    reason,
    detail,
    digression: null,
    judge: null,
    solver: null,
    ...extra,
  })

  // 2. Structure
  const structure = checkStructure(candidate, knownMisconceptionIds)
  if (structure) return reject('bad_structure', structure)

  // 3. Student fit (declared)
  const fit = checkStudentFit(candidate, student)
  if (fit) return reject(fit.reason, fit.detail)

  // 4. Repeats
  const text = mcqText(candidate)
  for (const prev of asked) {
    const sim = textSimilarity(text, mcqText(prev))
    if (sim >= config.repeatSimilarity) {
      return reject('repeats_previous', `too similar (${sim.toFixed(2)}) to: "${prev.stem}"`)
    }
  }

  // 5 + 6. Digression, judge and solver run in parallel (they do not depend on each other; the digression scorer is
  // an AI call too, so running it first added its whole latency to every follow-up). The decision order is unchanged:
  // a digression reject is still reported first. The judge and the solver are veto-only and fail closed.
  // The free graph-hop reject comes first: a candidate too far from the anchor costs no AI call at all.
  const candidateRef = { conceptId: candidate.conceptId, text }
  const far = hopReject(anchor, candidateRef, deps.graph, config.digression)
  if (far) return reject('digression', `drifts from the original question (${far.reason})`, { digression: far })
  const blindOptions = shuffled(
    candidate.options.map(({ id, text: t }) => ({ id, text: t })),
    deps.random ?? Math.random,
  )
  const [digression, [judged, solved]] = await Promise.all([
    checkDigression(anchor, candidateRef, deps, config.digression),
    Promise.allSettled([deps.judge(anchor, candidate, student), deps.solve(candidate.stem, blindOptions)]),
  ])
  if (digression.outcome === 'reject') {
    return reject('digression', `drifts from the original question (${digression.reason})`, { digression })
  }
  const judge = judged.status === 'fulfilled' ? judged.value : null
  const solver = solved.status === 'fulfilled' ? solved.value : null
  const extra = { digression, judge, solver }

  if (!solver) return reject('solver_failed', 'could not verify the answer key', extra)
  const key = candidate.options.find((o) => o.correct)!.id
  if (solver.chosenOptionId !== key) {
    return reject('solver_disagrees', `an independent solver picked ${solver.chosenOptionId}, the key says ${key}`, extra)
  }
  const ambiguous = solver.alsoDefensibleOptionIds.filter((id) => id !== key)
  if (ambiguous.length > 0) {
    return reject('ambiguous_options', `option(s) ${ambiguous.join(', ')} could also be defended as correct`, extra)
  }

  if (!judge) return reject('judge_failed', 'could not judge the question', extra)
  if (!judge.helpsUnderstanding) return reject('judge_not_helpful', judge.reason, extra)
  if (config.judgeVetoes.target && student.pickedMisconception && !judge.targetsStudentMistake) {
    return reject('judge_misses_student_mistake', judge.reason, extra)
  }
  // The judge rates difficulty against the same target the code check uses, so its veto applies in every state.
  if (config.judgeVetoes.difficulty && judge.difficultyFit !== 'right') {
    const off = offTarget(judge.difficultyFit, student, judge.reason)
    return reject(off.reason, off.detail, extra)
  }

  return { verdict: 'approve', reason: 'approved', detail: judge.reason, ...extra }
}

// ── Generate → check → regenerate (max 2) → pool → explain & move on ────────

export interface RegenerationFeedback {
  rejected: Mcq
  report: CandidateReport
}

/** Produces a candidate; `feedback` is null on the first attempt. Throwing counts as a failed attempt. */
export type McqGenerator = (feedback: RegenerationFeedback | null) => Promise<Mcq>

export type FollowUpResult =
  | { kind: 'generated'; question: Mcq; attempts: CandidateReport[] }
  | { kind: 'professor'; question: Mcq; attempts: CandidateReport[] }
  /** Pool used up: show the explanation, flag the concept for the lecturer report, move on. */
  | { kind: 'explain_and_move_on'; attempts: CandidateReport[] }

export async function nextFollowUp(
  input: {
    anchor: AnchorRef
    student: StudentContext
    followUpsSoFar: number
    /** Questions already asked in this concept, by id and content. */
    asked: ReadonlyArray<Mcq>
    /** Professor-approved questions for this concept (anchor + twins); their order only breaks ties. */
    pool: ReadonlyArray<Mcq>
    knownMisconceptionIds: ReadonlySet<string>
  },
  generate: McqGenerator,
  deps: FollowUpDeps,
  config: FollowUpConfig = DEFAULT_FOLLOWUP_CONFIG,
): Promise<FollowUpResult> {
  const attempts: CandidateReport[] = []
  const askedIds = new Set(input.asked.map((q) => q.id))
  const fallback = (): FollowUpResult => {
    // An unused professor question: within the student's cap if possible, then closest to their target, then pool order.
    const want = desiredDifficulty(input.student)
    const cap = input.student.maxDifficulty ?? Number.POSITIVE_INFINITY
    const unused = input.pool
      .map((q, order) => ({ q, order }))
      .filter(({ q }) => !askedIds.has(q.id))
      .sort(
        (a, b) =>
          Number(a.q.intendedDifficulty > cap) - Number(b.q.intendedDifficulty > cap) ||
          Math.abs(a.q.intendedDifficulty - want) - Math.abs(b.q.intendedDifficulty - want) ||
          a.order - b.order,
      )[0]?.q
    return unused ? { kind: 'professor', question: unused, attempts } : { kind: 'explain_and_move_on', attempts }
  }

  // 1. Budget spent: don't even generate.
  if (input.followUpsSoFar >= config.maxFollowUps) return fallback()

  let feedback: RegenerationFeedback | null = null
  for (let attempt = 0; attempt <= config.maxRegenerations; attempt++) {
    let candidate: Mcq
    try {
      candidate = await generate(feedback)
    } catch {
      continue // a failed generation uses up one attempt
    }
    const report = await assessCandidate(
      { anchor: input.anchor, candidate, student: input.student, asked: input.asked, knownMisconceptionIds: input.knownMisconceptionIds },
      deps,
      config,
    )
    attempts.push(report)
    if (report.verdict === 'approve') return { kind: 'generated', question: candidate, attempts }
    feedback = { rejected: candidate, report }
  }
  return fallback()
}
