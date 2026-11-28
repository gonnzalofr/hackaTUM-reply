/**
 * The professor's lesson plan: the contract between the authoring API (server/routes/lesson-plan.ts) and the
 * teacher screens. OWNER: Socratic mode owner (docs/agent-harness/socratic/lesson-plan.md).
 *
 * TEACHER ONLY: a draft holds answer keys. Never send these shapes to a student.
 */
import { z } from 'zod'

export const MIN_CONCEPTS = 3
export const MAX_CONCEPTS = 5
/** The AI writes this many questions per concept; the professor may add more, up to the maximum. */
export const AI_QUESTIONS_PER_CONCEPT = 3
export const MIN_QUESTIONS_PER_CONCEPT = 2
export const MAX_QUESTIONS_PER_CONCEPT = 5

const line = (max: number) => z.string().trim().min(1).max(max)

export const PlanMisconceptionSchema = z.object({
  id: line(60),
  /** The wrong belief itself. */
  text: line(300),
  /** Why it is wrong. */
  correction: line(500),
})
export type PlanMisconception = z.infer<typeof PlanMisconceptionSchema>

export const PlanConceptSchema = z.object({
  /** Lower-case slug; becomes the roadmap node id on approval. */
  id: z.string(),
  name: z.string(),
  /** What the student must understand, in one or two sentences. */
  keyIdea: z.string(),
  misconceptions: z.array(PlanMisconceptionSchema),
  source: z.enum(['ai', 'teacher']),
})
export type PlanConcept = z.infer<typeof PlanConceptSchema>

export const PlanOptionSchema = z.object({
  id: z.string(),
  text: z.string(),
  correct: z.boolean(),
  /** Wrong options: the misconception it embodies. Null for the correct option. */
  misconceptionId: z.string().nullable(),
  whyWrong: z.string().optional(),
})

export const PlanQuestionSchema = z.object({
  id: z.string(),
  conceptId: z.string(),
  stem: z.string(),
  options: z.array(PlanOptionSchema),
  explanation: z.string(),
  difficulty: z.number(),
  source: z.enum(['ai', 'teacher']),
  /** The second AI's blind solve. `flagged` blocks approval until the professor edits, confirms or removes it. */
  check: z.object({ status: z.enum(['passed', 'flagged', 'confirmed']), note: z.string().nullable() }),
})
export type PlanQuestion = z.infer<typeof PlanQuestionSchema>

export interface LessonPlan {
  lectureId: string
  /** The AI's proposed concepts, most important first; the professor picks from these or types their own. */
  suggestions: PlanConcept[]
  /** The chosen concepts, in teaching order. */
  concepts: PlanConcept[]
  questions: PlanQuestion[]
  approvedAt: string | null
  /** True when the draft changed after the last approval: students still see the approved version. */
  dirty: boolean
}

/** GET and every change answer with the plan and what still blocks approval (empty = ready). */
export interface LessonPlanResponse {
  plan: LessonPlan
  blockers: string[]
}

// ── Request bodies ──────────────────────────────────────────────────────────

/** Choose 3–5 concepts. A suggestion is named by id; a typed concept by name only (the AI fills in the rest). */
export const ChooseConceptsSchema = z.object({
  concepts: z
    .array(
      z.object({
        id: z.string().max(60).optional(),
        name: line(80),
        keyIdea: line(500).optional(),
        misconceptions: z.array(PlanMisconceptionSchema).min(1).max(6).optional(),
      }),
    )
    .min(MIN_CONCEPTS)
    .max(MAX_CONCEPTS),
})
export type ChooseConcepts = z.infer<typeof ChooseConceptsSchema>

/** A question as the professor writes or edits it. Wrong options without a misconception get one from the AI. */
export const TeacherQuestionSchema = z.object({
  stem: line(1000),
  options: z
    .array(
      z.object({
        text: line(500),
        correct: z.boolean(),
        misconceptionId: z.string().nullable().optional(),
        whyWrong: z.string().max(500).optional(),
      }),
    )
    .min(3)
    .max(4)
    .refine((o) => o.filter((x) => x.correct).length === 1, 'exactly one option must be correct'),
  explanation: z.string().max(1000).optional(),
})
export type TeacherQuestion = z.infer<typeof TeacherQuestionSchema>

/** "I don't like this question": what the professor wants instead. */
export const RewriteQuestionSchema = z.object({ instruction: line(500) })
