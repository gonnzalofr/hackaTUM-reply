/**
 * Tools of the practice mode: `pose_exam_problem` (ends the turn; the student then works on it in ordinary messages),
 * `conclude_problem` (records the outcome and reveals the committed solution) `read_material` and `read_concept_note`.
 * The gate allows one open problem at a time; statements come verbatim from the teacher's exam bank.
 */
import { z } from 'zod'
import {
  ConcludeProblemInputSchema,
  PoseExamProblemInputSchema,
  type ConcludeProblemUi,
  type PoseExamProblemUi,
} from '../../../../shared/modes/practice'
import { defineTool, type ToolDef, type TurnCtx } from '../../core/contracts'
import { invalidInput, nodeIdProblem } from '../../shared/tools/ask-check'
import { readConceptNoteTool } from '../../shared/tools/read-concept-note'
import { readMaterialTool } from '../../shared/tools/read-material'
import { loadExamBank, practisedBankIds, seenBankIds } from './exam-bank'
import { getGate, learnerRepliedSincePose } from './gate'
import { CONCLUDE_ACK_TEXT, POSE_ACK_TEXT, withoutRungNames } from './texts'
import { suggestModeTool } from '../../shared/tools/suggest-mode'

/** The frozen pose contract plus `answerTokens`, the final results written the way a student would write them. */
export const PoseExamProblemToolInputSchema = PoseExamProblemInputSchema.extend({
  answerTokens: z.array(z.string().min(1)).optional().describe('The final results as the student would write them (for example "x = 3" or "ln 5"), so they can be kept out of hints'),
})

export const poseExamProblemTool = defineTool({
  name: 'pose_exam_problem',
  description:
    'Put one question from the teacher\'s exam bank in front of the student and end your turn. `examQuestionId` picks the question and the server supplies its statement word for word. ' +
    '`mode` says what the problem asks of the student (recall, discrimination or composition); `nodeId` is the roadmap node it exercises (leave it out if none fits). ' +
    '`modelSolution` is your complete worked solution, step by step. Commit it now, before the student sees anything: it stays hidden until you conclude, and conclude shows it unchanged. ' +
    'When the teacher\'s own solution exists, yours must agree with it. Only one problem can be open at a time.',
  input: PoseExamProblemToolInputSchema,
  endsTurn: true,
  persistResult: true,
  async run(input, ctx) {
    const gate = await getGate(ctx)
    if (gate.active) {
      return invalidInput('pose_exam_problem', ['a problem is already active: call conclude_problem on it before posing the next one'])
    }
    const bank = await loadExamBank(ctx.store, ctx.session.lectureId)
    const question = bank.find((q) => q.id === input.examQuestionId)
    if (!question) {
      const hint = bank.length === 0 ? 'the exam bank is empty: no past exam has been uploaded for this lecture' : `no question has the id "${input.examQuestionId}". Valid ids: ${bank.map((q) => q.id).join(', ')}`
      return invalidInput('pose_exam_problem', [hint])
    }
    // The student answered this very problem as a card minutes ago (the check-in): pose another, unless nothing else is left.
    const history = await ctx.store.listMessages(ctx.session.id)
    const seen = seenBankIds(bank, history)
    const practised = practisedBankIds(history)
    // Redirect only to a question that is neither a card the student met nor a problem they already practised.
    const fresh = bank.filter((q) => !seen.has(q.id) && !practised.has(q.id) && q.id !== question.id)
    if (seen.has(question.id) && fresh.length > 0) {
      return invalidInput('pose_exam_problem', [`the student has already answered "${question.id}" as a question card in this session. Pick one they have not met: ${fresh.map((q) => q.id).join(', ')}`])
    }
    if (input.nodeId) {
      const problem = nodeIdProblem(ctx.roadmap, input.nodeId, 'pose_exam_problem')
      if (problem) return invalidInput('pose_exam_problem', [problem])
    }
    gate.active = { examQuestionId: question.id, mode: input.mode, ...(input.nodeId ? { nodeId: input.nodeId } : {}), modelSolution: input.modelSolution }
    const ui: PoseExamProblemUi = { examQuestionId: question.id, mode: input.mode, ...(input.nodeId ? { nodeId: input.nodeId } : {}), statement: question.statement }
    return { model: POSE_ACK_TEXT, ui }
  },
})

export const concludeProblemTool = defineTool({
  name: 'conclude_problem',
  description:
    'Close the open problem once the student has replied to it. Record the `outcome`, a plain-language `verdict` (what was credited and where it broke; on a wrong answer, point at the break without giving the correction), ' +
    'the hint-ladder `rung` that was needed (null when no hint was given), the `missClass` (null when nothing was missed) and whether it should be retested (`retest`). ' +
    'The student then sees the solution you committed when you posed it, followed by the teacher\'s solution if there is one. After this call, end your turn.',
  input: ConcludeProblemInputSchema,
  endsTurn: false,
  persistResult: true,
  async run(input, ctx) {
    const gate = await getGate(ctx)
    if (!gate.active) return invalidInput('conclude_problem', ['no active problem to conclude: pose one first'])
    if (!learnerRepliedSincePose(await ctx.store.listMessages(ctx.session.id))) {
      return invalidInput('conclude_problem', ['the student has not replied to the problem yet: wait for their working or answer, then conclude'])
    }
    const bank = await loadExamBank(ctx.store, ctx.session.lectureId)
    const teacher = bank.find((q) => q.id === gate.active!.examQuestionId)?.teacherSolution
    const reveal = teacher ? `${gate.active.modelSolution}\n\n---\n\n**The teacher's solution**\n\n${teacher}` : gate.active.modelSolution
    gate.active = null
    const ui: ConcludeProblemUi = { outcome: input.outcome, verdict: input.rung === null ? input.verdict : withoutRungNames(input.verdict), modelSolution: reveal }
    return { model: CONCLUDE_ACK_TEXT, ui }
  },
})

export function practiceTools(_ctx: TurnCtx): ToolDef[] {
  return [poseExamProblemTool, concludeProblemTool, readMaterialTool, readConceptNoteTool, suggestModeTool]
}
