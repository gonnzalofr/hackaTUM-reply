/**
 * The `diagnose` mode's contract (decision F1): the opening round of a student's lecture session ends with
 * `finish_diagnosis`, one verdict per roadmap concept, and a suggested place to start. Core-owned.
 */
import { z } from 'zod'
import { NodeIdSchema, SuggestedActionSchema } from '../core'

export const DIAGNOSIS_VERDICTS = ['holds', 'shaky', 'unseen'] as const
export type DiagnosisVerdict = (typeof DIAGNOSIS_VERDICTS)[number]

/** The modes the tutor may suggest to a student (never diagnose or teacher-roadmap). */
export const SUGGESTABLE_MODES = ['visual', 'socratic', 'practice'] as const

export const FinishDiagnosisInputSchema = z.object({
  verdicts: z
    .array(
      z.object({
        nodeId: NodeIdSchema.describe('A roadmap node id; every node of the roadmap appears exactly once'),
        verdict: z.enum(DIAGNOSIS_VERDICTS).describe('holds = understood; shaky = partly, or a confident misconception; unseen = never met'),
        evidence: z.string().min(1).max(200).describe("One line of evidence in the student's own terms"),
        inferred: z.boolean().describe('true when the verdict was inferred from another answer instead of asked'),
      }),
    )
    .min(1),
  suggestedMode: z.enum(SUGGESTABLE_MODES).optional().describe('Where the work should start; the student decides'),
  suggestedNodeId: NodeIdSchema.optional().describe('The first concept to work on: the first one not held, in prerequisite order'),
  reason: z.string().min(1).max(80).optional().describe('The card label for the suggestion, at most 80 characters'),
})
export type FinishDiagnosisInput = z.infer<typeof FinishDiagnosisInputSchema>

/** The verdict card the browser receives (no answer keys exist in it); the card validates it with this schema. */
export const FinishDiagnosisUiSchema = z.object({
  verdicts: z.array(z.object({ nodeId: z.string(), title: z.string(), verdict: z.enum(DIAGNOSIS_VERDICTS), evidence: z.string(), inferred: z.boolean() })),
  suggestion: SuggestedActionSchema.optional(),
})
export type FinishDiagnosisUi = z.infer<typeof FinishDiagnosisUiSchema>

export const SuggestModeInputSchema = z.object({
  mode: z.enum(SUGGESTABLE_MODES).describe('The mode to suggest; must differ from the current one'),
  nodeId: NodeIdSchema.optional().describe('The concept to work on there, a roadmap id'),
  reason: z.string().min(1).max(80).describe('The card label the student sees, at most 80 characters'),
})
export type SuggestModeInput = z.infer<typeof SuggestModeInputSchema>
