/**
 * FROZEN CONTRACT (Step 0): the `ask_socratic` tool of the socratic mode, v1.
 * A free-recall commitment question: the learner answers in text with a confidence (the
 * answer payload is `AskSocraticAnswerSchema` in core.ts). Ends the turn; the learner's
 * answer becomes the real tool_result (persistResult: false, same split as ask_check).
 */
import { z } from 'zod'
import { ASK_CHECK_TYPES, NodeIdSchema } from '../core'

export const AskSocraticInputSchema = z.object({
  type: z.enum(ASK_CHECK_TYPES).describe('predict = before teaching; check = after teaching'),
  nodeId: NodeIdSchema.describe('The roadmap node this question is ABOUT (a position signal, not a completion signal)'),
  question: z.string().min(1).describe('One open question that asks the learner to explain, predict or connect; ask, then end the turn'),
  hint: z.string().optional().describe('Optional nudge shown only when the learner asks for one'),
  /** Server-only: what a good answer contains. Never sent to the browser. */
  keyIdeas: z.array(z.string().min(1)).min(1).describe('2-4 ideas a good answer contains; used to read the answer, never shown'),
})
export type AskSocraticInput = z.infer<typeof AskSocraticInputSchema>

/** Browser payload: no keyIdeas. */
export const AskSocraticPublicSchema = z.object({
  type: z.enum(ASK_CHECK_TYPES),
  nodeId: NodeIdSchema,
  question: z.string(),
  hint: z.string().optional(),
})
export type AskSocraticPublic = z.infer<typeof AskSocraticPublicSchema>
