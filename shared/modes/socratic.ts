/**
 * CONTRACT: the `ask_socratic` tool of the socratic mode, v2 (Socratic owner's design, see
 * docs/agent-harness/socratic/README.md). Replaces v1 (free recall with keyIdeas).
 *
 * Multiple choice built on the professor's foundational questions:
 *   - source "foundational": serve the professor's next foundational question for the node. The model names the
 *     `questionId` the context offers; code checks it is the next one and holds the question, options and key.
 *   - source "followup": after a WRONG answer, the model's own question that attacks the misconception the student
 *     picked. Every wrong option maps to a known misconception; code checks it before it is shown.
 * The learner answers with the multiple-choice answer payload (`AskCheckAnswerSchema` in core.ts): one option value
 * plus a confidence, or "I don't know". Ends the turn; the answer becomes the real tool_result (persistResult: false).
 */
import { z } from 'zod'
import { NodeIdSchema } from '../core'

export const SOCRATIC_SOURCES = ['foundational', 'followup'] as const

/** Field order is part of the contract: `explanation` comes BEFORE `correctOption` (reason first, then commit). */
export const SocraticOptionInputSchema = z.object({
  label: z.string().min(1).describe('The option as shown: a bare claim or value, no reasoning. LaTeX for maths.'),
  misconceptionId: z
    .string()
    .nullable()
    .describe('Wrong option: the id of the known misconception it embodies (from <socratic_node>). Correct option: null.'),
  whyWrong: z.string().optional().describe('Wrong option: one sentence on the mistake. Never shown before the student answers correctly.'),
})
export type SocraticOptionInput = z.infer<typeof SocraticOptionInputSchema>

export const AskSocraticInputSchema = z.object({
  nodeId: NodeIdSchema.describe('The roadmap node this question is about: an exact roadmap id'),
  source: z
    .enum(SOCRATIC_SOURCES)
    .describe('foundational = the professor\'s next foundational question (give questionId only). followup = only right after a WRONG answer: your own question attacking the misconception the student picked.'),
  questionId: z.string().optional().describe('foundational only: the id <socratic_node> names as the next foundational question'),
  targetMisconceptionId: z.string().optional().describe('followup only: the misconception the student just picked'),
  intendedDifficulty: z.number().int().min(1).max(10).optional().describe('followup only: your honest estimate on the 1-10 scale; aim at the target in <socratic_node>'),
  question: z.string().optional().describe('followup only: the question stem; must not give away the answer'),
  options: z.array(SocraticOptionInputSchema).min(3).max(4).optional().describe('followup only: 3-4 options, exactly one correct'),
  explanation: z.string().optional().describe('followup only: why the correct option is correct; written BEFORE correctOption; shown only after a correct answer'),
  correctOption: z.string().optional().describe('followup only: the exact label of the single correct option'),
})
export type AskSocraticInput = z.infer<typeof AskSocraticInputSchema>

/** Browser payload: no answer key, no misconception ids, no explanations. */
export const AskSocraticPublicSchema = z.object({
  source: z.enum(SOCRATIC_SOURCES),
  nodeId: NodeIdSchema,
  question: z.string(),
  options: z.array(z.object({ label: z.string(), value: z.string() })),
  /** Foundational questions: how far through the node's questions the student is. */
  progress: z.object({ index: z.number().int(), total: z.number().int() }).optional(),
})
export type AskSocraticPublic = z.infer<typeof AskSocraticPublicSchema>
