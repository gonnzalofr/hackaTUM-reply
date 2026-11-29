/**
 * "Explain my thinking": after a wrong answer, the student may explain their reasoning in 1–3 sentences.
 * One AI call diagnoses it against the concept's KNOWN misconceptions (closed set) and drafts a short reply.
 * Code decides everything else: which misconception the next multiple-choice question targets, whether the
 * reply is safe to show, and what goes into the lecturer report.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * - Offered after every wrong answer (optional, never forced); nudged after 2 wrong in a row on a concept.
 * - Diagnosis needs a verbatim quote from the student; unverified quotes are ignored (fallback).
 * - Known misconception, same as the picked option  → 'confirmed'  (target it)
 *   Known misconception, different from the option → 'redirected' (target the real one)
 *   Slip (they actually understand)                → 'slip'       (easier confirmation question)
 *   Unknown / unclear / off-topic / "just tell me"  → 'fallback'   (target the option's misconception)
 *   Unknown misconceptions are also returned as a report item for the lecturer.
 * - The reply is capped at 2 sentences / 300 characters and leak-checked against the correct option,
 *   the key concept and every misconception correction; any problem → stored template.
 *
 * ⚠ PRELIMINARY: listed in docs/socratic-to-revise.md.
 */
import { EXPLAIN_MAX_CHARS } from '../../shared/modes/socratic'
import { evidenceInTranscript, leaksClaim, normaliseText } from './text'
import { CONFIRMATION_DIFFICULTY } from './difficulty'
import type { Mcq, StudentContext } from './followup'

// ── Types ───────────────────────────────────────────────────────────────────

export interface KnownMisconception {
  id: string
  /** The wrong belief itself. */
  text: string
  /** Why it is wrong. Never shown to the student mid-question; used for leak checks. */
  correction: string
}

export type DiagnosisCategory = 'known' | 'slip' | 'unknown' | 'unclear' | 'off_topic' | 'answer_request'

/** What the AI returns. */
export interface RawDiagnosis {
  category: DiagnosisCategory
  /** Set only when category === 'known'. */
  misconceptionId: string | null
  /** Verbatim quote from the student's explanation supporting the diagnosis. */
  evidence: string | null
  /** For 'unknown': the wrong idea in a few neutral words, for the lecturer report. */
  unknownSummary: string | null
  /** 1–2 sentence reply to the student: acknowledge, nudge, never reveal the answer. */
  reply: string
}

export type Diagnoser = (
  input: {
    question: Mcq
    pickedOptionId: string
    explanation: string
    keyConcept: string
    misconceptions: readonly KnownMisconception[]
  },
  /** Cancels the call (the turn was aborted or the diagnosis timed out). */
  signal?: AbortSignal,
) => Promise<RawDiagnosis>

export type ExplanationOutcome = 'confirmed' | 'redirected' | 'slip' | 'fallback'

export interface UnknownMisconceptionReport {
  conceptId: string
  questionId: string
  summary: string
  evidence: string
}

export interface ExplanationResult {
  outcome: ExplanationOutcome
  /** The misconception the next follow-up must target (null after a slip). */
  targetMisconceptionId: string | null
  /** Plug this into nextFollowUp(). */
  student: StudentContext
  /** What to show the student. */
  reply: string
  replySource: 'ai' | 'template'
  /** Present when the explanation showed a misconception not in the professor's list. */
  unknownMisconception: UnknownMisconceptionReport | null
  /** For logs: the raw category and whether the quote was verified. */
  diagnosis: { category: DiagnosisCategory | 'failed'; evidenceVerified: boolean }
}

export const EXPLANATION_MAX_CHARS = EXPLAIN_MAX_CHARS
/** An unknown idea's summary is a few neutral words; longer is dropped (it may be the student's text). */
export const UNKNOWN_SUMMARY_MAX_CHARS = 120
const COPIED_RUN_WORDS = 4
export const REPLY_MAX_CHARS = 300

// ── When to offer it ────────────────────────────────────────────────────────

export { explanationPrompt } from '../../shared/modes/socratic'

// ── Code checks ─────────────────────────────────────────────────────────────

/** Does `summary` copy a run of COPIED_RUN_WORDS consecutive words of the student's explanation? Then it is a quote, not a summary. */
export function copiesExplanation(summary: string, explanation: string): boolean {
  const w = normaliseText(summary).split(' ').filter(Boolean)
  for (let i = 0; i + COPIED_RUN_WORDS <= w.length; i++) {
    if (evidenceInTranscript(w.slice(i, i + COPIED_RUN_WORDS).join(' '), explanation)) return true
  }
  return false
}

/** The quote must really appear in the student's text (same normaliser as ./text.ts). */
export function evidenceVerified(evidence: string | null, explanation: string): boolean {
  return evidenceInTranscript(evidence, explanation)
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth']
const REVEAL_WORDS = '(?:correct|right|answer|solution|true|best)'
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const OPT = '⟦opt⟧'

/**
 * Does `text` point at the correct option, by id ("B", "option B", "(B)") or by position
 * ("the second option", "option 2"), near a reveal word ("correct", "right", "answer"…)?
 * Option references are marked first: the bare letter case-sensitively (so the article "a" is not
 * option A), the rest case-insensitively. Fails safe: a false positive only swaps in a template.
 */
function namesOption(text: string, optionId: string, position: number): boolean {
  const id = escapeRe(optionId)
  const ordinal = ORDINALS[position]
  let marked = text
    .replace(new RegExp(`\\b(?:option|choice|answer)\\s*\\(?${id}\\)?(?![\\p{L}\\p{N}])`, 'giu'), OPT)
    .replace(new RegExp(`\\(${id}\\)`, 'gi'), OPT)
    .replace(new RegExp(`(?<![\\p{L}\\p{N}])${id}(?![\\p{L}\\p{N}])`, 'gu'), OPT) // bare "B": case-sensitive
  if (ordinal) {
    marked = marked
      .replace(new RegExp(`\\b(?:the\\s+)?${ordinal}\\s+(?:option|choice|one|answer)\\b`, 'gi'), OPT)
      .replace(new RegExp(`\\b(?:option|choice)\\s+${position + 1}\\b`, 'gi'), OPT)
  }
  if (!marked.includes(OPT)) return false
  const near = '[^.?!\\n]{0,25}?' // same clause, a few words apart
  return [
    new RegExp(`${REVEAL_WORDS}${near}${OPT}`, 'i'), // "the correct one is B", "the right answer: B"
    new RegExp(`${OPT}${near}${REVEAL_WORDS}`, 'i'), // "B is the right one", "the second option is correct"
    new RegExp(`\\b(?:pick|choose|go\\s+with|select|try)\\s+${OPT}`, 'i'), // "pick B"
    new RegExp(`\\b(?:it'?s|it\\s+is)\\s+${OPT}`, 'i'), // "it is the second option", "it's B"
    new RegExp(`${OPT}\\s+(?:is|'s)\\s+(?:the\\s+one|it)\\b`, 'i'), // "option 2 is the one", "B is it"
  ].some((re) => re.test(marked))
}

/** Returns why the reply is unsafe to show, or null if it's fine. */
export function replyProblem(
  reply: string,
  q: Mcq,
  keyConcept: string,
  misconceptions: readonly KnownMisconception[],
): string | null {
  const text = reply.trim()
  if (!text) return 'empty'
  if (text.length > REPLY_MAX_CHARS) return 'too long'
  if ((text.match(/[.!?](\s|$)/g) ?? []).length > 2) return 'more than 2 sentences'
  const correct = q.options.find((o) => o.correct)
  const secrets = [keyConcept, ...misconceptions.map((m) => m.correction), ...(correct ? [correct.text] : [])]
  if (secrets.some((s) => leaksClaim(text, s))) return 'leaks the answer'
  if (correct && namesOption(text, correct.id, q.options.indexOf(correct))) return 'names the correct option'
  return null
}

const TEMPLATES: Record<ExplanationOutcome | 'answer_request', string> = {
  confirmed: "Thanks, that shows me exactly how you're thinking about it. Let's put that idea to the test on a concrete case.",
  redirected: "Thanks, that's really helpful: the snag is a bit different from what I expected. Let's look at it from that angle.",
  slip: "Sounds like you've got the idea, maybe the options tripped you up. Let's double-check with a quick one.",
  fallback: "Thanks for explaining. Let's try a concrete case together and see what happens.",
  answer_request: "I won't hand you the answer just yet, you're closer than you think. Let's try one concrete case together.",
}

// ── Main ────────────────────────────────────────────────────────────────────

export async function handleExplanation(
  input: {
    question: Mcq
    pickedOptionId: string
    explanation: string
    keyConcept: string
    /** All known misconceptions of this concept. */
    misconceptions: readonly KnownMisconception[]
    /** Student context BEFORE the explanation (engagement, recent exchanges). */
    student: StudentContext
  },
  diagnose: Diagnoser,
): Promise<ExplanationResult> {
  const { question, pickedOptionId, keyConcept, misconceptions, student } = input
  const explanation = input.explanation.trim().slice(0, EXPLANATION_MAX_CHARS)
  const picked = question.options.find((o) => o.id === pickedOptionId)
  const optionMisconception = misconceptions.find((m) => m.id === picked?.misconceptionId) ?? null
  const byId = new Map(misconceptions.map((m) => [m.id, m]))

  const recent = [
    ...student.recent,
    { question: question.stem, answer: `${picked?.text ?? pickedOptionId}. Student's explanation: "${explanation}"`, correct: false },
  ].slice(-2)

  const build = (
    outcome: ExplanationOutcome,
    target: KnownMisconception | null,
    reply: { text: string; source: 'ai' | 'template' },
    diagnosis: ExplanationResult['diagnosis'],
    unknownMisconception: UnknownMisconceptionReport | null = null,
  ): ExplanationResult => ({
    outcome,
    targetMisconceptionId: target?.id ?? null,
    student: {
      ...student,
      recent,
      pickedMisconception: target ? { id: target.id, text: target.text } : null,
      ...(outcome === 'slip' ? { maxDifficulty: CONFIRMATION_DIFFICULTY } : {}),
    },
    reply: reply.text,
    replySource: reply.source,
    unknownMisconception,
    diagnosis,
  })

  let raw: RawDiagnosis
  try {
    raw = await diagnose({ question, pickedOptionId, explanation, keyConcept, misconceptions })
  } catch {
    return build('fallback', optionMisconception, { text: TEMPLATES.fallback, source: 'template' }, { category: 'failed', evidenceVerified: false })
  }

  const verified = evidenceVerified(raw.evidence, explanation)
  const diagnosis = { category: raw.category, evidenceVerified: verified }

  let outcome: ExplanationOutcome = 'fallback'
  let target = optionMisconception
  let unknown: UnknownMisconceptionReport | null = null

  if (verified && raw.category === 'known' && raw.misconceptionId && byId.has(raw.misconceptionId)) {
    target = byId.get(raw.misconceptionId)!
    outcome = target.id === optionMisconception?.id ? 'confirmed' : 'redirected'
  } else if (verified && raw.category === 'slip') {
    outcome = 'slip'
    target = null
  } else if (verified && raw.category === 'unknown' && raw.unknownSummary?.trim()) {
    const summary = raw.unknownSummary.trim()
    // Only a neutral, short summary reaches the lecturer: a long one or one copied from the student is their text, not ours.
    if (summary.length <= UNKNOWN_SUMMARY_MAX_CHARS && !copiesExplanation(summary, explanation)) unknown = { conceptId: question.conceptId, questionId: question.id, summary, evidence: raw.evidence! }
  }

  // "Just tell me" is where students push hardest for the answer: always the fixed template there.
  const reply =
    raw.category === 'answer_request'
      ? { text: TEMPLATES.answer_request, source: 'template' as const }
      : replyProblem(raw.reply, question, keyConcept, misconceptions)
        ? { text: TEMPLATES[outcome], source: 'template' as const }
        : { text: raw.reply.trim(), source: 'ai' as const }

  return build(outcome, target, reply, diagnosis, unknown)
}
