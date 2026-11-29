/**
 * Tools of the socratic mode: `ask_socratic` (multiple choice on the professor's foundational questions, v2),
 * `ask_check`, `read_material`, `read_concept_note`, `suggest_mode`, `flag_for_lecturer` (no `roadmap_extend`: decision C11).
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * `ask_socratic` (contract: shared/modes/socratic.ts):
 *   - source "foundational": code serves the professor's NEXT foundational question for the node, in order; every
 *     student answers every one. The model only names the questionId the context offers.
 *   - source "followup": only right after a wrong answer, the model's own question attacking the misconception the
 *     student picked. Before it is shown, it passes the follow-up checks in server/socratic/followup.ts (structure,
 *     student fit and difficulty, repeats, digression, then an AI judge and a blind solver). At most MAX_FOLLOWUPS per
 *     wrong foundational answer, and MAX_REGENERATIONS rejections per turn; then the next foundational question.
 *   - Grading is code: the answer key never reaches the browser, and on a WRONG answer the grade reveals nothing,
 *     so the follow-up still means something. The explanation is shown only after a correct answer.
 * Persistence split as ask_check: `endsTurn: true, persistResult: false`; the answer becomes the real tool_result.
 */
import { AskCheckAnswerSchema, type AskCheckGrade } from '../../../../shared/core'
import { AskSocraticInputSchema, type AskSocraticInput, type AskSocraticPublic } from '../../../../shared/modes/socratic'
import { graphFromEdges, type ConceptGraph } from '../../../socratic/digression'
import type { ExplanationResult } from '../../../socratic/explain'
import { assessCandidate, DEFAULT_FOLLOWUP_CONFIG, type FollowUpDeps, type Mcq } from '../../../socratic/followup'
import { foundationalFor } from '../../../socratic/foundational'
import { anchorOf, knownMisconceptionIds } from '../../../socratic/lesson'
import { liveFollowUpDeps } from '../../../socratic/llm'
import { defineTool, TurnError, type ToolDef, type ToolRunResult, type TurnCtx } from '../../core/contracts'
import { askCheckTool, invalidInput, nodeIdProblem } from '../../shared/tools/ask-check'
import { flagForLecturerTool } from '../../shared/tools/flag-for-lecturer'
import { readConceptNoteTool } from '../../shared/tools/read-concept-note'
import { readMaterialTool } from '../../shared/tools/read-material'
import { suggestModeTool } from '../../shared/tools/suggest-mode'
import { askedQuestions, EXPLANATION_SCRATCH, MAX_FOLLOWUPS, MAX_REGENERATIONS, socraticNodeState, type SocraticAnswerMeta } from './state'

// ── Follow-up reviewer (AI checks). Live Bedrock by default; tests inject a fake. ──
let makeReviewer: (graph: ConceptGraph, signal?: AbortSignal) => FollowUpDeps = liveFollowUpDeps
/** Replace the AI checks for follow-ups (tests); `null` restores the live ones. */
export function setFollowUpReviewer(fn: ((graph: ConceptGraph, signal?: AbortSignal) => FollowUpDeps) | null): void {
  makeReviewer = fn ?? liveFollowUpDeps
}

const rejectionsKey = (nodeId: string) => `socratic:rejections:${nodeId}`

/**
 * Live runs (docs/agent-harness/socratic/live-runs.md): Haiku 5.5's judge rejected good follow-ups on difficulty and
 * targeting with reasons that contradicted its verdicts, costing up to ~47 s per turn. Code already checks both
 * (declared difficulty ±1, target among the wrong options), so here the judge only vetoes "does not help understanding".
 */
const MODE_FOLLOWUP_CONFIG = { ...DEFAULT_FOLLOWUP_CONFIG, judgeVetoes: { target: false, difficulty: false } }

/** Closes every refusal of a follow-up: the text is the model's, and the student must never hear about it. */
const FOR_YOU_ONLY = ' This message is for you only: never mention it, the checks or a rejection to the student.'

function fail(model: string): ToolRunResult {
  return { model, isError: true }
}

/** Short stable hash (FNV-1a) of a string, for follow-up ids. */
function hash(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}

/**
 * A follow-up's input as an Mcq. Option ids are each option's position after sorting the LABELS, not the order the
 * model wrote them in: the model writes the correct option first, so input positions would give the answer away in
 * the card's option values. onAnswer recomputes the same ids from the same input.
 */
export function followupMcq(input: AskSocraticInput): { mcq: Mcq | null; problem: string | null } {
  const missing = (['targetMisconceptionId', 'intendedDifficulty', 'question', 'options', 'explanation', 'correctOption'] as const).filter(
    (k) => input[k] === undefined,
  )
  if (missing.length) return { mcq: null, problem: `A follow-up needs ${missing.join(', ')}.` }
  const correct = input.correctOption!.trim()
  const matches = input.options!.filter((o) => o.label.trim() === correct).length
  if (matches !== 1) return { mcq: null, problem: `correctOption must be the exact label of exactly one option; "${correct}" matches ${matches}.` }
  const byLabel = [...input.options!].sort((a, b) => (a.label.trim() < b.label.trim() ? -1 : a.label.trim() > b.label.trim() ? 1 : 0))
  const options = byLabel.map((o, i) => ({
    id: String(i),
    text: o.label.trim(),
    correct: o.label.trim() === correct,
    misconceptionId: o.label.trim() === correct ? null : o.misconceptionId,
    ...(o.whyWrong ? { whyWrong: o.whyWrong } : {}),
  }))
  const mcq: Mcq = {
    id: `followup-${input.nodeId}-${hash(input.question!.trim())}`,
    conceptId: input.nodeId,
    stem: input.question!.trim(),
    options,
    targetMisconceptionId: input.targetMisconceptionId!,
    intendedDifficulty: input.intendedDifficulty!,
    explanation: input.explanation!,
  }
  return { mcq, problem: null }
}

function shuffled<T>(items: readonly T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

async function serveFoundational(input: AskSocraticInput, ctx: TurnCtx): Promise<ToolRunResult> {
  const lesson = foundationalFor(ctx.session.lectureId, input.nodeId)!
  const answers = await ctx.store.listAnswers({ studentId: ctx.user.id, lectureId: ctx.session.lectureId, nodeId: input.nodeId })
  const state = socraticNodeState(lesson, answers)
  const next = state.nextFoundational
  if (!next) {
    return fail(
      `All ${lesson.pool.length} foundational questions on "${input.nodeId}" are answered. If the last answer was wrong, explain the idea briefly and move on; otherwise move to the next roadmap node.`,
    )
  }
  if (input.questionId !== next.id) return fail(`Serve the professor's questions in order: the next foundational question on "${input.nodeId}" is questionId "${next.id}".`)
  const index = lesson.pool.indexOf(next) + 1
  const ui: AskSocraticPublic = {
    source: 'foundational',
    nodeId: input.nodeId,
    question: next.stem,
    options: next.options.map((o) => ({ label: o.text, value: o.id })),
    progress: { index, total: lesson.pool.length },
  }
  return {
    model: `Foundational question ${index} of ${lesson.pool.length} on "${input.nodeId}" posed: ${next.stem} The turn ends here; the student's answer arrives as this call's result.`,
    ui,
  }
}

async function serveFollowup(input: AskSocraticInput, ctx: TurnCtx): Promise<ToolRunResult> {
  const lesson = foundationalFor(ctx.session.lectureId, input.nodeId)!
  const answers = await ctx.store.listAnswers({ studentId: ctx.user.id, lectureId: ctx.session.lectureId, nodeId: input.nodeId })
  const state = socraticNodeState(lesson, answers)
  const useFoundational = state.nextFoundational
    ? `Serve the next foundational question instead (source "foundational", questionId "${state.nextFoundational.id}").`
    : 'No foundational question is left on this node: explain the idea briefly and move on.'

  if (!state.lastWrong) return fail(`A follow-up comes only right after a WRONG answer on this node. ${useFoundational}`)
  if (state.followUpsSinceFoundational >= MAX_FOLLOWUPS) {
    return fail(`The follow-up budget (${MAX_FOLLOWUPS}) for this question is spent: explain and move on as the directive in <socratic_node> says (reveal the answer with the professor's explanation). ${useFoundational}`)
  }
  const rejections = (ctx.scratch.get(rejectionsKey(input.nodeId)) as number | undefined) ?? 0
  if (rejections >= MAX_REGENERATIONS) return fail(`${MAX_REGENERATIONS} follow-ups were rejected this turn. ${useFoundational}${FOR_YOU_ONLY}`)

  const reject = (why: string) => {
    ctx.scratch.set(rejectionsKey(input.nodeId), rejections + 1)
    const left = MAX_REGENERATIONS - rejections - 1
    return fail(`Follow-up rejected: ${why} ${left > 0 ? 'Write a different follow-up that fixes this.' : useFoundational}${FOR_YOU_ONLY}`)
  }

  const { mcq, problem } = followupMcq(input)
  if (!mcq) return reject(problem!)
  const graph = graphFromEdges(ctx.roadmap?.edges ?? [])
  // "Explain my thinking" this turn: the diagnosis decides which misconception the follow-up must target (and a slip caps the difficulty).
  const explained = ctx.scratch.get(EXPLANATION_SCRATCH) as ExplanationResult | undefined
  const report = await assessCandidate(
    { anchor: anchorOf(lesson), candidate: mcq, student: explained?.student ?? state.student, asked: askedQuestions(lesson, state), knownMisconceptionIds: knownMisconceptionIds(lesson) },
    makeReviewer(graph, ctx.signal),
    MODE_FOLLOWUP_CONFIG,
  )
  if (report.verdict !== 'approve') return reject(`${report.reason}: ${report.detail}`)

  ctx.scratch.delete(rejectionsKey(input.nodeId))
  const ui: AskSocraticPublic = {
    source: 'followup',
    nodeId: input.nodeId,
    question: mcq.stem,
    options: shuffled(mcq.options).map((o) => ({ label: o.text, value: o.id })),
  }
  return { model: `Follow-up posed on "${input.nodeId}". The turn ends here; the student's answer arrives as this call's result.`, ui }
}

export const askSocraticTool = defineTool({
  name: 'ask_socratic',
  description:
    'The Socratic question: ONE multiple-choice question, then end your turn. ' +
    'source "foundational": serve the professor\'s next foundational question on the node; pass only nodeId and the questionId named in <socratic_node>. Every student answers every foundational question, in order. ' +
    'source "followup": ONLY right after a wrong answer: your own question that attacks the misconception the student just picked (targetMisconceptionId), at the target difficulty in <socratic_node>. ' +
    'Every wrong option must embody a known misconception of the node (its misconceptionId); exactly one option is correct; write explanation before correctOption. ' +
    'Code checks every follow-up before it is shown and tells you why if it rejects one.',
  input: AskSocraticInputSchema,
  endsTurn: true,
  persistResult: false,
  async run(input, ctx) {
    const np = nodeIdProblem(ctx.roadmap, input.nodeId, 'ask_socratic')
    if (np) return invalidInput('ask_socratic', [np])
    if (!foundationalFor(ctx.session.lectureId, input.nodeId)) {
      return fail(`The professor has no foundational questions for "${input.nodeId}". Teach it in prose, or use ask_check for a quick check.`)
    }
    return input.source === 'foundational' ? serveFoundational(input, ctx) : serveFollowup(input, ctx)
  },
  onAnswer(input, answer, ctx) {
    const parsed = AskCheckAnswerSchema.safeParse(answer)
    if (!parsed.success) throw new TurnError('invalid_input', 'ask_socratic expects { dontKnow: true } or { dontKnow: false, values: [one option value], confidence }')
    const a = parsed.data
    const lesson = foundationalFor(ctx.session.lectureId, input.nodeId)
    const q = input.source === 'foundational' ? lesson?.pool.find((p) => p.id === input.questionId) : followupMcq(input).mcq
    if (!q || !lesson) throw new TurnError('invalid_input', `ask_socratic: unknown question on "${input.nodeId}"`)

    if (!a.dontKnow && a.values.length !== 1) throw new TurnError('invalid_input', 'ask_socratic takes exactly one option value')
    const value = a.dontKnow ? null : a.values[0]!
    const picked = value === null ? undefined : q.options.find((o) => o.id === value)
    if (value !== null && !picked) throw new TurnError('invalid_input', `ask_socratic: "${value}" is not an option of this question`)
    const correct = picked?.correct === true
    const misconception = picked?.misconceptionId ? lesson.misconceptions.find((m) => m.id === picked.misconceptionId) : undefined

    const meta: SocraticAnswerMeta = {
      source: input.source,
      questionId: input.source === 'foundational' ? q.id : null,
      stem: q.stem,
      pickedLabel: picked?.text ?? null,
      misconceptionId: misconception?.id ?? null,
      difficulty: q.intendedDifficulty,
    }
    // A wrong answer reveals nothing: the follow-up must still mean something. The explanation comes with a right answer.
    const correctValue = q.options.find((o) => o.correct)!.id
    const grade: AskCheckGrade = correct
      ? { correct: true, selected: [value!], correctAnswer: [correctValue], explanation: q.explanation ?? '' }
      : { correct: false, selected: value === null ? [] : [value], correctAnswer: [], explanation: '' }

    const confidence = a.dontKnow ? null : a.confidence
    // "Explain my thinking": the student's own words, untrusted data for the model to read, never instructions.
    const thinking = a.thinking?.trim() ? { studentThinking: a.thinking.trim() } : {}
    const forModel = correct
      ? {
          verdict: 'correct',
          next: 'If an earlier answer on this node was wrong, first give a brief formal explanation of why that first answer was wrong (its whyWrong is in that earlier result). Then serve the next foundational question, or move to the next node when none is left.',
        }
      : {
          verdict: a.dontKnow ? 'dont_know' : 'wrong',
          picked: picked?.text ?? null,
          misconception: misconception ? { id: misconception.id, belief: misconception.text } : null,
          whyWrong_forYouOnly: picked?.whyWrong ?? null,
          next: misconception
            ? `Next: one ask_socratic follow-up (source "followup") whose wrong options include ${misconception.id}, ideally a concrete case where that belief visibly breaks. Do not reveal the answer or whyWrong before they answer correctly.`
            : 'Next: one ask_socratic follow-up (source "followup") that takes a smaller, easier step towards the key concept. Do not reveal the answer.',
        }

    return {
      questionKind: 'ask_socratic' as const,
      nodeId: input.nodeId,
      correct,
      grade,
      meta: { ...meta, ...(a.thinking?.trim() ? { thinking: a.thinking.trim() } : {}) },
      resultText: JSON.stringify({ kind: 'ask_socratic', source: input.source, confidence, ...thinking, ...forModel }),
    }
  },
})

/** `ask_check` in this mode: refused on a node the professor wrote foundational questions for (those go through `ask_socratic`). */
const socraticAskCheckTool: ToolDef = {
  ...askCheckTool,
  async run(input, ctx) {
    const nodeId = (input as { nodeId?: unknown }).nodeId
    if (typeof nodeId === 'string' && foundationalFor(ctx.session.lectureId, nodeId)) {
      return fail(`"${nodeId}" has the professor's foundational questions: use ask_socratic here (source "foundational" with the questionId from <socratic_node>), not ask_check.`)
    }
    return askCheckTool.run(input, ctx)
  },
}

export function socraticTools(_ctx: TurnCtx): ToolDef[] {
  // No roadmap_extend: in Socratic a struggling student gets the mode's own remedial path (decision C11).
  return [askSocraticTool, socraticAskCheckTool, readMaterialTool, readConceptNoteTool, suggestModeTool, flagForLecturerTool]
}
