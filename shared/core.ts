/**
 * FROZEN CONTRACT (Step 0). Shared by UI and server; imports only zod.
 * A missing field is flagged to the core owner, never edited mid-flight.
 * Toolchain: no TS `enum`, `import type` for types (erasableSyntaxOnly, verbatimModuleSyntax).
 */
import { z } from 'zod'

// --- ids ----------------------------------------------------------------------
// Plain strings: seed data uses readable slugs ("student-alex"), generated rows use UUIDs.
export type UserId = string
export type CourseId = string
export type LectureId = string
export type SessionId = string
export type MessageId = string
/** Roadmap node id: a lowercase slug, e.g. "secant-to-tangent". */
export type NodeId = string
/** Anthropic `tool_use` block id. */
export type ToolUseId = string

export const NodeIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'node ids are lowercase slugs')

// --- modes, users, sessions -----------------------------------------------------
/** `diagnose`: the opening round of a student's lecture session (decision F1); core-owned, never a switch target. */
export const MODE_IDS = ['visual', 'socratic', 'practice', 'teacher-roadmap', 'diagnose'] as const
export const ModeIdSchema = z.enum(MODE_IDS)

/**
 * How the student app presents the stored modes (the owner, 2026-11-28): two modes, Prepare (the pre-lecture work:
 * the check-in round, then Visual and Socratic as its sub-modes) and Practice. The stored mode stays one of MODE_IDS;
 * this grouping is presentation only. Switching inside or across groups is the existing `switch_mode` input.
 */
export const MODE_GROUPS = {
  prepare: ['diagnose', 'visual', 'socratic'],
  practice: ['practice'],
} as const satisfies Record<string, readonly ModeId[]>
export type ModeGroup = keyof typeof MODE_GROUPS

/** The student-facing group of a stored mode; null for the teacher's roadmap mode. */
export function modeGroupOf(mode: ModeId): ModeGroup | null {
  for (const [group, modes] of Object.entries(MODE_GROUPS) as Array<[ModeGroup, readonly ModeId[]]>) if (modes.includes(mode)) return group
  return null
}
export type ModeId = z.infer<typeof ModeIdSchema>

export const RoleSchema = z.enum(['teacher', 'student'])
export type Role = z.infer<typeof RoleSchema>

export interface User {
  id: UserId
  role: Role
  name: string
  /** Free-form persona data (demo switcher label, preferences). */
  profile: Record<string, unknown>
}

/** `student` sessions switch between visual/socratic/practice; `teacher_roadmap` stays in teacher-roadmap. */
export const SessionKindSchema = z.enum(['student', 'teacher_roadmap'])
export type SessionKind = z.infer<typeof SessionKindSchema>

/** One resumable session per (user, lecture, kind): enforced by a DB unique constraint. */
export interface Session {
  id: SessionId
  userId: UserId
  lectureId: LectureId
  kind: SessionKind
  mode: ModeId
  /** Latest node the conversation is about (taken from the latest tagged tool call), orthogonal to NodeState. */
  currentNodeId: NodeId | null
  createdAt: string
  updatedAt: string
}

// --- roadmap node progress ------------------------------------------------------
/** Computed from session_messages + answers, never set by the model. */
export const NODE_STATES = ['upcoming', 'introduced', 'struggling', 'consolidated'] as const
export const NodeStateSchema = z.enum(NODE_STATES)
export type NodeState = z.infer<typeof NodeStateSchema>

// --- ask_check: the graded multiple-choice check ----------------------------------
// Field order is part of the contract: z.toJSONSchema keeps it, and models emit tool
// arguments in schema order. `type` and `nodeId` come first; `explanation` (the
// reasoning) comes BEFORE `correctAnswer` so the answer is committed after thinking.
// Options carry no `description` field (a per-option description leaked which one was correct).

export const AskCheckOptionSchema = z.object({
  label: z.string().min(1).describe('Display label: a bare claim, no reasoning'),
  value: z.string().optional().describe('Machine value returned for the option. Defaults to the label.'),
  misconceptionId: z
    .string()
    .optional()
    .describe('For a wrong option: the id of the misconception that would make a student pick it. Never shown to the student.'),
})
export type AskCheckOption = z.infer<typeof AskCheckOptionSchema>

export const ASK_CHECK_TYPES = ['predict', 'check'] as const

export const AskCheckInputSchema = z.object({
  type: z.enum(ASK_CHECK_TYPES).describe('predict = before teaching; check = after teaching'),
  nodeId: NodeIdSchema.describe('The roadmap node this question is ABOUT (a position signal, not a completion signal)'),
  question: z.string().min(1).describe('One question per turn: ask, then end the turn'),
  options: z.array(AskCheckOptionSchema).min(2).describe('2 or more options as a JSON array; never add an "I do not know" option'),
  multiSelect: z.boolean().optional().describe('true when more than one option is correct'),
  explanation: z.string().min(1).describe('Revealed AFTER the learner answers. Written before correctAnswer on purpose.'),
  correctAnswer: z
    .union([z.string(), z.array(z.string())])
    .describe('The `value` (or label) of the correct option(s); an array when multiSelect'),
  details: z.string().optional().describe('Optional extra context shown under the question'),
})
export type AskCheckInput = z.infer<typeof AskCheckInputSchema>

/** What the browser receives while the check is unanswered: no explanation, no correctAnswer. */
export const AskCheckPublicSchema = z.object({
  type: z.enum(ASK_CHECK_TYPES),
  nodeId: NodeIdSchema,
  question: z.string(),
  options: z.array(z.object({ label: z.string(), value: z.string() })),
  multiSelect: z.boolean(),
  details: z.string().optional(),
})
export type AskCheckPublic = z.infer<typeof AskCheckPublicSchema>

/** Confidence selector stops (0-100 probability that the selected answer is correct). */
export const CONFIDENCE_STOPS = [0, 30, 50, 70, 90, 100] as const

/** Longest free-text input a learner can send (public demo: bounds prompt size and cost per turn). */
export const MAX_INPUT_CHARS = 2000

const thinkingFields = {
  /** The learner's reasoning on the question. */
  thinking: z.string().max(MAX_INPUT_CHARS).optional(),
  /** The learner's thinking while reading the teaching prose before the check. */
  thinkingWhileReading: z.string().max(MAX_INPUT_CHARS).optional(),
}

/** The learner's answer. `confidence` is required on a real answer and absent on `dontKnow`. */
export const AskCheckAnswerSchema = z.discriminatedUnion('dontKnow', [
  z.object({ dontKnow: z.literal(true), ...thinkingFields }),
  z.object({
    dontKnow: z.literal(false),
    values: z.array(z.string()).min(1),
    confidence: z.number().int().min(0).max(100),
    ...thinkingFields,
  }),
])
export type AskCheckAnswer = z.infer<typeof AskCheckAnswerSchema>

/** Server-side grade, sent to the browser only after the answer is saved. */
export const AskCheckGradeSchema = z.object({
  correct: z.boolean(),
  selected: z.array(z.string()),
  correctAnswer: z.array(z.string()),
  explanation: z.string(),
})
export type AskCheckGrade = z.infer<typeof AskCheckGradeSchema>

// --- ask_socratic: free-recall answer (the tool input lives in modes/socratic.ts) ---
/** Free-text answer to an ask_socratic question. Same confidence rule as AskCheckAnswer. */
export const AskSocraticAnswerSchema = z.discriminatedUnion('dontKnow', [
  z.object({ dontKnow: z.literal(true), thinking: z.string().max(MAX_INPUT_CHARS).optional() }),
  z.object({
    dontKnow: z.literal(false),
    text: z.string().min(1).max(MAX_INPUT_CHARS),
    confidence: z.number().int().min(0).max(100),
    thinking: z.string().max(MAX_INPUT_CHARS).optional(),
  }),
])
export type AskSocraticAnswer = z.infer<typeof AskSocraticAnswerSchema>

/** Anything the learner can submit against a pending question card. */
export const AnswerPayloadSchema = z.union([AskCheckAnswerSchema, AskSocraticAnswerSchema])
export type AnswerPayload = z.infer<typeof AnswerPayloadSchema>

// --- POST /api/sessions/:id/turn input ----------------------------------------------
export const TurnInputSchema = z.discriminatedUnion('type', [
  /** Free text from the learner. */
  /** `nodeId`: the student picked this roadmap concept; the message is about it. Blank text is refused. */
  z.object({ type: z.literal('text'), text: z.string().trim().min(1).max(MAX_INPUT_CHARS), nodeId: NodeIdSchema.optional() }),
  /** Opens a session before the tutor has said anything (stored hidden, never a student bubble). */
  z.object({ type: z.literal('start') }),
  /** Answer to the pending ask_check / ask_socratic card; becomes the real tool_result. */
  z.object({ type: z.literal('answer'), toolUseId: z.string().min(1), answer: AnswerPayloadSchema }),
  /** Learner-driven mode change (never automatic). Dismisses any pending question first. */
  z.object({ type: z.literal('switch_mode'), targetMode: ModeIdSchema, nodeId: NodeIdSchema.optional() }),
  /** Practice: the explicit go-ahead for the next problem. */
  z.object({ type: z.literal('next') }),
  /** Re-run the last turn after an error. */
  z.object({ type: z.literal('retry') }),
  /** One more turn after a turn that used up its model calls (turn_end.canContinue). */
  z.object({ type: z.literal('continue') }),
])
export type TurnInput = z.infer<typeof TurnInputSchema>

// --- SSE: events streamed on the POST /turn response ---------------------------------
export const SuggestedActionSchema = z.object({
  label: z.string(),
  switchTo: ModeIdSchema,
  nodeId: NodeIdSchema.optional(),
})
export type SuggestedAction = z.infer<typeof SuggestedActionSchema>

export const SSEEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('turn_start'), sessionId: z.string(), mode: ModeIdSchema }),
  z.object({ type: z.literal('text_delta'), text: z.string() }),
  /** A tool finished; `ui` is the public card payload (never answer keys). */
  z.object({ type: z.literal('tool_card'), toolUseId: z.string(), name: z.string(), ui: z.unknown() }),
  /** A pending card was answered/graded (reveals explanation + correct answer). */
  z.object({ type: z.literal('answer_graded'), toolUseId: z.string(), grade: AskCheckGradeSchema }),
  z.object({ type: z.literal('mode_changed'), mode: ModeIdSchema, nodeId: NodeIdSchema.nullable() }),
  z.object({
    type: z.literal('node_states'),
    currentNodeId: NodeIdSchema.nullable(),
    nodeStates: z.record(z.string(), NodeStateSchema),
  }),
  /**
   * The learner's effective roadmap changed mid-turn (roadmap_extend, propose_roadmap).
   * `roadmap` is an `EffectiveRoadmap`; parse it with `EffectiveRoadmapSchema` from shared/roadmap.ts
   * (kept as unknown here because roadmap.ts imports core.ts).
   */
  z.object({ type: z.literal('roadmap_updated'), roadmap: z.unknown() }),
  z.object({ type: z.literal('turn_end'), messageId: z.string(), suggestedAction: SuggestedActionSchema.optional(), canContinue: z.literal(true).optional() }),
  z.object({ type: z.literal('error'), code: z.string(), message: z.string(), retryable: z.boolean() }),
])
export type SSEEvent = z.infer<typeof SSEEventSchema>

// --- public message shape (what GET /api/sessions/:id and the UI see) ------------------
export const PublicBlockSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), text: z.string() }),
  /** A tool card. `state` is derived: pending until answered or dismissed. */
  z.object({
    kind: z.literal('tool_card'),
    toolUseId: z.string(),
    name: z.string(),
    ui: z.unknown(),
    state: z.enum(['pending', 'answered', 'dismissed']),
    answer: AnswerPayloadSchema.optional(),
    grade: AskCheckGradeSchema.optional(),
  }),
  /** Mode-switch / handoff marker, shown as a divider. */
  z.object({ kind: z.literal('marker'), text: z.string() }),
])
export type PublicBlock = z.infer<typeof PublicBlockSchema>

export const PublicMessageSchema = z.object({
  id: z.string(),
  seq: z.number().int(),
  role: z.enum(['user', 'assistant', 'marker']),
  mode: ModeIdSchema,
  blocks: z.array(PublicBlockSchema),
  createdAt: z.string(),
})
export type PublicMessage = z.infer<typeof PublicMessageSchema>
