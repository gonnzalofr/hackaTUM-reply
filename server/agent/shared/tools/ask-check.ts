/**
 * `ask_check`: the graded multiple-choice question. Ported from LearnHarness `quiz` (src/agent/tools.ts and
 * src/core/question-core.ts, AGPL-3.0, see NOTICE): the authoring refinement `quizInputProblems`, the live-roadmap
 * `nodeId` check, server-side grading, the slim model-facing answer record.
 * Persistence split: `endsTurn: true, persistResult: false`. The record ends at a dangling tool_use and the learner's
 * answer becomes the real tool_result (`onAnswer`). The answer key never leaves the server before it is earned.
 */
import {
  AskCheckAnswerSchema,
  AskCheckInputSchema,
  type AskCheckGrade,
  type AskCheckInput,
  type AskCheckPublic,
} from '../../../../shared/core'
import type { EffectiveRoadmap } from '../../../../shared/roadmap'
import { defineTool, TurnError, type AnswerOutcome } from '../../core/contracts'

type Option = { label: string; value?: string }

function keyOf(o: Option): string {
  return o.value?.trim() || o.label.trim()
}

/** The accepted spellings of correctAnswer: a string, an array, or a JSON-stringified array (a known model wobble). */
export function coerceCorrectAnswer(correctAnswer: string | string[], optionKeys: readonly string[]): string[] {
  const clean = (v: string) => v.trim()
  if (Array.isArray(correctAnswer)) return correctAnswer.map(clean)
  const trimmed = correctAnswer.trim()
  if (optionKeys.includes(trimmed)) return [trimmed]
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (Array.isArray(parsed)) return parsed.map((v) => clean(String(v)))
    } catch {
      // not JSON: a single literal value
    }
  }
  return [clean(correctAnswer)]
}

/**
 * The cross-field authoring contract: option sanity plus a gradeable correctAnswer. Empty result = a question the card
 * can show and the server can grade faithfully. Problems are agent-readable.
 */
export function quizInputProblems(input: { options: Option[]; correctAnswer: string | string[]; multiSelect?: boolean }): string[] {
  const problems: string[] = []
  const keys: string[] = []
  input.options.forEach((o, i) => {
    if (o.label.trim().length === 0) {
      problems.push(`options[${i}].label is empty: every option needs a label.`)
      return
    }
    const key = keyOf(o)
    if (keys.includes(key)) problems.push(`Two options resolve to the same value "${key}": options must be distinct.`)
    keys.push(key)
  })
  const unique = [...new Set(coerceCorrectAnswer(input.correctAnswer, keys))]
  if (unique.length === 0 || unique.some((v) => v.length === 0)) {
    problems.push('correctAnswer is required: provide the value (or label) of the correct option(s).')
    return problems
  }
  for (const v of unique) {
    if (!keys.includes(v)) {
      problems.push(
        `correctAnswer "${v}" does not match any option value. Valid values: ${keys.map((k) => `"${k}"`).join(', ')}. ` +
          'Copy the exact value (or label) of the intended option: never a paraphrase or slug.',
      )
    }
  }
  if (unique.length > 1 && input.multiSelect !== true) {
    problems.push(
      `correctAnswer lists ${unique.length} values but multiSelect is not true: a single-select question with several correct answers can never be answered correctly. Set multiSelect: true, or make exactly one option correct.`,
    )
  }
  return problems
}

/** nodeId must be a live roadmap node. No roadmap (a session without one) = no constraint. */
export function nodeIdProblem(roadmap: EffectiveRoadmap | null, nodeId: string, toolName: string): string | null {
  if (!roadmap) return null
  if (roadmap.nodes.some((n) => n.id === nodeId)) return null
  return `nodeId "${nodeId}" is not a node of this roadmap. Valid ids: ${roadmap.nodes.map((n) => n.id).join(', ')}. (${toolName} questions must be about a roadmap node; ask a preference or fork in plain prose instead.)`
}

export function invalidInput(toolName: string, problems: string[]): { model: string; isError: true } {
  return { model: `Invalid tool input for tool "${toolName}":\n${problems.map((p) => `- ${p}`).join('\n')}`, isError: true }
}

export function toPublicAskCheck(input: AskCheckInput): AskCheckPublic {
  return {
    type: input.type,
    nodeId: input.nodeId,
    question: input.question,
    options: input.options.map((o) => ({ label: o.label, value: keyOf(o) })),
    multiSelect: input.multiSelect === true,
    ...(input.details ? { details: input.details } : {}),
  }
}

export const askCheckTool = defineTool({
  name: 'ask_check',
  description:
    'Ask the student a GRADED multiple-choice question with a known correct answer; the server grades the pick, reveals the correct answer and the explanation, and returns the verdict as this call\'s result. ' +
    'Options only: single-select or multi-select, plus an automatic "I don\'t know" choice (never add your own). The student also gives a confidence (0-100) and may add their thinking. ' +
    'Every call declares `type` (predict = before you teach the step, check = after) and `nodeId` (the roadmap node the question is ABOUT; an exact id from the roadmap). ' +
    'Write `explanation` BEFORE `correctAnswer`; `correctAnswer` is the `value` of the intended option(s). ONE question per turn: call it once, then end your turn. ' +
    'Inside JSON strings a LaTeX backslash is \\\\ and a newline is \\n.\n' +
    'Example arguments:\n```json\n' +
    JSON.stringify(
      {
        type: 'check',
        nodeId: 'secant-to-tangent',
        question: 'A signal is $y=\\sin(2x)$ and $\\frac{dx}{dt}=3$. What is $\\frac{dy}{dt}$?',
        options: [
          { label: '$6\\cos(2x)$', value: 'a' },
          { label: '$2\\cos(2x)$', value: 'b' },
          { label: '$3\\cos(2x)$', value: 'c' },
        ],
        explanation: 'The phase changes twice as fast as $x$; multiply by the sine\'s slope:\n$$\n\\frac{dy}{dt}=\\cos(2x)\\cdot2\\cdot3=6\\cos(2x)\n$$',
        correctAnswer: 'a',
      },
      null,
      2,
    ) +
    '\n```\nThe nodeId in the example is illustrative: copy an exact id from the roadmap.',
  input: AskCheckInputSchema,
  endsTurn: true,
  persistResult: false,
  async run(input, ctx) {
    const problems = [...quizInputProblems(input)]
    const nodeProblem = nodeIdProblem(ctx.roadmap, input.nodeId, 'ask_check')
    if (nodeProblem) problems.push(nodeProblem)
    if (problems.length > 0) return invalidInput('ask_check', problems)
    return {
      model: "Question posed: the turn ends here; the student's graded answer arrives as this call's result.",
      ui: toPublicAskCheck(input),
    }
  },
  onAnswer(input, answer): AnswerOutcome {
    const parsed = AskCheckAnswerSchema.safeParse(answer)
    if (!parsed.success) throw new TurnError('invalid_input', 'ask_check expects { dontKnow: true } or { dontKnow: false, values, confidence }')
    const a = parsed.data
    const keys = input.options.map(keyOf)
    const correctValues = [...new Set(coerceCorrectAnswer(input.correctAnswer, keys))]
    const thinking = a.thinking?.trim() || undefined
    const reading = a.thinkingWhileReading?.trim() || undefined
    const base = { questionKind: 'ask_check' as const, nodeId: input.nodeId }
    if (a.dontKnow) {
      const grade: AskCheckGrade = { correct: false, selected: [], correctAnswer: correctValues, explanation: input.explanation }
      return {
        ...base,
        correct: false,
        grade,
        meta: { type: input.type, ...(reading ? { thinkingWhileReading: reading } : {}), ...(thinking ? { thinking } : {}) },
        resultText: JSON.stringify({
          kind: 'ask_check',
          dontKnow: true,
          ...(thinking ? { thinking } : {}),
          ...(reading ? { thinkingWhileReading: reading } : {}),
        }),
      }
    }
    const selected = [...new Set(a.values.map((v) => v.trim()))].filter((v) => keys.includes(v))
    if (selected.length === 0) throw new TurnError('invalid_input', 'ask_check answer selects no option of this question')
    const correct = selected.length === correctValues.length && selected.every((v) => correctValues.includes(v))
    const answers = input.options
      .map((o, i) => ({ index: i + 1, label: o.label, value: keyOf(o) }))
      .filter((o) => selected.includes(o.value))
      .map(({ index, label }) => ({ index, label }))
    return {
      ...base,
      correct,
      grade: { correct, selected, correctAnswer: correctValues, explanation: input.explanation },
      meta: { type: input.type, ...(reading ? { thinkingWhileReading: reading } : {}), ...(thinking ? { thinking } : {}) },
      resultText: JSON.stringify({
        kind: 'ask_check',
        answers,
        correct,
        confidence: a.confidence,
        ...(thinking ? { thinking } : {}),
        ...(reading ? { thinkingWhileReading: reading } : {}),
      }),
    }
  },
})
