/**
 * Shared contract between UI (src/) and server (server/).
 * OWNER: Teammate A. Ask A before changing anything here.
 *
 * Zod schemas are the source of truth; TS types are inferred from them so
 * runtime validation and compile-time types can never drift apart.
 */
import { z } from 'zod'

export const MAX_ANSWER_CHARS = 2000
export const MAX_FOLLOW_UPS = 2

// ─── Question bank (server-side, full) ─────────────────────────────────────

export const KeyClaimSchema = z.object({
  id: z.string(),
  /** Non-revealing hint shown before the claim is covered, e.g. "What happens to finalized nodes". */
  label: z.string(),
  /** The actual claim. Only sent to the client once covered or when the round ends. */
  text: z.string(),
  /** Examiner question used when this claim is missing (fallback + guardrail replacement). */
  probe: z.string(),
  /** Lower-case substrings for the offline heuristic grader (DEMO_MODE / fallback). */
  keywords: z.array(z.string()).min(1),
})
export type KeyClaim = z.infer<typeof KeyClaimSchema>

export const MisconceptionSchema = z.object({
  id: z.string(),
  text: z.string(),
  keywords: z.array(z.string()).min(1),
})
export type Misconception = z.infer<typeof MisconceptionSchema>

export const DifficultySchema = z.union([z.literal(1), z.literal(2), z.literal(3)])
export type Difficulty = z.infer<typeof DifficultySchema>

export const ExampleAnswerSchema = z.object({
  label: z.enum(['weak', 'strong']),
  text: z.string(),
})
export type ExampleAnswer = z.infer<typeof ExampleAnswerSchema>

export const QuestionSchema = z.object({
  id: z.string(),
  conceptId: z.string(),
  conceptName: z.string(),
  difficulty: DifficultySchema,
  prompt: z.string(),
  keyClaims: z.array(KeyClaimSchema).min(1),
  misconceptions: z.array(MisconceptionSchema),
  /** Misconception ids (from any question) this question is designed to fix. */
  targetsMisconceptions: z.array(z.string()).default([]),
  examples: z.array(ExampleAnswerSchema).default([]),
})
export type Question = z.infer<typeof QuestionSchema>

// ─── GET /api/questions → PublicQuestion[] (no answers leaked) ─────────────

export const PublicQuestionSchema = QuestionSchema.pick({
  id: true,
  conceptId: true,
  conceptName: true,
  difficulty: true,
  prompt: true,
  targetsMisconceptions: true,
  examples: true,
}).extend({
  claims: z.array(KeyClaimSchema.pick({ id: true, label: true })),
})
export type PublicQuestion = z.infer<typeof PublicQuestionSchema>

// ─── POST /api/assess ──────────────────────────────────────────────────────

export const ConfidenceSchema = z.number().int().min(1).max(5)

export const TurnSchema = z.object({
  followUp: z.string(),
  answer: z.string().trim().min(1).max(MAX_ANSWER_CHARS),
})
export type Turn = z.infer<typeof TurnSchema>

export const AssessRequestSchema = z.object({
  questionId: z.string(),
  /** The learner's first answer to the question. */
  answer: z.string().trim().min(1, 'Write at least one sentence.').max(MAX_ANSWER_CHARS),
  /** Confidence (1..5) stated BEFORE the first answer was graded. */
  confidence: ConfidenceSchema,
  /** Follow-up exchanges so far, oldest first, INCLUDING the one being answered now. */
  turns: z.array(TurnSchema).max(MAX_FOLLOW_UPS).default([]),
})
export type AssessRequest = z.input<typeof AssessRequestSchema>

export const ClaimStatusSchema = z.enum(['covered', 'partial', 'missing'])
export type ClaimStatus = z.infer<typeof ClaimStatusSchema>

export const ClaimResultSchema = z.object({
  claimId: z.string(),
  label: z.string(),
  status: ClaimStatusSchema,
  /** Short quote from the learner's answer supporting the status. */
  evidence: z.string().nullable(),
  /** Claim text: present when covered, or for every claim once the round is final. */
  text: z.string().nullable(),
})
export type ClaimResult = z.infer<typeof ClaimResultSchema>

export const AssessmentSourceSchema = z.enum(['live', 'demo', 'fallback'])
export type AssessmentSource = z.infer<typeof AssessmentSourceSchema>

export const AssessmentSchema = z.object({
  questionId: z.string(),
  claims: z.array(ClaimResultSchema),
  misconceptions: z.array(z.object({ id: z.string(), text: z.string() })),
  /** Examiner's next question, or null when the round is over. */
  followUp: z.string().nullable(),
  /** True when no more follow-ups will come (all covered or MAX_FOLLOW_UPS reached). */
  final: z.boolean(),
  /** 0..1, computed in code from claim statuses, never by the model. */
  score: z.number().min(0).max(1),
  source: AssessmentSourceSchema,
  meta: z.object({ model: z.string(), latencyMs: z.number(), attempts: z.number() }),
})
export type Assessment = z.infer<typeof AssessmentSchema>

// ─── Errors & health ───────────────────────────────────────────────────────

export const ApiErrorSchema = z.object({
  code: z.enum(['VALIDATION', 'NOT_FOUND', 'UPSTREAM']),
  message: z.string(),
})
export type ApiError = z.infer<typeof ApiErrorSchema>

export const HealthSchema = z.object({
  ok: z.literal(true),
  demoMode: z.boolean(),
  model: z.string(),
})
export type Health = z.infer<typeof HealthSchema>

// ─── Learner state (client-side, localStorage) ─────────────────────────────

export const AttemptRecordSchema = z.object({
  questionId: z.string(),
  conceptId: z.string(),
  difficulty: DifficultySchema,
  /** Score of the first answer, before any follow-up. */
  firstScore: z.number(),
  /** Score at the end of the round. */
  finalScore: z.number(),
  confidence: ConfidenceSchema,
  misconceptionIds: z.array(z.string()),
  reflection: z.string().nullable(),
  ts: z.number(),
})
export type AttemptRecord = z.infer<typeof AttemptRecordSchema>

export const LearnerStateSchema = z.object({
  attempts: z.array(AttemptRecordSchema),
  /** Concept id → mastery 0..1. */
  mastery: z.record(z.string(), z.number()),
})
export type LearnerState = z.infer<typeof LearnerStateSchema>
