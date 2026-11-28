/**
 * FROZEN CONTRACT (Step 0): what a mode module, a tool, the model client and `runTurn` look like.
 * The core (E2) implements `runTurn` and `ModelFn`; mode owners (E5, then the visual, Socratic and practice tracks) implement
 * `ModeModule`s inside their own folders. A missing field goes to the core owner; never edit this mid-flight.
 * Toolchain: no TS `enum`, `import type` for types (erasableSyntaxOnly, verbatimModuleSyntax).
 */
import type {
  ContentBlockParam,
  MessageParam,
  StopReason,
  TextBlockParam,
  Tool as ApiTool,
} from '@anthropic-ai/sdk/resources/messages'
import type { z } from 'zod'
import type {
  AnswerPayload,
  AskCheckGrade,
  ModeId,
  NodeId,
  NodeState,
  PublicMessage,
  Session,
  SessionId,
  SSEEvent,
  TurnInput,
  User,
  UserId,
} from '../../../shared/core'
import type { EffectiveRoadmap } from '../../../shared/roadmap'
import type { AnswerRow, DataStore, QuestionKind, StoredMessage } from '../../db/ports'
import type { NoteExtractor } from '../../knowledge/types'

// --- model client -----------------------------------------------------------------
/** A mid-conversation operator message: the turn's stored state notes (`note` rows). */
export interface SystemMessage {
  role: 'system'
  content: TextBlockParam[]
}
/** One message of a request: the SDK's user/assistant shape, or a mid-conversation system note. */
export type ApiMessage = MessageParam | SystemMessage

export interface ModelRequest {
  modelId: string
  /** Composed prompt blocks; the client puts the cache breakpoint on the last one. */
  system: TextBlockParam[]
  /** The projected transcript (transcript.ts): user/assistant alternating, the turn's notes as system messages. */
  messages: ApiMessage[]
  tools: ApiTool[]
  maxTokens: number
  signal?: AbortSignal
  /** Skip the wait-queue cap and go to the front of the queue (the presenter's turns in the public demo). */
  priority?: boolean
  /** Called for every streamed text chunk. */
  onTextDelta?: (text: string) => void
}

export interface ModelUsage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

export interface ModelResponse {
  /** The assistant message content: text, tool_use, thinking blocks. */
  content: ContentBlockParam[]
  stopReason: StopReason | null
  usage: ModelUsage
}

/** The one seam to the LLM. Bedrock in prod/dev (`bedrockModelFn`), a scripted fake in unit tests only. */
export type ModelFn = (req: ModelRequest) => Promise<ModelResponse>

// --- tools --------------------------------------------------------------------------
/** Everything a tool may read in a turn. Turn-scoped: a new one per `runTurn`. */
export interface TurnCtx {
  store: DataStore
  user: User
  session: Session
  /** Mode this turn runs in (may differ from `session.mode` on the turn that switches). */
  mode: ModeId
  /** Effective roadmap for the session's lecture and student; null for sessions without a published roadmap. */
  roadmap: EffectiveRoadmap | null
  signal: AbortSignal
  now: () => Date
  /** Turn-scoped scratch state (e.g. the practice gate); gone when the turn ends. */
  scratch: Map<string, unknown>
}

export interface ToolRunResult {
  /** What the model sees as the tool_result: slim, no answer keys the model does not need again. */
  model: string
  /** Public card payload sent to the browser as `tool_card` and stored in `ui_payload`. Never answer keys. */
  ui?: unknown
  isError?: boolean
  /** Telemetry for turn_logs. */
  log?: { visualIds?: string[] }
  /**
   * The tool changed the roadmap (roadmap_extend, propose_roadmap). The core reloads `ctx.roadmap` from the store
   * before the next tool or model call and emits `roadmap_updated` with the new effective roadmap.
   */
  roadmapChanged?: boolean
}

/** What grading a learner's answer to a pending question card produced. */
export interface AnswerOutcome {
  questionKind: QuestionKind
  /** The roadmap node the question was about (from the tool input). */
  nodeId: NodeId | null
  /** The learner's free text, if any (stored in answers.student_text). */
  studentText?: string | null
  /** Extra fields for answers.meta. */
  meta?: Record<string, unknown>
  /** null when not machine-graded (free recall). */
  correct: boolean | null
  /** Revealed to the browser as `answer_graded`; absent for free recall. */
  grade?: AskCheckGrade
  /** The tool_result text the model sees. */
  resultText: string
}

export interface ToolDef {
  name: string
  description: string
  /** Zod v4 schema; core converts it with `z.toJSONSchema` and validates every call with `safeParse` after healing. */
  input: z.ZodType
  /** The turn stops after this tool (a question card, a posed problem). */
  endsTurn: boolean
  /**
   * true: the tool_result is stored and the next turn continues from it (`pose_exam_problem`).
   * false: the record ends at a dangling `tool_use` and the learner's answer becomes the real tool_result
   * (`ask_check`, `ask_socratic`; then `onAnswer` is required).
   */
  persistResult: boolean
  run(input: unknown, ctx: TurnCtx): Promise<ToolRunResult>
  /**
   * Grade the learner's answer to this tool's pending card. Required when `endsTurn && !persistResult`.
   * Throw `TurnError('invalid_input', ...)` when `answer` is not this tool's answer shape.
   */
  onAnswer?(input: unknown, answer: AnswerPayload, ctx: TurnCtx): AnswerOutcome
}

/** Typed helper so a tool author gets `input` inferred from the schema; erases to `ToolDef`. */
export function defineTool<S extends z.ZodType>(def: {
  name: string
  description: string
  input: S
  endsTurn: boolean
  persistResult: boolean
  run: (input: z.infer<S>, ctx: TurnCtx) => Promise<ToolRunResult>
  onAnswer?: (input: z.infer<S>, answer: AnswerPayload, ctx: TurnCtx) => AnswerOutcome
}): ToolDef {
  return def as unknown as ToolDef
}

// --- mode modules -------------------------------------------------------------------
/** A dynamic prompt block: joined into the turn's stored note row (a mid-conversation system message). */
export interface ContextBlock {
  /** Tag name, e.g. "state_update". Rendered as `<id>text</id>`. */
  id: string
  text: string
}

export interface DeriveInput {
  session: Session
  messages: readonly StoredMessage[]
  answers: readonly AnswerRow[]
  roadmap: EffectiveRoadmap | null
}

/** Pure function of the transcript and answers; never set by the model. */
export interface DerivedState {
  currentNodeId: NodeId | null
  nodeStates: Record<NodeId, NodeState>
}

export interface QuestionPressureInput {
  sessionId: SessionId
  studentId: UserId
  lectureId: string
  mode: ModeId
  currentNodeId: NodeId | null
  /** Newest last. */
  recentAnswers: readonly AnswerRow[]
  turnsOnCurrentNode: number
  /** Base + student overlay + node states. */
  roadmap: EffectiveRoadmap
}

export interface QuestionPressureDirective {
  level: 'ease_off' | 'steady' | 'push_harder' | 'propose_remedial' | 'ready_to_advance'
  /** Joined into this turn's note row; never mutates the system prompt. */
  instruction: string
  /** Optional UI chip (for example 'visual' when the learner is shaky in Socratic). */
  suggestModeSwitch?: ModeId
  /** Stored in turn_logs for tuning. */
  meta?: Record<string, unknown>
}

/** Pure; `null` = no directive this turn. Called by `runTurn` right before the model call. */
export type QuestionPressurePolicy = (input: QuestionPressureInput) => QuestionPressureDirective | null

export interface ModeModule {
  id: ModeId
  /** Absolute directory of the mode's numbered `NN-name.md` prompt fragments. */
  promptDir: string
  /** Names (without `.md`) of the shared fragments in server/agent/shared/prompts/ this mode includes. */
  sharedPrompts: readonly string[]
  /** Tools available this turn. The core rejects any call outside this list. */
  tools(ctx: TurnCtx): ToolDef[]
  derive?(input: DeriveInput): DerivedState
  /** Extra note blocks for the turn (for example the current node and its state). */
  context?(ctx: TurnCtx): ContextBlock[] | Promise<ContextBlock[]>
  evaluatePressure?: QuestionPressurePolicy
}

// --- public transcript ---------------------------------------------------------------
/**
 * Projection of stored messages to what the browser may see (implemented by E2 in transcript.ts, used by the API).
 * Rules: answer keys never leave the server; an `ask_check`/`ask_socratic` card is `answered` when a later user
 * tool_result for its toolUseId exists (its `answer` and `grade` come from that message's `uiPayload[toolUseId]`,
 * see `StoredMessage.uiPayload`), `dismissed` when that tool_result is a mode-switch dismissal, else `pending`;
 * a `pose_exam_problem` card stays `pending` until a later `conclude_problem` call exists.
 */
export type ToPublicMessages = (messages: readonly StoredMessage[]) => PublicMessage[]

// --- runTurn ---------------------------------------------------------------------------
export interface RunTurnDeps {
  store: DataStore
  model: ModelFn
  modelId: string
  modes: Record<ModeId, ModeModule>
  now?: () => Date
  /**
   * After a student turn settles, `runTurn` calls this once per concept that earned a note (consolidated this turn, or
   * left with tagged activity), fire-and-forget: it never delays the turn and its failures are logged, not thrown.
   * Absent = no notes are extracted (unit tests leave it out). The real one is `createNoteExtractor`.
   */
  extractNotes?: NoteExtractor
}

export interface RunTurnArgs {
  sessionId: SessionId
  /** The authenticated user; runTurn checks that they own the session. */
  userId: UserId
  input: TurnInput
  /** Receives every SSE event in order; the API writes each one to the response stream. */
  emit: (event: SSEEvent) => void
  signal?: AbortSignal
  /** Every model call of this turn gets queue priority (see `ModelRequest.priority`). */
  priority?: boolean
}

export type TurnErrorCode = 'locked' | 'not_found' | 'forbidden' | 'invalid_input'

/**
 * Thrown BEFORE the first `emit` (so the API can still answer with a plain HTTP status:
 * locked -> 409, not_found -> 404, forbidden -> 403, invalid_input -> 400). Failures after streaming
 * started are emitted as an `error` SSE event instead.
 */
export class TurnError extends Error {
  code: TurnErrorCode
  constructor(code: TurnErrorCode, message: string) {
    super(message)
    this.name = 'TurnError'
    this.code = code
  }
}

/**
 * Runs one turn: lock, write-ahead persist the input, derive state, call the model in a loop, run tools,
 * persist, stream, write turn_logs, unlock (always, in `finally`). Implemented by E2 in run-turn.ts.
 */
export type RunTurn = (deps: RunTurnDeps, args: RunTurnArgs) => Promise<void>
