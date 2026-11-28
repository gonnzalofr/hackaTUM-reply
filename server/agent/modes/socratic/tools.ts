/**
 * Tools of the socratic mode: `ask_socratic` (free-recall commitment question), `ask_check`, `roadmap_extend`,
 * `read_material`. Ported from LearnHarness `explain`: the model commits `keyIdeas` BEFORE the student sees the
 * question, grades the free-text answer itself against them, and the keys never reach the browser.
 * Persistence split as ask_check: `endsTurn: true, persistResult: false`, the answer becomes the real tool_result.
 */
import { AskSocraticAnswerSchema } from '../../../../shared/core'
import { AskSocraticInputSchema, type AskSocraticPublic } from '../../../../shared/modes/socratic'
import { defineTool, TurnError, type ToolDef, type TurnCtx } from '../../core/contracts'
import { askCheckTool, invalidInput, nodeIdProblem } from '../../shared/tools/ask-check'
import { readMaterialTool } from '../../shared/tools/read-material'
import { roadmapExtendTool } from '../../shared/tools/roadmap-extend'

export const askSocraticTool = defineTool({
  name: 'ask_socratic',
  description:
    'Ask the student ONE open question they answer in their own words (free recall), with a confidence (0-100) and an optional thinking note; or they say "I don\'t know". ' +
    'THE COMMITMENT RULE: `keyIdeas` (2-4 ideas a good answer contains) is fixed BEFORE the student sees the question and never shown to them. When their answer returns, grade it strictly against `keyIdeas`: never revise the key after seeing their words. ' +
    'Every call declares `type` (predict = before you teach the step, check = after) and `nodeId` (the roadmap node the question is ABOUT; an exact roadmap id). `hint` is an optional nudge shown only if the student asks. ' +
    'ONE question per turn: call it once, then end your turn.',
  input: AskSocraticInputSchema,
  endsTurn: true,
  persistResult: false,
  async run(input, ctx) {
    const np = nodeIdProblem(ctx.roadmap, input.nodeId, 'ask_socratic')
    if (np) return invalidInput('ask_socratic', [np])
    const ui: AskSocraticPublic = { type: input.type, nodeId: input.nodeId, question: input.question, ...(input.hint ? { hint: input.hint } : {}) }
    return { model: "Question posed: the turn ends here; the student's answer arrives as this call's result.", ui }
  },
  onAnswer(input, answer) {
    const parsed = AskSocraticAnswerSchema.safeParse(answer)
    if (!parsed.success) throw new TurnError('invalid_input', 'ask_socratic expects { dontKnow: true } or { dontKnow: false, text, confidence }')
    const a = parsed.data
    const thinking = a.thinking?.trim() || undefined
    const base = { questionKind: 'ask_socratic' as const, nodeId: input.nodeId, correct: null, meta: { type: input.type, ...(thinking ? { thinking } : {}) } }
    if (a.dontKnow) {
      return { ...base, resultText: JSON.stringify({ kind: 'ask_socratic', dontKnow: true, ...(thinking ? { thinking } : {}) }) }
    }
    return {
      ...base,
      studentText: a.text,
      resultText: JSON.stringify({ kind: 'ask_socratic', text: a.text, confidence: a.confidence, ...(thinking ? { thinking } : {}) }),
    }
  },
})

export function socraticTools(_ctx: TurnCtx): ToolDef[] {
  return [askSocraticTool, askCheckTool, roadmapExtendTool, readMaterialTool]
}
