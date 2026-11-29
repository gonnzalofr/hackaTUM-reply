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

// ── "Explain my thinking" ──
// After a wrong answer the student may put their reasoning in words. It travels as an ordinary text message that starts
// with this marker (TurnInputSchema in core.ts has no input type for it), so the server knows to diagnose it.
export const EXPLAIN_PREFIX = 'My thinking on my last answer: '
/** Longest explanation the dock sends; the diagnosis reads at most this many characters (server/socratic/explain.ts). */
export const EXPLAIN_MAX_CHARS = 300

/**
 * 'none' after a right answer; 'offer' after a wrong one; 'nudge' (actively suggested) after `nudgeAfter` wrong answers
 * in a row on this concept. `answers` is oldest first (true = right).
 */
export function explanationPrompt(answers: readonly boolean[], nudgeAfter = 2): 'none' | 'offer' | 'nudge' {
  if (answers.length === 0 || answers[answers.length - 1]) return 'none'
  let streak = 0
  for (let i = answers.length - 1; i >= 0 && !answers[i]; i--) streak++
  return streak >= nudgeAfter ? 'nudge' : 'offer'
}

// ── The professor's Socratic report (GET /api/lectures/:id/socratic-report) ──
// Class-level only: no student ids or names ever appear here. Built by server/socratic/report.ts.

export interface OptionShare {
  optionId: string
  label: string
  correct: boolean
  misconceptionId: string | null
  /** The professor's wording of that misconception (the wrong belief); null for the correct option. */
  belief: string | null
  /** Share of first-try answers that picked this option, 0..1. */
  share: number
}

export interface QuestionStats {
  questionId: string
  nodeId: string
  stem: string
  /** Students who answered it (first try). */
  answered: number | null
  /** true when answered < MIN_GROUP: the breakdown below is withheld. */
  hidden: boolean
  /** true when answered < FEW_ANSWERS: rankings treat it with care. */
  fewAnswers: boolean
  correctRate: number | null
  options: OptionShare[] | null
  dontKnowShare: number | null
  topMisconception: { id: string; belief: string; correction: string; share: number } | null
  /** What happened to the students who got it wrong on the first try. */
  afterWrong: { wrong: number; resolved: number; revealed: number; inProgress: number } | null
}

export interface TopicStats {
  nodeId: string
  title: string
  questions: number
  /** Students with at least one Socratic answer on this topic. */
  students: number | null
  hidden: boolean
  firstTryCorrectRate: number | null
  /** Share of those students whose accuracy-based engagement reached moderate/high frustration at some point. */
  struggled: number | null
  /**
   * Share who got EVERY foundational question of the topic right on the first try (at least 2). A topic has only
   * 3-4 foundational questions, too few for the engagement estimate to reach moderate boredom (5 right in a row).
   */
  foundEasy: number | null
  dontKnowRate: number | null
  /** Median minutes between a student's first and last answer on the topic. */
  medianMinutes: number | null
}

/**
 * Whose answers a report counts. The two are NEVER mixed: the simulated demo class is public, deterministic seed data,
 * so adding real answers to it would let anyone subtract it and recover one or two real students' answers.
 */
export const REPORT_COHORTS = ['students', 'simulated'] as const
export type ReportCohort = (typeof REPORT_COHORTS)[number]

/** Class-level count for one wrong `ask_check` option on a concept (always backed by >= MIN_GROUP distinct students). */
export interface LecturerMisconception {
  id: string
  /** The wrong option's text as students saw it (never a student quote); null for legacy id-only rows. */
  text: string | null
  /** Distinct students who picked this misconception (always >= MIN_GROUP). */
  students: number
}

/**
 * Class-level tutor signals per roadmap concept (only concepts with at least one visible signal).
 * Never exposes student ids, student names, individual flag reasons, or student quotes.
 * Every count requires at least MIN_GROUP distinct students; smaller groups are withheld (`null` or omitted).
 */
export interface LecturerSignal {
  nodeId: string
  title: string
  /** Distinct students the tutor flagged as stuck on this concept; null when fewer than MIN_GROUP. */
  flaggedStudents: number | null
  /**
   * Wrong `ask_check` options picked by at least MIN_GROUP distinct students (sorted by count desc, then id);
   * null when withheld (fewer than MIN_GROUP students answered `ask_check` on this concept or the lecture).
   */
  misconceptions: LecturerMisconception[] | null
  /**
   * Wrong ideas students put in words with "Explain my thinking" that are not on the professor's misconception list.
   * Present only when at least MIN_GROUP distinct students explained one on this concept; `students` is that count and
   * `ideas` the code's neutral summaries (never a student quote) that at least 2 students share (often empty).
   */
  unknownIdeas?: { students: number; ideas: string[] }
}

export interface SocraticReport {
  lectureId: string
  cohort: ReportCohort
  /** true when this lecture also has a simulated demo class to switch to. */
  demoClassAvailable: boolean
  /** null (like every count here) when fewer than MIN_GROUP students of a real cohort have answered. */
  roster: number | null
  /** Students in the report that are simulated: all of them in the 'simulated' cohort, 0 otherwise. */
  simulatedStudents: number
  participation: { completed: number | null; started: number | null; notStarted: number | null; foundationalQuestions: number }
  firstTry: {
    /** Mean over students of their own first-try accuracy, 0..1 (null with fewer than MIN_GROUP students). */
    classAverage: number | null
    students: number | null
    distribution: Array<{ band: 'below 50%' | '50–79%' | '80% and above'; students: number }>
  }
  /**
   * Students by where the accuracy-based engagement estimate ends after all their Socratic answers. An estimate from
   * answers, not emotions. Empty when a group would be too small to stay anonymous.
   */
  engagement?: Array<{ zone: 'frustration' | 'sweet_spot' | 'boredom'; students: number }>
  topics: TopicStats[]
  /** Up to 5 hardest questions by first-try wrong rate (visible ones only). */
  hardest: string[]
  questions: QuestionStats[]
  /** Real-students cohort only (absent in the simulated one): the tutor's flags and `ask_check` misconceptions per concept. */
  lecturerSignals?: LecturerSignal[]
}

/** POST /api/lectures/:id/socratic-report/questions/:questionId/suggestion */
export interface QuestionSuggestion {
  /** 1-3 concepts to revisit, most important first. */
  reviseConcepts: string[]
  /** 2-4 sentences: how to adapt the lecture, slides or lesson plan. */
  adaptLesson: string
  /** Which slide or page to adapt, citing one of the lecture's excerpts; null if none fits. */
  slideHint: string | null
  /** "ai" = written by the model from the report's numbers; "template" = the professor's correction text (fallback). */
  source: 'ai' | 'template'
}
