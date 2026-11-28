# Core agent loop and tools

Owner: the collaborator (with Claude). Everything every mode builds on. Mode owners add tools and prompts in their own folder and never edit `server/agent/core/`. Settled: one cloud agent, steered by mode (S45), the LearnHarness way; Haiku 5.5 for every call (18:00, the only model the event account allows); real Bedrock in the app (S48, S53). Source analysis of LearnHarness: [`research-learnharness-agent.md`](../../discuss/research/research-learnharness-agent.md) (`path:line` cites below point into the LearnHarness repo).

## What stays identical to LearnHarness
- **Stateless per-turn rebuild.** Each HTTP turn loads the session from the database, builds the agent for the session's mode, runs one turn, persists the new messages and throws the agent away. The transcript is the agent state.
- **Static prompt per mode.** The system prompt is numbered markdown fragments (`prompts/NN-*.md`, sorted) joined with `\n\n---\n\n`, with no per-user templating. Keeping it byte-stable per `(mode, course type)` keeps the prompt-cache prefix valid. Session-specific facts (roadmap state, struggle signal) enter as messages, never inside the system prompt.
- **Terminal question tools.** A question tool call that validates ends the turn; the student's reply arrives on the next request as that call's `tool_result` (`answer` input). A validation error does not end the turn: it goes back to the model as an `is_error` result so it repairs the call in the same turn.
- **Distinct tool names per call shape and per mode** (`ask_check`, `ask_socratic`, `pose_exam_problem`). A shared name once made the model carry the wrong call shape across phases (LearnHarness `tools.ts:198-205`).
- **State enforced inside tools.** A tool rejects what the state forbids (a question for a node id not in the roadmap, a second active problem), and tool descriptions hold mechanics only; teaching doctrine lives in the prompts.

## What changes for us
| LearnHarness | Vitruvian |
|---|---|
| Kind chosen by code: a flag at creation plus a transcript fold (`probe_done`) | `mode` and `current_concept_id` stored on the `sessions` row; a switch adds a marker message such as `[MODE SWITCHED TO SOCRATIC — concept: <slug>]` |
| One local user | Multi-user `TurnContext {userId, role, courseId, lectureId, sessionId}`; tools are course-scoped and the teacher mode rejects students |
| In-memory one-turn-per-chat lock | Per-session lock (409 if a turn is running); a Postgres lock if we ever run more than one server |
| `read`, `ls`, `find`, `grep` over files | No filesystem tools; `read_material` searches uploaded document chunks |
| Job pipeline with sub-agents and wake-ups (~3k lines) | None; adaptation runs synchronously inside a tool call |
| No cap on the main loop | A cap on model calls per turn |
| Unanswered question stays dangling | On a mode switch a pending question gets a synthetic `{dismissed: true, reason: "mode_switch"}` result, so the Messages API never sees a `tool_use` without its result |

Proposed: drop the prober agent and `probe_done` handoff, and open the Socratic prompt with a short diagnosis instead (about 3 questions; open in [socratic](../socratic/README.md)).

## Modes and tools
Tool names are proposals from the architecture consultation, final in the skeleton PR. Each mode gets its tools from `ModeModule.tools(ctx)`; the loop returns an `is_error` result for any call outside the current mode's set.

| Mode | Owner | Tools (terminal tools marked *T*) |
|---|---|---|
| `teacher-roadmap` | the collaborator | `read_material`, `propose_roadmap` (validated DAG; publish is a UI button, not a tool) |
| `visual` | Gonzalo | shared tools, `show_visual` (validates the scene spec, errors go back to the model), `ask_check` *T* |
| `socratic` | Bart | shared tools, `ask_socratic` *T* (the model commits `correctAnswer` or a rubric before seeing the reply) |
| `practice` | Jaime | `pose_exam_problem` *T*, `conclude_problem`, `flag_struggle`; see the open practice spec |

**Shared tools** (`server/agent/shared/tools/`, the collaborator): `read_material` (course-scoped chunk search), `read_concept_note`, `upsert_concept_note`, `flag_struggle`, and `roadmap_extend` for the student overlay (see [roadmap](../roadmap/README.md)). `ask_check` is the one question contract, owned by core: `{type, nodeId, question, options, correctAnswer, explanation}`, the answer returns as `{correct, confidence, text}`.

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

## Code-side guards
Forced `tool_choice` (`any` or `tool`) returns 400 on Sonnet 5.5 and Opus 5.5 (verified against the claude-api skill) and is not relied on for Haiku either, so "always end with a question" is a validator in our loop. Settled (S53): at most one terminal tool per turn, narration before a question, the mode's tool allowlist, a cap on model calls per turn. Proposed (research-agent-harness §3.2): a text-only finish gets a steer and a retry at most twice, then a UI "Continue" button; a second question in one turn gets an error result; the roadmap changes only through validated tools (ids exist, no cycle, cap per node); a Socratic reply is checked against key-claim text.

`server/llm.ts` also carries four safeguards: `cache_control` on the last system block and last tool; `max_tokens` 2048 (the current file has 16000) and `effort: "low"` for interactive turns; a concurrency semaphore (`BEDROCK_CONCURRENCY`, default 4) with jittered backoff on 429; and a log line per call with mode, model, tokens in, cached, out and cost.

## Roadmap in two steps (S47)
1. **Lecturer-agreed roadmap:** the AI drafts a short high-level roadmap per lecture, the teacher edits and approves it, and it is the same for every student.
2. **Student overlay:** when the tutor and the code see a student cannot follow a concept, that student's roadmap gains neighbouring concepts; the approved base is never rewritten. Data, signals and validation: [roadmap](../roadmap/README.md).

## Testing
- `pnpm mode:repl <mode>`: a terminal REPL that runs one mode against live Bedrock (or a scripted model) so a mode owner tests prompts and tools in seconds without the UI or other modes.
- `pnpm test` and CI: offline, with an injected `scriptedModelFn` (LearnHarness's own pattern). The app always injects the live Bedrock model function (`AnthropicBedrock`, Haiku 5.5).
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
- **Cap per turn:** 6 model calls (consultation) or 12 (research). Not settled.
- **Struggle trigger:** the model calls `flag_struggle` and code runs an adapter (consultation), or code computes the signal from `answers` and the model calls `roadmap_extend` (LearnHarness port). Needs one choice; both appear above.
- **`send_to_user`:** a LearnHarness workaround for missing prose on Claude thinking models; add only if prose goes missing on Haiku.
- **Context compaction:** only if sessions outgrow the context window; the four-section summary prompt ports as is.
- **Guards marked "proposed"** above are not yet agreed.
- **Prompt-injection screen** on uploaded documents (one small-model call per upload) would be one extra Haiku call per upload; not decided.
- Mode ids and tool names are proposals.
