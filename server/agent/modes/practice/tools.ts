/**
 * Tools of the practice mode: `pose_exam_problem`, `conclude_problem`, `read_material`. Ported from LearnHarness
 * `problem` / `conclude` (src/agent/tools/practice.ts, src/core/practice-problems.ts, AGPL-3.0), aligned with the
 * practice spec (docs/agent-harness/practice/README.md). The statement is read VERBATIM from the lecture's exam bank
 * by `examQuestionId`: "no generated questions" holds in code, not only in the prompt.
 * `pose_exam_problem` ends the turn and its result is persisted (the student's replies are ordinary messages);
 * `conclude_problem` is a normal result, the turn continues for the closing words.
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
import { readMaterialTool } from '../../shared/tools/read-material'
import { loadExamBank } from './exam-bank'
import { getGate, learnerRepliedSincePose } from './gate'
import { CONCLUDE_ACK_TEXT, POSE_ACK_TEXT } from './texts'

/** The frozen pose contract plus `answerTokens`: the final results as a student would write them, for the core's leak guard. */
export const PoseExamProblemToolInputSchema = PoseExamProblemInputSchema.extend({
  answerTokens: z
    .array(z.string().min(1))
    .optional()
    .describe('The final results as the student would write them (e.g. "x = 3", "(-∞, 2]", "ln 5"); used to keep the answer out of hints'),
})

export const poseExamProblemTool = defineTool({
  name: 'pose_exam_problem',
  description:
    "Pose one question from the lecture's past exams (`examQuestionId`, from the <exam_bank> note). The server shows the student the question's own statement verbatim: you never write or reword it. Ends the turn; the student's working and answers arrive as ordinary messages. " +
    '`modelSolution` is your full worked solution, moves in order, committed BEFORE the student sees anything: it stays hidden until you conclude, and conclude shows it verbatim. If the exam bank has a teacher solution, your solution must reach the same result. ' +
    '`mode` is the demand mode (recall, discrimination, composition); `nodeId` the roadmap node it exercises (omit if none). Only one problem may be active: conclude it before posing the next.',
  input: PoseExamProblemToolInputSchema,
  endsTurn: true,
  persistResult: true,
  async run(input, ctx) {
    const gate = await getGate(ctx)
    if (gate.active) return invalidInput('pose_exam_problem', ['a problem is already active: call conclude_problem on it before posing the next one'])
    const bank = await loadExamBank(ctx.store, ctx.session.lectureId)
    const q = bank.find((b) => b.id === input.examQuestionId)
    if (!q) {
      return invalidInput('pose_exam_problem', [
        `examQuestionId "${input.examQuestionId}" is not in this lecture's exam bank. ${bank.length ? `Valid ids: ${bank.map((b) => b.id).join(', ')}.` : 'The bank is empty: no past exam has been uploaded for this lecture, so there is nothing to pose. Tell the student.'}`,
      ])
    }
    if (input.nodeId) {
      const np = nodeIdProblem(ctx.roadmap, input.nodeId, 'pose_exam_problem')
      if (np) return invalidInput('pose_exam_problem', [np])
    }
    gate.active = { examQuestionId: q.id, mode: input.mode, ...(input.nodeId ? { nodeId: input.nodeId } : {}), modelSolution: input.modelSolution }
    const ui: PoseExamProblemUi = { examQuestionId: q.id, mode: input.mode, ...(input.nodeId ? { nodeId: input.nodeId } : {}), statement: q.statement }
    return { model: POSE_ACK_TEXT, ui }
  },
})

export const concludeProblemTool = defineTool({
  name: 'conclude_problem',
  description:
    'Conclude the active problem: records the outcome, the verdict, the hint rung it needed, the miss class and whether to retest, and reveals your committed solution (plus the teacher\'s, if the bank has one) to the student verbatim: there is no reveal field. ' +
    "After the result, say your closing words about the student's work if useful, then END YOUR TURN: no further tool calls. The next problem is NEVER posed here: it waits for the student's explicit go-ahead. Nothing may conclude unless a problem is active.",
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
    const teacher = bank.find((b) => b.id === gate.active!.examQuestionId)?.teacherSolution
    const ui: ConcludeProblemUi = {
      outcome: input.outcome,
      verdict: input.verdict,
      modelSolution: teacher ? `${gate.active.modelSolution}\n\n---\n\n**The teacher's solution**\n\n${teacher}` : gate.active.modelSolution,
    }
    gate.active = null
    return { model: CONCLUDE_ACK_TEXT, ui }
  },
})

export function practiceTools(_ctx: TurnCtx): ToolDef[] {
  return [poseExamProblemTool, concludeProblemTool, readMaterialTool]
}
