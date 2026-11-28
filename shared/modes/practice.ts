/**
 * FROZEN CONTRACT (Step 0): the practice tools, v1 (LearnHarness practice mode: `problem` / `conclude`).
 * `pose_exam_problem` ends the turn and is persisted (the learner's replies are normal messages
 * until `conclude_problem`); `conclude_problem` is a normal result and the turn continues.
 */
import { z } from 'zod'
import { NodeIdSchema } from '../core'

/** Demand mode of a problem (LearnHarness): what the learner must do. */
export const PROBLEM_MODES = ['recall', 'discrimination', 'composition'] as const

/** Practice problems come from the teacher's uploaded past exams; the statement is read verbatim from there. */
export const PoseExamProblemInputSchema = z.object({
  examQuestionId: z.string().min(1).describe("Id of a question in the lecture's exam document (documents.meta.questions); the server reads the statement from there"),
  mode: z.enum(PROBLEM_MODES).describe('The demand mode: recall, discrimination or composition'),
  nodeId: NodeIdSchema.optional().describe('Roadmap node the problem exercises; omit when it maps to none'),
  /** Hidden from the learner until conclude_problem reveals it verbatim. */
  modelSolution: z.string().min(1).describe('The full solution, moves in order, committed BEFORE the learner sees the problem; conclude shows it verbatim'),
})
export type PoseExamProblemInput = z.infer<typeof PoseExamProblemInputSchema>

/** Browser payload while the problem is active: the statement only, never the model solution. */
export const PoseExamProblemUiSchema = z.object({
  examQuestionId: z.string(),
  mode: z.enum(PROBLEM_MODES),
  nodeId: NodeIdSchema.optional(),
  statement: z.string(),
})
export type PoseExamProblemUi = z.infer<typeof PoseExamProblemUiSchema>

/** `dismissed` is synthesized by the server (mode switch), never chosen by the model. */
export const CONCLUDE_OUTCOMES = ['solved', 'solvedWithHints', 'movedOn', 'surrendered'] as const
/** Hint-ladder rung the problem needed: R0..R5, null = no hint was given. */
export const HINT_RUNGS = ['R0', 'R1', 'R2', 'R3', 'R4', 'R5'] as const
export const MISS_CLASSES = ['cue', 'discrimination', 'execution', 'careless', 'structural'] as const

export const ConcludeProblemInputSchema = z.object({
  outcome: z.enum(CONCLUDE_OUTCOMES),
  /** Plain-language verdict: what was credited, where it broke. On a wrong answer: localize the break, do not give the correction. */
  verdict: z.string().min(1),
  rung: z.enum(HINT_RUNGS).nullable(),
  /** null = no miss. */
  missClass: z.enum(MISS_CLASSES).nullable(),
  /** true marks the problem for a fresh-surface retest before the session ends. */
  retest: z.boolean(),
})
export type ConcludeProblemInput = z.infer<typeof ConcludeProblemInputSchema>

/** Browser payload on conclude: the verbatim solution reveal plus the verdict. */
export const ConcludeProblemUiSchema = z.object({
  outcome: z.enum([...CONCLUDE_OUTCOMES, 'dismissed']),
  verdict: z.string(),
  modelSolution: z.string(),
})
export type ConcludeProblemUi = z.infer<typeof ConcludeProblemUiSchema>
