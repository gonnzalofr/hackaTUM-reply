# Core agent loop and tools

Owner: the collaborator (with Claude). Everything every mode builds on. Mode owners add tools and prompts in their own folder and never edit `server/agent/core/`. Settled: one cloud agent, steered by mode (S45); Haiku 5.5 for every call (18:00, the only model the event account allows); real Bedrock in the app (S48, S53).

## Core design
- **Stateless per-turn rebuild.** Each HTTP turn loads the session from the database, builds the agent for the session's mode, runs one turn, persists the new messages and throws the agent away. The transcript is the agent state.
- **Static prompt per mode.** The system prompt is numbered markdown fragments (`prompts/NN-*.md`, sorted) joined with `\n\n---\n\n`, with no per-user templating. Keeping it byte-stable per `(mode, course type)` keeps the prompt-cache prefix valid. Session-specific facts (roadmap state, struggle signal) enter as messages, never inside the system prompt.
- **Terminal question tools.** A question tool call that validates ends the turn; the student's reply arrives on the next request as that call's `tool_result` (`answer` input). A validation error does not end the turn: it goes back to the model as an `is_error` result so it repairs the call in the same turn.
- **Distinct tool names per call shape and per mode** (`ask_check`, `ask_socratic`, `pose_exam_problem`). A shared name once made the model carry the wrong call shape across phases.
- **State enforced inside tools.** A tool rejects what the state forbids (a question for a node id not in the roadmap, a second active problem), and tool descriptions hold mechanics only; teaching doctrine lives in the prompts.

## Choices we made
| Alternative we do not use | Vitruvian |
|---|---|
| Kind chosen by code: a flag at creation plus a transcript fold (`probe_done`) | `mode` and `current_concept_id` stored on the `sessions` row; a switch adds a marker message such as `[MODE SWITCHED TO SOCRATIC — concept: <slug>]` |
| One local user | Multi-user `TurnContext {userId, role, courseId, lectureId, sessionId}`; tools are course-scoped and the teacher mode rejects students |
| In-memory one-turn-per-chat lock | Per-session lock (409 if a turn is running); a Postgres lock if we ever run more than one server |
| `read`, `ls`, `find`, `grep` over files | No filesystem tools; `read_material` searches uploaded document chunks |
| Job pipeline with sub-agents and wake-ups (~3k lines) | None; adaptation runs synchronously inside a tool call |
| No cap on the main loop | A cap on model calls per turn |
| Unanswered question stays dangling | On a mode switch a pending question gets a synthetic `{dismissed: true, reason: "mode_switch"}` result, so the Messages API never sees a `tool_use` without its result |

A student's lecture session opens in a core-owned `diagnose` mode instead (see "Turn behaviour" below).

## Modes and tools
Each mode gets its tools from `ModeModule.tools(ctx)`; the loop returns an `is_error` result for any call outside the current mode's set.

| Mode | Owner | Tools (terminal tools marked *T*) |
|---|---|---|
| `teacher-roadmap` | the collaborator | `read_material`, `propose_roadmap` (validated DAG; publish is a UI button, not a tool) |
| `diagnose` | the collaborator (core) | `ask_check` *T* (capped at 8, refused after the round), `read_material`, `read_concept_note`, `finish_diagnosis` *T* |
| `visual` | Gonzalo | `show_visual` (validates the scene spec, errors go back to the model), `ask_check` *T*, `roadmap_extend`, `read_material`, `read_concept_note`, `suggest_mode` *T* |
| `socratic` | Bart | `ask_socratic` *T*, `ask_check` *T*, `read_material`, `read_concept_note`, `suggest_mode` *T* (no `roadmap_extend`) |
| `practice` | Jaime | `pose_exam_problem` *T*, `conclude_problem`, `read_material`, `read_concept_note`, `suggest_mode` *T* |

**Shared tools** (`server/agent/shared/tools/`, the collaborator): `read_material` (course-scoped chunk search), `read_concept_note` (the student's earlier notes, read only; notes are written after the turn by the extractor, never by a tool), `roadmap_extend` (the student overlay, see [roadmap](../roadmap/README.md)), `suggest_mode` (a one-click mode card), and `ask_check`, the one question contract owned by core: `{type, nodeId, question, options (each may carry a server-only misconceptionId), correctAnswer, explanation}`; the answer returns as `{correct, confidence, text}`.

## The `ModeModule` interface
```ts
export interface ModeModule {
  id: ModeId;
  prompts: readonly string[];            // ordered NN-*.md fragments of this mode
  shared: readonly SharedFragmentId[];   // allowlisted fragments from server/agent/shared/prompts/
  tools(ctx: TurnCtx): ToolDef<any>[];   // built per turn; names unique across modes
  derive?(t: Transcript, ctx: TurnCtx): unknown;       // pure: mode state from transcript + DB rows
  context?(ctx: TurnCtx, derived: unknown): ContextBlock[]; // injected as a user-role marker when changed
  beforeToolCall?(call: ToolCall, state: TurnState): GuardBlock | null;
  afterTurn?(turn: TurnSummary, ctx: TurnCtx): Promise<void>;
}
export interface ToolDef<I> {
  name: string;
  description: string;                   // mechanics only
  input: z.ZodType<I>;                   // also the source of input_schema
  endsTurn?: boolean;                    // terminal question tools
  run(input: I, ctx: TurnCtx): Promise<{ model: string; ui?: unknown; isError?: boolean }>;
}
```
`model` is what the model sees; `ui` is the record-only payload for the card (`show_visual` returns "Scene shown" to the model and the whole scene to the UI). The core registry turns Zod into `input_schema`, heals JSON-encoded strings, applies a 30 s tool timeout and returns validation problems as `is_error`.

## One turn
1. `POST /api/sessions/:id/turn`: check ownership, 409 if a turn runs, append the input to `messages` before doing anything else (write-ahead).
2. `resolve`: look up `MODES[session.mode]`, compose the prompt, build the tools, run `derive` and `context` and append a context block only if it differs from the last stored one.
3. Loop on `AnthropicBedrock` (`eu.anthropic.claude-haiku-5-5`), streaming text to SSE, running tool calls in order (question tools resolve in call order), until the model stops or a clean terminal tool ends the turn, even in a mixed batch.
4. A `stop_reason` of `max_tokens` fails every `tool_use` in that message instead of executing truncated arguments.
5. Persist new messages (drop the question placeholder), the `ui` payloads, usage and a `turn_logs` row; release the lock. On error persist the partial output and mark the turn failed; retry is an explicit student action.

## Turn behaviour (settled in the agent-loop session, 2026-11-28 evening)
Record: [`decisions.md`](../../decisions.md), entry 2026-11-28 21:00.
- **Model call:** adaptive thinking on every call at `output_config.effort: "high"`, every mode; `max_tokens` 16000 (thinking counts toward it). `server/llm/profiles.ts`.
- **Append-only transcript.** Each turn's notes (`<state_update>`, the mode's context blocks, `<comeback_recap>`, `<concept_notes>`, a pacing directive) are stored once as a hidden `note` row and sent as a mid-conversation system message at that position, so what the model sees only ever grows. Bedrock accepts a replayed thinking block only when everything before it is identical, so the tutor's reasoning is replayed across the calls of a turn and into later turns; only a mode switch (new system prompt and tools) drops earlier reasoning. A note left by a failed turn or a retry is dropped from the projection (nothing was generated after it). `server/agent/core/transcript.ts` `toApiMessages`.
- **Cap:** 6 model calls per turn; a turn that hits it ends with `turn_end.canContinue`, logs `blocked`, and the student gets a Continue button (`{type: "continue"}`).
- **Memory:** the whole transcript is replayed, no compaction. After more than 2 hours away, the turn's note carries a code-built `<comeback_recap>` (where they stopped, concept states, last misses); no model call.
- **Across lectures:** the note carries `<concept_notes>` (the student's existing notes that relate to this lecture's roadmap: title, one-line definition, state) on the first turn and when it changes; `read_concept_note` returns a full note.
- **Concept notes are written after the turn**, never by the tutor: when a concept becomes consolidated or the student leaves it, a separate Haiku call drafts the note through one submit tool; code validates (slug, one sentence of definition, known links, ≤ 400 words) and stores it. Fire-and-forget; never in practice, diagnose or teacher-roadmap.
- **Check-in first:** a new student session opens in `diagnose` (when the lecture has a published roadmap): a short round of hard multiple-choice questions across the roadmap (at most 8), ending with the terminal `finish_diagnosis` that records a verdict per concept (holds / shaky / unseen). `finish_diagnosis` refuses an evidence line with `=` or `^` outside `$…$` (plain-text maths the card cannot typeset), at most 2 times per session; after that it accepts. A format rule only: it has no effect on routing. The check-in only routes (owner, 2026-11-29): code (`server/agent/modes/diagnose/routing.ts`) turns the verdicts into the one-click card, whatever mode the model named: Visual from the first unseen or shaky concept, Socratic when everything holds, never Practice. No verdict skips a concept or marks it mastered: code seeds at most `introduced` (holds, shaky) or `upcoming` (unseen); consolidation comes only from the professor's foundational questions or checks in the mode. Each concept then opens with one prediction question in Visual; every foundational question is still answered in Socratic.
- **What comes next:** `<state_update>` lists the concepts whose prerequisites are covered and that are not yet consolidated; the tutor picks among them.
- **LaTeX in tool arguments** is repaired inside `$…$` (a backslash lost to a JSON escape or dropped), on the copy the tool runs on and on the grading path alike; the stored call is untouched. `server/agent/core/latex.ts`.
- **Mode moves:** the tutor suggests with `suggest_mode` (or `finish_diagnosis`) and the student clicks; the tutor never switches. Precedence on `turn_end.suggestedAction`: code pressure, then `finish_diagnosis`, then `suggest_mode`, then the visual-correct fallback.
- **Socratic** follows its owner's design (#27): multiple choice, each wrong option mapped to a misconception (`misconceptionId` on `ask_check` options, server-only), graded in code; free-text answers move the position, never a concept's state; no roadmap extension in Socratic. A node with the professor's foundational questions consolidates only when every one of them is answered right (a right follow-up counts; a question revealed after missed follow-ups does not); the early-close and two-answer rules apply to nodes without them. `ask_check` is refused in Socratic on such a node. Visual keeps `roadmap_extend` (the model decides, code validates, at most 2 per step).
- **Practice:** gets the roadmap block like the other modes; leaving practice closes an open problem as `dismissed`.

## Code-side guards
Forced `tool_choice` (`any` or `tool`) returns 400 on Sonnet 5.5 and Opus 5.5 (verified against the claude-api skill) and is not relied on for Haiku either. In the loop: the mode's tool allowlist, nothing after a terminal tool in a batch, a `max_tokens` stop fails every tool call of that message, the cap on model calls. There is no "explanation before a question" guard (dropped: the diagnosis-first flow opens with questions) and no check of the tutor's prose against answer keys: keys never reach the browser, and the prompts forbid saying them. The roadmap changes only through validated tools (ids exist, no cycle, cap per node).

`server/llm/client.ts` also carries: cache breakpoints on the last system block, the last tool and the last two messages; a concurrency semaphore (`BEDROCK_CONCURRENCY`, default 4) with jittered backoff on 429; and a log line per call with model, tokens in, cached, out and cost. `turn_logs` keeps one row per turn; there is no viewer.

The Socratic mode's side calls (judge, solver, generator, report writer in `server/socratic/llm.ts`) go through `guardedCall` (`server/llm/structured.ts`): the same process-wide semaphore as the loop (`sharedSemaphore`), a jittered retry on 429/5xx and one cost line per call. Their logic, prompts, timeout and fail-closed behaviour stay the Socratic owner's.

## Roadmap in two steps (S47)
1. **Lecturer-agreed roadmap:** the AI drafts a short high-level roadmap per lecture, the teacher edits and approves it, and it is the same for every student.
2. **Student overlay:** when the tutor and the code see a student cannot follow a concept, that student's roadmap gains neighbouring concepts; the approved base is never rewritten. Data, signals and validation: [roadmap](../roadmap/README.md).

## Testing
- `pnpm mode:repl <mode>`: a terminal REPL that runs one mode against live Bedrock (or a scripted model) so a mode owner tests prompts and tools in seconds without the UI or other modes.
- `pnpm test` and CI: offline, with an injected `scriptedModelFn`. The app always injects the live Bedrock model function (`AnthropicBedrock`, Haiku 5.5).
- `pnpm test:live`: smoke script against the real model.
- One check per guard, shown failing with the guard disabled and passing with it on, using one shared harness: no question at turn end, two questions in one turn, a leaked key-claim string, a roadmap cycle, a poisoned slide chunk, a tool outside the mode.

## Decisions
- Own loop of roughly 100 lines on `AnthropicBedrock` (Haiku 5.5; Mantle is denied for the team), not `pi-agent-core`, the Claude Agent SDK or AgentCore (they add moving parts we do not need). Why: control per call and per tool.
- Static tool calling only; no terminal or sandbox. New visuals come as a validated JSON scene spec, not code.
- Mode stored on the session, not inferred (S53).
- Core schema (tables listed in architecture) frozen in Phase 0 with a `meta jsonb` escape hatch ([architecture](../../foundation/architecture/README.md)).

## Open questions
- **Verified on Haiku 5.5 via `bedrock-runtime`:** tool use and streaming with tools ([probe](../../phases/phase-0-foundation/README.md)). **Still unverified:** prompt caching, `z.toJSONSchema` output accepted, `eager_input_streaming`.
- **To pin before the skeleton:** one confidence scale (0–100 in roadmap, 1–5 in the practice spec); one struggle mechanism (`flag_struggle` from the model or a code-computed signal); a `sharedTools` allowlist on `ModeModule`; mode id spelling `teacher-roadmap`; contracts as `shared/core.ts`, `shared/roadmap.ts` and three `shared/modes/*.ts`.
- **Struggle trigger:** settled per mode in "Turn behaviour": visual, the model calls `roadmap_extend` with the code-computed struggle signal in its note; Socratic, its owner's path without extension.
- **`send_to_user`:** a workaround for missing prose on Claude thinking models; add only if prose goes missing on Haiku.
- **Context compaction:** only if sessions outgrow the context window; a four-section summary prompt would serve.
- **Prompt-injection screen** on uploaded documents (one small-model call per upload) would be one extra Haiku call per upload; not decided.
- Mode ids and tool names are proposals.
