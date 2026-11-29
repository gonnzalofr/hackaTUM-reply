import {
  AskCheckAnswerSchema,
  AskCheckInputSchema,
  type AskCheckGrade,
  type AskCheckInput,
  type AskCheckPublic,
} from '../../../../shared/core'
import type { EffectiveRoadmap } from '../../../../shared/roadmap'
import { defineTool, TurnError, type AnswerOutcome } from '../../core/contracts'
import { invalidInputResult } from '../../core/registry'

type Option = AskCheckInput['options'][number]

/** The value an option reports back: its own `value`, or its label when none was given. */
const valueOf = (option: Option): string => option.value ?? option.label

/**
 * The correct answer arrives as a string, a list, or a JSON-encoded list. Normalise it to a list of strings and
 * snap each entry to the option value it was clearly meant to be (same text ignoring case and spacing).
 */
export function coerceCorrectAnswer(correctAnswer: string | string[], optionKeys: readonly string[]): string[] {
  const snap = (raw: string): string => {
    const text = raw.trim().replace(/^["']|["']$/g, '')
    if (optionKeys.includes(text)) return text
    return optionKeys.find((key) => key.trim().toLowerCase() === text.toLowerCase()) ?? text
  }
  if (Array.isArray(correctAnswer)) return correctAnswer.map(snap)
  const text = correctAnswer.trim()
  if (text.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(text)
      if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) return parsed.map(snap)
    } catch {
      // not a list after all: treat it as a single answer
    }
  }
  return [snap(text)]
}

/** The distinct option values the author marked correct. A label is accepted in place of its value. */
function correctValues(input: { options: Option[]; correctAnswer: string | string[] }): string[] {
  const values = input.options.map(valueOf)
  const resolved = coerceCorrectAnswer(input.correctAnswer, values).map((entry) => {
    if (values.includes(entry)) return entry
    const byLabel = input.options.find((o) => o.label.trim().toLowerCase() === entry.trim().toLowerCase())
    return byLabel ? valueOf(byLabel) : entry
  })
  return [...new Set(resolved.filter((entry) => entry !== ''))]
}

/** Authoring mistakes the model must fix before the card can be shown. An empty list means the question is gradeable. */
export function quizInputProblems(input: { options: Option[]; correctAnswer: string | string[]; multiSelect?: boolean }): string[] {
  const problems: string[] = []
  const values = input.options.map(valueOf)
  for (const value of new Set(values.filter((v, i) => values.indexOf(v) !== i))) {
    problems.push(`Two options have the same value "${value}". Give every option a distinct value.`)
  }
  const correct = correctValues(input)
  if (correct.length === 0) {
    problems.push('correctAnswer is empty. Give the value (or label) of the correct option, or a list of them.')
  }
  for (const entry of correct) {
    if (!values.includes(entry)) {
      problems.push(`correctAnswer "${entry}" does not match any option value. The option values are: ${values.map((v) => `"${v}"`).join(', ')}.`)
    }
  }
  if (correct.length > 1 && !input.multiSelect) {
    problems.push(`correctAnswer names ${correct.length} options but multiSelect is not true, so no single choice could ever be right. Set multiSelect to true or keep one correct option.`)
  }
  return problems
}

/** A question tagged with a node must name a node of the live roadmap. No roadmap, nothing to check against. */
export function nodeIdProblem(roadmap: EffectiveRoadmap | null, nodeId: string, toolName: string): string | null {
  if (!roadmap || roadmap.nodes.some((n) => n.id === nodeId)) return null
  return `${toolName}: nodeId "${nodeId}" is not in this lecture's roadmap. Valid ids: ${roadmap.nodes.map((n) => n.id).join(', ')}.`
}

/** The standard error result for a tool call whose arguments were rejected by a tool's own checks. */
export function invalidInput(toolName: string, problems: string[]): { model: string; isError: true } {
  return { ...invalidInputResult(toolName, problems), isError: true }
}

/** The card the browser gets while the question is open: no explanation, no answer. */
export function toPublicAskCheck(input: AskCheckInput): AskCheckPublic {
  return {
    type: input.type,
    nodeId: input.nodeId,
    question: input.question,
    options: input.options.map((o) => ({ label: o.label, value: valueOf(o) })),
    multiSelect: input.multiSelect === true,
    ...(input.details ? { details: input.details } : {}),
  }
}

function gradeAnswer(input: AskCheckInput, raw: unknown): AnswerOutcome {
  const parsed = AskCheckAnswerSchema.safeParse(raw)
  if (!parsed.success) {
    throw new TurnError('invalid_input', 'This question takes either "I do not know" or the selected option values with a confidence.')
  }
  const answer = parsed.data
  const correct = correctValues(input)
  const base = { questionKind: 'ask_check' as const, nodeId: input.nodeId }

  if (answer.dontKnow) {
    const grade: AskCheckGrade = { correct: false, selected: [], correctAnswer: correct, explanation: input.explanation }
    return {
      ...base,
      correct: false,
      grade,
      meta: { selected: [], ...(answer.thinking ? { thinking: answer.thinking } : {}) },
      resultText: JSON.stringify({ kind: 'ask_check', dontKnow: true, ...(answer.thinking ? { thinking: answer.thinking } : {}) }),
    }
  }

  const offered = input.options.map(valueOf)
  const selected = [...new Set(answer.values)].filter((v) => offered.includes(v))
  if (selected.length === 0) throw new TurnError('invalid_input', 'None of the selected values is an option of this question.')
  const isRight = selected.length === correct.length && selected.every((v) => correct.includes(v))
  const grade: AskCheckGrade = { correct: isRight, selected, correctAnswer: correct, explanation: input.explanation }
  // The misconceptions behind the wrong options picked (decision F3): stored on the answer and named to the model.
  const picked = input.options.filter((o) => selected.includes(valueOf(o)) && !correct.includes(valueOf(o)) && o.misconceptionId)
  const misconceptionIds = picked.map((o) => o.misconceptionId!)
  // The id with the option text the student saw: what the lecturer report shows next to the count (never the answer key).
  const misconceptions = picked.map((o) => ({ id: o.misconceptionId!, text: o.label }))
  return {
    ...base,
    correct: isRight,
    grade,
    meta: {
      selected,
      ...(misconceptionIds.length > 0 ? { misconceptionIds, misconceptions } : {}),
      ...(answer.thinking ? { thinking: answer.thinking } : {}),
      ...(answer.thinkingWhileReading ? { thinkingWhileReading: answer.thinkingWhileReading } : {}),
    },
    resultText: JSON.stringify({
      kind: 'ask_check',
      correct: isRight,
      selected,
      ...(misconceptionIds.length > 0 ? { misconceptionIds } : {}),
      confidence: answer.confidence,
      ...(answer.thinking ? { thinking: answer.thinking } : {}),
    }),
  }
}

export const askCheckTool = defineTool({
  name: 'ask_check',
  description:
    'Pose one graded multiple-choice question and end your turn. The student answers on a card (it adds its own "I do not know" button and a confidence selector), and the grade comes back as the tool result. ' +
    'Single or multi-select (`multiSelect: true` when several options are correct). `type` is "predict" before you have taught the idea and "check" afterwards. Write `explanation` first, then commit `correctAnswer` as the `value` (or label) of the right option, or a list for multi-select. ' +
    'Options are bare claims with no reasoning attached. One question per turn.',
  input: AskCheckInputSchema,
  endsTurn: true,
  persistResult: false,
  async run(input, ctx) {
    const problems = [nodeIdProblem(ctx.roadmap, input.nodeId, 'ask_check'), ...quizInputProblems(input)].filter((p): p is string => p !== null)
    if (problems.length > 0) return invalidInput('ask_check', problems)
    return { model: 'The question is on the student\'s screen. End your turn and wait for the answer.', ui: toPublicAskCheck(input) }
  },
  onAnswer: (input, answer) => gradeAnswer(input, answer),
})
