# LearnHarness agent: blueprint to reproduce

Source: `<learnharness repo>` (HEAD `5e403a3`, read-only). Read 2026-11-28. Every `path:line` is relative to that root; `[pi]` marks the engine library `node_modules/@earendil-works/pi-agent-core/dist/`. Verified against the code, starting from `learnharness-map.md` in this folder. "Not found" means I searched and it is absent. Port claims about Bedrock are marked unverified where I did not run them.

## 0. Premise check: "one agent" is half right

LearnHarness is not one agent with one prompt. It has **three agent kinds** (`prober`, `teacher`, `practice`; `src/agent/teacher-agent.ts:57`) that share **one transcript**, and a fourth, tool-less path for side questions. Each HTTP turn builds a fresh `Agent` for exactly one kind, runs it, saves the new messages and throws it away (`teacher-agent.ts:31-37`, `docs/architecture.md:23`). The record is the agent state.

What "steered by state" means in practice:

- **Only two things choose the kind**: a record flag (`ChatRecord.kind === "practice"`, set at creation) and a transcript fold (`hasProbeDone(messages)` selects teacher over prober). Both are code, at `src/server/chat-handler.ts:643` and `:734-784`.
- **Nothing finer than the kind changes the system prompt.** There is no templating: no learner name, goal, plan or state is interpolated (`src/agent/prompt-segments.ts:105-125` reads files verbatim). The plan-vs-teach distinction, predict-vs-check, which node is current, are all driven by the transcript, by tool schemas and by tool-side validation, never by a different prompt.
- So "literally the same" means: a `buildAgent(kind)` factory per turn, a derived-from-transcript seam, fixed prompt per kind, and behaviour carried by tools plus transcript. It does not mean a dynamic prompt assembler.

This also answers the design question for us: the closest copy is one loop with a per-turn `resolveAgent(session)` that returns `{prompt, tools, stop rules}`. The doc calls that a "mode module".

---

## 1. Lifecycle and states

### 1.1 Creation and opening

- The new-session UI calls `POST /api/chats {title, kind?, graphContext?}` (`components/start-session.ts:80-89`). `title` is the learner's first message text. `createChat(titleFromPrompt(title), kind)` stores `kind` only when it is `"practice"` (`app/api/chats/route.ts:120-121`). The session's model is stamped from settings (`route.ts:129-135`).
- Practice picks from the knowledge graph ride the creation as message[0], a `graph-context` marker (`route.ts:155-162`, `src/core/native-messages.ts:322-351`). Text starts `[Session context] — picked from the learner's knowledge map…`, then lists `[id] name: statement` and the chains among them.
- The opening prompt is **the learner's own first message**, not a code-written one. The text is stashed in `sessionStorage` (`components/opening-prompt.ts:17`, `start-session.ts:90`), the page navigates to `/chat/<id>`, and `chat.tsx:823-872` (`deliverOpeningPrompt`) sends it as `{type:"text", text}` through `POST /api/chat` (`app/api/chat/route.ts` forwards to `handleChatRequest`, `chat-handler.ts:184`). No system-written first turn exists; the prober's first move comes from its prompt (`prompts/prober/10-probe-doctrine.md:11-13`, "Make the goal concrete").
- Input types the server accepts (`src/core/input-events.ts:222-297`): `text`, `answer`, `continue`, `retry`, `retry-question`, `thinking` (practice), `next` (practice), `steers` (code-originated), plus plugin inputs (ignore).

### 1.2 The states and what moves between them

| State | Agent built | Stored where | What enters it | What leaves it |
|---|---|---|---|---|
| probe | `createProberAgent` (`teacher-agent.ts:338`) | derived: no successful `probe_done` in the transcript | session creation (`kind` absent) | a **tool call**: `probe_done` with a clean result |
| plan | `createTeacherAgent` (`:348`) | derived (`src/core/phases.ts:155-157`) | the handoff turn after `probe_done` (code wake) | first `quiz`/`explain` call carrying a `nodeId` (`phases.ts:159-174`) |
| teach | `createTeacherAgent`, same prompt and tools as plan | derived (same fold) | above | none (terminal) |
| practice | `createPracticeAgent` (`:401`) | `ChatRecord.kind = "practice"` (`src/core/contracts/chat.ts:16-33`) | creation | none (terminal) |
| side chat | not an agent turn: one tool-less streamed call (`src/agent/side-chat.ts:111`, `tools: []`) | `ChatRecord.sideChats` | user selects text or asks | folded into the next main request as `side-question` markers |

**Where state lives.** One JSON file per session, `chats/<id>.json`, type `ChatRecord` (`src/core/contracts/chat.ts:24-60`): `messages`, `kind`, `tree` (plan), `turns` (usage), `settings`, `sideChats`. There is no state-machine field. `Phase3 = "probe"|"plan"|"teach"` (`phases.ts:19`) is computed by folding the transcript (`phaseAt3Lh`, `phases.ts:148-179`) and only feeds UI dividers and the session list.

### 1.3 The probe to plan handoff, step by step

1. The prober calls `probe_done` (`src/agent/tools/probe.ts:49-98`). The execute refuses (returns `ok:false` plus an error the model reads) while a question is unanswered (`probe.ts:69-76`) or when already concluded (`:77-79`).
2. On success it calls `ctx.deliver(buildProbeHandoffSteer(chatId))` (`probe.ts:81`), and returns the fixed `PROBE_DONE_ACK_TEXT` (`:92-95`, text at `src/core/contracts/probe.ts:93`). The assessment lives only in the call arguments.
3. `deliverJobResult` queues the steer and pumps (`src/server/jobs.ts:229-233`). A `probe-handoff` steer **never rides the live run** (`jobs.ts:272`, `:531-546`); the pump waits for the prober's turn to end (`waitForIdle`, `:542,550`).
4. The pump fires one server-side turn `{type:"steers"}` (`jobs.ts:597`, which re-enters `handleChatInput`). The marker `steer_probe_<chatId>` (`native-messages.ts:270-280`) is appended as a user-role message whose text is `HANDOFF_TEXT` (`contracts/chat.ts:230-235`: "plan the full teaching arc… Take your time here and really think this through… call plan_init and present the plan; I'll accept it or ask for changes").
5. In that turn `hasProbeDone(agentMessages)` is true (`chat-handler.ts:643`, `native-messages.ts:921-923`), so `createTeacherAgent` is built (`chat-handler.ts:761`). If the wake is lost, the next learner message builds the teacher anyway because the transcript is the source of truth (`docs/archive/probe-teach-split.md:~55`).
6. `probeDoneResultIds` (`native-messages.ts:~905-919`) requires: a call in a non-errored, non-aborted assistant message, a matching `toolResult` by call id and tool name, not `isError`, and not `details.ok === false`.

### 1.4 Plan to teach to done

- The teacher agent is the same object type across plan and teach. `plan_init` presents the map; the prompt says "Presenting ends your turn… Ask him to confirm" (`prompts/teacher/10-planning.md:44`). The learner's acceptance is just his next message. `docs/architecture.md` says so explicitly: "Waiting for the learner's natural reply to the plan is prompt doctrine, not an acceptance transaction."
- Display phase flips to teach at the first tagged quiz **call** (not its answer; `phases.ts:66-69`). Nothing changes in the prompt or tool set.
- There is no "done" state: nodes are never marked finished (`10-planning.md:33`, `src/agent/tools/plan.ts:131-139`). A session ends when the learner stops.
- Practice: the pose/conclude gate is a turn-scoped closure `PracticeGate.problemActive` seeded from the record (`src/agent/tools/practice.ts:60-69`); the pause between problems is prompt law plus the `next` input (`input-events.ts`, case `"next"`, requires `kind === "practice"` and no active problem).

---

## 2. Prompt composition per state

### 2.1 Mechanism

`composeInstructions(kind, switches)` (`teacher-agent.ts:87-94`) takes `effectivePromptSegments` (`src/agent/prompt-segments.ts:105-125`), picks override text if the user's switch is on and the file exists, trims, drops empties, joins with `\n\n---\n\n`. Source discovery is `listSourceSegments` (`prompt-segments.ts:67-97`): only files matching `^\d+-[\w.-]+\.md$` (`src/core/prompt-segments.ts`, `FRAGMENT_RE`) are read, sorted by filename. Result is cached per kind at module load (`teacher-agent.ts:100-104`) unless override switches are passed, in which case it is rebuilt per turn (`:214-216`). The text is handed to the engine as `initialState.systemPrompt` (`:247-248`) on every turn.

### 2.2 Exact concatenation order

| Kind | Segments in order |
|---|---|
| prober | `src/agent/system-prompt.md` (11 lines); `prompts/prober/10-probe-doctrine.md` (39); then all of `prompts/shared/`: `10-voice`, `15-accuracy`, `16-mental-model`, `20-question-tools`, `25-confidence`, `30-learner-files`, `35-side-conversations`, `40-formatting` |
| teacher | `system-prompt.md`; `prompts/teacher/`: `05-method`, `10-planning`, `20-teaching`, `28-predictions`, `30-question-principles`, `40-jobs`, `50-demos`, `55-images`; then the same 8 shared fragments |
| practice | no base; `prompts/practice/00-base.md` (33), `10-doctrine.md` (141); then only shared `10-voice`, `15-accuracy`, `16-mental-model`, `35-side-conversations`, `40-formatting` (allowlist `prompt-segments.ts:43`, applied `:87-91`) |
| side chat | `prompts/side-chat/00-base.md`, shared voice/accuracy/formatting, `90-style.md`; composed in `src/agent/side-chat.ts:44`, not by the loader |

Rule: the agent's job and method lead, mechanics trail as a shared appendix (`teacher-agent.ts:42-48`, "2026-09-27 reorder"). Composed sizes (overview, my wc): prober about 15 KB, teacher about 40 KB, practice about 26 KB.

Appended after composition, conditionally: `SEND_TO_USER_DELIVERY_RULE` for teacher plus Claude-family model (`teacher-agent.ts:212-217`, `src/agent/narration-guard.ts:14-20,39-41`); plugin `instructions` (`teacher-agent.ts:236-238`, drop for us).

### 2.3 What is stable and what is dynamic

The system prompt is static per kind. Everything session-specific enters through the transcript, which is also what keeps the prompt prefix cache-friendly:

| Dynamic context | How it gets in | Cite |
|---|---|---|
| Probe result (the learner assessment) | arguments of the `probe_done` call stay in history; the result text is a fixed ack ("context diet") | `tools/probe.ts:88-95` |
| Handoff cue | user-role marker with `HANDOFF_TEXT` | `native-messages.ts:270-280` |
| The plan | the `plan_init` call stays in history; its result is only `{ok, nodeIds, reminder}` ("These are the plan's node ids — the only valid nodeId values…"); full tree goes to `details` (UI/record only) | `tools/plan.ts:113-114,194-200` |
| Learner answers | the answer is the **tool result of the question call**, JSON `{kind, answers, text, correct, confidence, thinking, thinkingWhileReading, dontKnow, dismissed}` | `native-messages.ts:249-266`, `question-core.ts:783-815` |
| Practice picks | a `graph-context` marker at message[0] | `native-messages.ts:322-351` |
| Practice submissions | `practice-thinking` markers labelled "Your thinking"; `next` marker with `NEXT_PROBLEM_TEXT` | `contracts/chat.ts:247-273` |
| Background results | `subagent-steer` markers with text built by `steerText` | `src/core/contracts/jobs.ts:372-425` |
| Side-chat exchanges | `side-question` markers, appended before each internal model call via `prepareNextTurnWithContext` | `teacher-agent.ts:288-291`, `chat-handler.ts` `contextUpdates` |
| Compaction | one user message `COMPACTED_HISTORY_HEADER` + summary replaces the cut span | `native-messages.ts:653-690` |
| Learner files | not injected: the agent reads them itself with read/ls/find/grep | `prompts/shared/30-learner-files.md` |

Markers are `role:"custom"` records flattened to **user-role** messages at the wire by `toLlmMessages` (`native-messages.ts:653-760`). UI-only markers (`plan-block`, `problem-dismissed`) are dropped there. Dangling tool calls from completed assistant messages get a synthetic `INTERRUPTED_TEXT` result (`:58`, repair at the end of the function) so the provider shape stays valid.

### 2.4 Where state steering actually happens (the interesting part)

Because the prompt is fixed, state is enforced in **tool validation and result text**:

- `quiz`/`explain` reject any `nodeId` not in the live tree, and with no tree say "No plan map exists yet — call plan_init before posing quizzes" (`src/agent/tools.ts:355-367`). The tree is read fresh per call from the record, so a mid-turn rewrite is honored (`tools.ts:369-375`).
- Prober vs teacher question tools have **different names** (`probe`/`recall` vs `quiz`/`explain`) because a shared name made the model carry the probe call shape into teaching and drop `nodeId` (`tools.ts:198-205`, "tools_fails_2 incident").
- `probe_done` and `conclude` and `problem` carry gates (`probe.ts:69-79`, `practice.ts:124-132,184-188`).

---

## 3. Tool inventory

Conventions: all tools are `AgentTool`s with TypeBox schemas, wrapped by `healToolRecord` (`src/agent/tools/heal.ts`; rewrites JSON-encoded strings back into arrays before validation, e.g. `options` as a string, `tools.ts:68-78`). Server-run tools go through `serverExecute` (30 s timeout plus abort guard, `src/agent/tool-execute.ts:254,404-420`). An authoring failure returns an `isError` result with the problem list and the model retries in the same turn (`tool-execute.ts:325-339`). "Ends turn" = result has `terminate: true` (`tool-execute.ts:430-441`) and/or the stopper hook (`teacher-agent.ts:182-202`).

### 3.1 Main-agent tools

| Tool | Input fields | Handler and side effects | In states | Ends turn |
|---|---|---|---|---|
| `probe` | `question`, `options[{label, value?}]` (min 2), `multiSelect?`, `explanation`, `correctAnswer` (string or string[], value not position), `details?` (`question-core.ts:160-205`, tool `tools.ts:206-218`) | `quizInputProblems` cross-field check, then returns the placeholder. No DB write. Learner answer returns later as this call's result (client-graded). Option objects deliberately have no `description` field (`question-core.ts:36-39`) because the model used it to leak the answer | probe | yes |
| `recall` | `question`, `correctAnswer` (the committed full answer), `details?` (`question-core.ts:305-325`, `tools.ts:250-262`) | same; free-text answer, graded by the model against the commitment (`tools.ts:182-196`) | probe, only if `explain` mechanic armed (`tools.ts:423-425`) | yes |
| `quiz` | `type` (`predict`/`check`), `nodeId`, then probe fields (`question-core.ts:258-277`; required pair first on purpose, `:249-257`) | like `probe`, plus nodeId check against `record.tree` (`tools.ts:376-392`). Description ends with a full JSON example (`tools.ts:121-175`) | plan, teach | yes |
| `explain` | `type`, `nodeId`, `question`, `correctAnswer`, `details?` (`question-core.ts:328-`, `tools.ts:222-240`) | free-recall twin of `quiz` | plan, teach (mechanic) | yes |
| `ask_user_question` | `question`, `details?`, `options?[{label, value?, description?}]`, `multiSelect?` (`question-core.ts:369-391`, `tools.ts:80-96`) | ungraded; options optional (free text allowed) | probe, teach (also off-map checks) | yes |
| `probe_done` | `assessment{strands[{strand, assessment}] (min 1), summary?}` (`contracts/probe.ts`) | refusal gates, queues the handoff steer (see 1.3) | probe | no (prompt: say closing sentence, end) |
| `plan_init` | `mermaid` (a `graph TD` block; slugs `a-z0-9-_`; `-->` = prerequisite) (`tools/plan.ts:151-159`) | `parseMermaidPlan` (`tools/mermaid-plan.ts:77`) then `createTree` (validates unique ids, endpoints, no self loop, no duplicate edge, no cycle; `src/core/plan-tree.ts`) then `chatStore.saveTree` (`plan.ts:189`). Success text is `{ok, nodeIds, reminder}`; errors list every parse problem. At persist, a `plan-block` snapshot marker is appended once per successful call (`src/server/turn-service.ts:59-92`, `src/core/plan-blocks.ts`) | teacher only | no (prompt: presenting ends turn) |
| `research` | `question`, `context?` (`tools/jobs.ts:34-43`) | creates a job record, spawns the sub-agent, returns an immediate ack (`jobs.ts:83-94`) | all three kinds (practice and prober too) | no (fire-and-forget; the brief arrives later as a steer) |
| `pdf` | `path`, `question` (`jobs.ts:70-77`) | resolves the path under the file-access policy, spawns pdf reader | prober, teacher, practice | no |
| `demo` | `title`, `brief` (`jobs.ts:45-52`) | spawns demo builder | teacher only | no |
| `visual` | `brief`, `image?` (`jobs.ts:54-68`) | checks the image path, spawns visual maker | teacher only | no |
| `show_image` | `path`, `caption?` (`tools/show-image.ts:19-22`) | loads the learner's image, saves a snapshot in the record, returns one text line | teacher only | no |
| `read` | `path`, `offset?`, `limit?` | read-only, home-anchored, sensitive-path guard (`tools/fs-shared.ts`, `file-access.ts`); images returned as image content | all | no |
| `ls` / `find` / `grep` | `ls{path?, limit?}`; `find{pattern, path?, limit?}`; `grep{pattern, path?, glob?, ignoreCase?, literal?, context?, limit?}` | read-only | all | no |
| `list_sessions` / `list_propositions` | `{}` / `{session}` (`tools/graph.ts:34-45`) | read the knowledge graph (names only) | prober, practice, only if the graph gate is open | no |
| `send_to_user` | `message` (`tools/send-to-user.ts:24-30`) | output channel, added only for Claude-family models in prober/teacher (`send-to-user.ts:10-12,16-22`), with a guard that blocks a question posed without delivered prose (`narration-guard.ts:39-61`, max 2 blocks) | prober, teacher | no |
| `problem` | `statement`, `mode` (`recall`/`discrimination`/`composition`), `target?` (proposition ids), `modelSolution` (`core/practice-problems.ts:4-25`) | gate: refuse if one is active (`practice.ts:123-132`); `prepareArguments` normalizes names to ids (`:91-115`). The commitment rides the call arguments, hidden from the UI | practice | yes (`problemResult`, `tool-execute.ts:448-459`; result persists, unlike question placeholders) |
| `conclude` | `outcome` (`solved`/`solvedWithHints`/`movedOn`/`surrendered`/`dismissed`), `verdict`, `rung` (R0-R5 or null), `missClass` (`cue`/`discrimination`/`execution`/`careless`/`structural` or null), `retest` (`practice.ts:136-166`) | gate: needs an active problem (`:183-189`); returns `CONCLUDE_ACK_TEXT` (the UI then reveals `modelSolution`) | practice | no (prompt law: end turn after closing words, `contracts/chat.ts:256`) |

Registry per kind: prober `tools.ts:288-349` (`probe_done` is re-added after the toggle filter so it can never be removed, `:292-294,347`); teacher `tools.ts:435-470`; practice `practice.ts:194-218`. User toggles can drop only `research/demo/visual/pdf`; the quiz mechanic is switched by `explain: true` (`src/core/pending.ts:87-94`, `tools.ts:423-433`).

### 3.2 Category check against your list

- **Question/quiz tools**: `probe`, `recall`, `quiz`, `explain`, `ask_user_question`. **Confidence**: not a tool; the learner's confidence slider value travels inside the answer result (`confidence` 0-100, `question-core.ts:~800`), read via prompt `shared/25-confidence.md`. **Plan tools**: `plan_init` only; the mutation tools were removed on purpose (`plan.ts:141-143`).
- **Demo/visual builders**: `demo`, `visual` (sub-agents, section 4). **File/PDF reading**: `read/ls/find/grep` direct, `pdf` via sub-agent. **Research**: `research`. **Notes import and graph extraction**: not tools; extraction is a post-turn pipeline (4.5) and notes import is an HTTP route (`app/api/graph/import/route.ts`).
- **Notes tool**: not found. No agent tool writes notes or mastery; the closest are `probe_done.assessment` and `conclude.verdict/missClass`.

---

## 4. Sub-agents

All run through one helper, `runSubagent` (`src/agent/subagents/pi-run.ts:72-188`): a fresh `Agent`, own system prompt, own tool list, `maxTurns` enforced in `finishTurn` (`:107-114`), returns `{newMessages, text}`; the last assistant text is the deliverable. Dispatched ones (`research/demo/visual/pdf`) are queued by `createJobRunner` (`subagents/runner.ts`, kind to role table at `:117-122`), engine per role from settings, global worker-request gate (default 8 concurrent, `docs/architecture.md` "Shared worker-request admission").

How the main agent invokes them: the job tool's execute only creates a `JobRecord` and calls `spawn`, then returns an ack (`tools/jobs.ts:83-94`, ack texts `:96-107` say "fire-and-forget: continue your turn"). On completion the runner builds a `subagent-steer` marker (`contracts/jobs.ts:407-425`; texts `:372-400`, failures say "fall back to prose") and hands it to `deliverJobResult`, which steers the live run at the next turn boundary (`jobs.ts:266-292`, `steeringMode:"all"`, `teacher-agent.ts:280`) or wakes an idle session (`jobs.ts:597`). Aborts and delivery failures produce `subagent-abort` steers so the teacher always learns the outcome (`contracts/jobs.ts:430-469`).

| Sub-agent | Prompt | Tools | Limit | Returns |
|---|---|---|---|---|
| researcher (`subagents/researcher.ts:19-111`) | specialist brief: 2-4 facets, search then fetch 2-3 sources, keep/drop sources, final message = whole deliverable in a fixed `Summary/Findings/Sources/Gaps` format | `web_search`, `web_fetch` (+ `web_fetch_pdf`, `pdf_info`, `pdf_extract`, `pdf_search` when a temp dir is given) | `maxTurns` 12 (`:99`) | markdown brief |
| demo builder (`demo-builder.ts:49-82`) | single-file HTML, sandboxed iframe, "never deliver untested" | `write_demo{html}`, `run_demo{probe?}` (headless Chromium ~2 s, reports console and page errors, failed requests) | 24 (`:~215`); the code re-runs verification itself before delivery (`:~225-245`) | `DemoResult{title, html, tested, notes}`; `html:""` = failure |
| visual maker (`visual-maker.ts:71-135`) | "verify by looking": render, inspect the PNG, iterate; image mode annotates the learner's picture | `write_svg{svg}`, `edit_svg{old_text,new_text}`, `render_svg{}`; own loop, image fed back (`:~200-250`) | `maxIterations` 8 | `VisualResult{svg, notes}` |
| pdf reader (`pdf-reader.ts:30-60`) | triage first, size-based strategy, render math-heavy pages, cite `(p. N)` | `pdf_info`, `pdf_extract`, `pdf_render`, `pdf_search` (`:90-125`) | `MAX_ITERATIONS` (`:171`; value not read) | brief with page citations |
| graph extractor (`extraction.ts:436-453`, `:496-552`) | derive core ideas plus reasoning chains from teacher prose | one tool `submit_findings` through `runSubmitAgent` | default 4 (`submit-agent.ts:114`), stops after a clean submit (`:~129`) | propositions + chains; code validates (`validateSessionAnchors`) |
| identity auditor (`extraction.ts:559-612`) | match findings to existing records | `find_candidates`, `list_sessions`, `list_propositions`, `submit_review` | 16 (`:610`) | `links` only; a deterministic merger writes the graph |
| compaction summarizer (`src/server/compaction.ts:74-86`) | 4 fixed sections: learner's understanding, teaching arc, plan tree verbatim, current moment (`src/core/compaction.ts:396-429`) | none | 1 turn | summary text replacing the cut span |
| side-chat helper (`src/agent/side-chat.ts:81-135`) | brief; open checks and active problems have answer keys hidden (`docs/architecture.md` "Side questions") | none | one streamed call | text |

Extraction is triggered after a turn settles when uncovered transcript tokens reach a budget, never for practice (`turn-service.ts:109-125`, `chat-handler.ts:889-891`).

---

## 5. The loop

### 5.1 Engine

[pi] `Agent` class. Per HTTP turn (`chat-handler.ts:214` `handleChatInput`):

1. Validate input; model-and-key gates return 503 envelopes (`:288-308`); wait for or run compaction when over threshold (`:386-433`, default `thresholdTokens` 150000, `src/core/settings.ts:554`).
2. Append the input write-ahead and save (`:605`, `saveMessages(merged)`); one turn per chat, a second request gets 409 (`beginTurn`, `:562-565`, `src/server/turn-liveness.ts:59-67`). A sibling question left unanswered defers the wake: the answer is saved, no inference (`:548-558`).
3. Build the kind's agent from the record: `teaching = hasProbeDone(...)` (`:643`), then the three-way constructor (`:734-784`). Tool toggles and prompt switches ride in (`:720,727`).
4. `registerLiveAgent` then `runPiTurn` (`:809,815`), which drives `agent.continue()` (`src/server/pi/ui-stream.ts:130+`, loop at `:~255-285`) as a background object. The POST returns `{ok:true}` and the learner attaches to `GET /api/chats/:id/stream` (SSE replay plus live; update events coalesced to 100 ms, `ui-stream.ts:~165-195`). A browser disconnect does not abort; an explicit abort route does.
5. On `agent_end`, `onFinish` runs (`chat-handler.ts:860`): `persistTurn` stamps ids, drops question placeholders, adds plan-block markers (`turn-service.ts:59-92`), appends a usage record, maybe triggers extraction, applies parked dismissals, releases liveness, settles steers, kicks compaction if over threshold (`:926`).

### 5.2 The loop itself ([pi] `agent-loop.js:82-211`)

```
pending = steering messages
loop:
  inject prepared + pending messages (steering, side-question markers)
  prepareRequest hook (admission, context validation)
  stream one assistant response
  if stopReason in {error, aborted}: finishTurn; agent_end; return          // :148-161
  run tool calls (sequential if any tool is marked sequential; question tools are)  // :374
  hasMoreToolCalls = !(every finalized result has terminate:true)           // :168-172, :472
  finishTurn(turn) -> {action:"end"} stops before the steering poll          // :184
  pending = steering poll; follow-ups; else exit
```

No max step count on the main agent: "maxTurns is gone (owner ruling 2026-09-25)" (`teacher-agent.ts:178-180`). Sub-agents all have caps (section 4).

### 5.3 Ending the turn when a question is posed

Two layers, both needed:

- Tool level: the question tool returns `questionResult()` with `terminate:true` (`tool-execute.ts:430-441`), so a batch of only question calls ends natively.
- Hook level: `finishTurn` ends the run if **any** question or problem call in the batch resolved cleanly (`makeQuestionStopper`, `teacher-agent.ts:182-202`, wired `:272`). This covers a mixed batch (question plus other calls). A failed (error) pose does not stop, so the model retries.
- The placeholder result is **not persisted**: the record ends at the unanswered call (`turn-service.ts:~75-82`). The learner's answer later arrives as the real `toolResult` for that call id (`input-events.ts` case `"answer"` requires a dangling question call, `native-messages.ts:249-266`). This matches the Anthropic Messages shape: tool_use, then a user message with the tool_result.

### 5.4 Errors, retries, compaction

- Provider/stream error: the run ends with `stopReason:"error"`, partial output is persisted, UI shows an error banner (`ui-stream.ts` `onError`, `chat-handler.ts:~823-835`; message masked to "An error occurred." for BYOK). Retry is **explicit**: input `retry` rebuilds context without the failed tail (`input-events.ts:424` `retryDrops`; `docs/architecture.md` "Provider-response retry is explicit"). No automatic retry or backoff in the main loop (only the wake pipeline retries 409s, `jobs.ts:~606-614`).
- Tool errors never throw into the loop: invalid input, timeout and abort become `isError` results the model sees (`tool-execute.ts:263-339`).
- Truncated output (`stopReason:"length"`) fails every tool call in that message rather than executing truncated arguments (`agent-loop.js:168-170`).
- Compaction: only between turns (gate at turn start, plus a post-settle kick). The summarizer is the session's own model, zero tools (`server/compaction.ts:74-86`); `toLlmMessages` then renders header+summary in place of everything before the cut (`native-messages.ts:653-690`). Full transcript stays on disk.
- Tool-call id collisions across responses (DeepSeek) are remapped (`ToolCallIdUniquifier`); irrelevant for Claude.

---

## 6. The plan / roadmap model

- **Shape**: `PlanTree {nodes:[{id slug, title, summary?}], edges:[{from, to}], version}`; `from` is a prerequisite of `to` (`src/core/contracts/plan.ts`, per `learnharness-map.md` section 4). Structure only; no progress fields.
- **Authoring**: the teacher writes the whole map once as mermaid via `plan_init` (`tools/plan.ts:151-208`), after reasoning (prompt: "Planning — think hard here", `10-planning.md:1-13`, and `HANDOFF_TEXT`). Parse errors list every problem; `createTree` validates a DAG. Prompt rules for content: minimal tree, stress-test the roots, "map not syllabus" (`10-planning.md:15-25,42`). Size guidance conflicts: the tool description says "5–15 nodes … compress" (`plan.ts:171`) while the prompt says "No size ceiling" (`10-planning.md:23`).
- **Presentation**: `plan_init` is itself the presentation; a `plan-block` snapshot marker is spliced into the chat at persist (`plan-blocks.ts`, `turn-service.ts:84-92`); the persistent DAG window reads the latest `plan_init` result's `details.tree`.
- **How teaching walks it**: the code never walks it. The teacher chooses a node and tags every `quiz`/`explain` with `nodeId` and `type` (`10-planning.md:33`). `derivePlanStatusesLh` (`contracts/plan.ts:135-155`) folds the call order: `current` = latest tagged node, `visited` = earlier distinct runs; consecutive tags on one node collapse; unknown ids are ignored. A tag is "a position, not a verdict". The answer's correctness feeds nothing in the plan.
- **Does it change during teaching? Yes, by design, and this is the closest thing to your "student-dependent roadmap".** Prompt section "The map moves with him" (`10-planning.md:27-31`): the map is a hypothesis; thinking-field data outranks the plan; re-call `plan_init` to add a missing foundation, prune what he holds, or detour; "a map that can't change is a wrong map"; repairs go one reasoning step at a time, never a wall of text. The re-call **replaces the tree wholesale**; slugs stay permanent; there are no add/update/remove node tools (`plan.ts:141-143`; the tool `description` says "re-call whenever the map is wrong"). Later `nodeId`s validate against the live tree (`tools.ts:355-375`).
- **Not enforced in code** (verified): that a check follows every step, that a miss triggers repair, that a rewrite happens when the learner struggles, or any struggle counter. The "check after every step" rule is prompt only (`learnharness-map.md` section 3.3; I found no validator or counter either). The code only guarantees: a clean question ends the turn, `nodeId` exists, the tree is a DAG.

---

## 7. Port blueprint

### 7.1 What to reproduce, in one paragraph

One `runTurn(sessionId, input)` in `server/`. It loads the session from the DB, appends the input write-ahead, calls `resolveAgent(session)` (code, from a stored `mode` plus a derived phase) to get `{systemPrompt, tools}`, runs our own Claude loop on Bedrock until the model stops or a tool ends the turn, then persists. Prompt per mode is static fragments joined once; all per-student state enters as transcript messages and tool results, never as interpolated prompt text. Mode-specific behaviour lives in a `ModeModule` each teammate owns. The core never branches on mode.

### 7.2 Mapping: LearnHarness to our product

**States**

| LH state | Our counterpart | Verdict |
|---|---|---|
| prober + `probe_done` seam | optional diagnostic opening of a pre-lecture session | adapt: fold 2-3 binary-search questions into the Socratic prompt; drop the separate agent and the handoff wake for the hackathon. If needed later, keep the seam as a tool call plus transcript fold |
| teacher: plan phase | **teacher roadmap chat** (AI plus lecturer agree a simple high-level roadmap per lecture) | adapt: same `plan_init` idea (whole-map write, validated DAG), but approval is a **UI button** the lecturer presses (code writes `published`), not "natural reply" (LH leaves acceptance to prompt doctrine) |
| teacher: teach phase | **student pre-lecture**, two modes: Socratic and visual | adapt: two `ModeModule`s over the same session, switched by an explicit student choice stored on the session (code decides, as in our `CLAUDE.md`) |
| practice agent | **practice on past exams** | adapt: keep the pose/conclude gate and the "commit solution before posing" idea; the problem comes from an authored exam bank, so the model does not invent it |
| side chat | not needed for the MVP | drop (a tool-less one-shot call; revisit only if time) |
| kind flag at creation | `session.mode` plus `session.lectureId` | keep (the idea) |
| phase derived from transcript | derive `roadmap position` and `diagnosis done` the same way | keep |

**Prompt fragments**

| LH fragment | Verdict | Note |
|---|---|---|
| `system-prompt.md` (goal: understanding, measure then plan then teach) | adapt | one short shared base, rewritten for lectures; keep "absorb all logistics" |
| `prober/10-probe-doctrine.md` | adapt | becomes a short "opening" section of the Socratic mode |
| `teacher/05-method.md` (unconditional truths first, discoverability) | adapt | basis of Socratic and visual doctrine |
| `teacher/10-planning.md` | adapt | roadmap-chat mode (lecturer); the "map moves with him" section becomes the student-adaptation fragment |
| `teacher/20-teaching.md`, `28-predictions.md` | adapt | Socratic mode: predict, teach, check cycle; drop collapse/reveal law (UI-specific) |
| `teacher/30-question-principles.md`, `shared/20-question-tools.md`, `shared/25-confidence.md`, `shared/16-mental-model.md` | keep | shared fragments: reusable almost verbatim, strip the thinking-field wording if we have no such field |
| `shared/10-voice.md`, `15-accuracy.md`, `40-formatting.md` | keep | edit to our UI (LaTeX/markdown rules) |
| `teacher/40-jobs.md`, `50-demos.md`, `55-images.md`, `shared/30-learner-files.md`, `35-side-conversations.md` | drop | no jobs, no learner files, no side chat |
| `practice/00-base.md`, `10-doctrine.md` | adapt | practice mode: hint ladder R0-R5 and miss classes are the valuable part; strip the graph targeting |

**Tools**

| LH tool | Verdict | Port |
|---|---|---|
| `quiz`/`explain` (+ `type`, `nodeId`, confidence in the answer) | adapt, **shared** | one `ask_check` tool in `core`-owned `shared/tools`: `{type, nodeId, question, options, correctAnswer, explanation}`; ends turn; answer returns as tool_result with `{correct, confidence, text}` |
| `probe`/`recall` (distinct names for the early phase) | drop, but keep the **rule**: if a mode uses a different call shape, give it a different tool name |
| `ask_user_question` | keep (ungraded fork, e.g. "which mode") | |
| `probe_done` | drop for the MVP | |
| `plan_init` | adapt | JSON `roadmap_publish`/`roadmap_propose` for the lecturer mode; for students an **additive** `roadmap_extend` (7.5) |
| `research`, `pdf`, `demo`, `visual`, `show_image`, `read/ls/find/grep`, `list_*`, `send_to_user` | drop | no files, no async jobs; `send_to_user` is a model-specific workaround for Claude thinking-summary behaviour (`send-to-user.ts:10-12`), unverified for Bedrock Mantle, add only if prose goes missing |
| `problem`/`conclude` | adapt | practice mode: `pose_exam_problem{itemId, mode?}` (statement and solution come from the bank; solution hidden until conclude) and `conclude_problem{outcome, verdict, rung, missClass, retest}`; keep the one-active-problem gate |
| (none) | **new** | `show_scene{scene}` in visual mode: zod-validated JSON scene spec, errors returned to the model; `roadmap_extend`; `get_roadmap` (read-only) if state is not injected |

**Sub-agents**

| LH sub-agent | Verdict |
|---|---|
| researcher, pdf reader, demo builder, extractor, auditor, side-chat helper, job runner and steer wake pipeline | drop (about 3k lines of infrastructure for async work we do not need) |
| visual maker (render, look, iterate) | replace: the main agent emits the scene spec directly through `show_scene`; the "verify" step is schema validation plus a deterministic component check, returned as a tool error. Add a synchronous scene-builder call inside the tool only if scenes prove too long for the main turn |
| compaction summarizer | adapt, later: only if sessions exceed context; the 4-section prompt (`core/compaction.ts:396-429`) ports as is |

### 7.3 Module layout

```
server/agent/
  core/                     # owner: whoever integrates (A/C); teammates do not edit
    contracts.ts            # ModeModule, ToolDef, ToolOutcome, TurnCtx, Transcript types
    run-turn.ts             # load session, write-ahead input, resolveAgent, loop, persist, usage
    resolve.ts              # resolveAgent(session) -> AgentSpec; the only place that reads session.mode
    loop.ts                 # Bedrock tool loop (7.6)
    compose.ts              # joins prompt fragments with "\n\n---\n\n"; mode fragments + allowlisted shared
    registry.ts             # zod -> input_schema, validate, heal, error-back, timeout
    transcript.ts           # DB rows <-> Anthropic messages; marker flattening; interrupted-call repair
    stream.ts               # SSE events to the UI
    locks.ts                # one running turn per session (409)
  shared/
    prompts/                # 10-voice.md 15-accuracy.md 16-mental-model.md 25-confidence.md 40-formatting.md
    tools/                  # ask_check.ts (question contract), roadmap read/extend helpers
    roadmap/                # tree validation (DAG), derive status, struggle signals (7.5)
  modes/
    index.ts                # MODES: Record<ModeId, ModeModule>  (one line per mode)
    teacher-roadmap/        # index.ts  prompts/NN-*.md  tools/
    prelecture-socratic/    # index.ts  prompts/NN-*.md  tools/
    prelecture-visual/      # index.ts  prompts/NN-*.md  tools/show_scene.ts  scene-schema.ts
    practice/               # index.ts  prompts/NN-*.md  tools/
```

Fit with `CLAUDE.md` ownership: `server/` is C's, `src/types/contracts.ts` and `package.json` are A's. The scene schema and the question/answer result contract must be shared with the UI, so they belong in `src/types/contracts.ts` (ask A); everything else is new files under `server/agent/`.

Interface a mode module exports:

```ts
export interface ModeModule {
  id: ModeId;
  /** ordered fragments (numeric-prefix files, sorted like LH); core appends the allowlisted shared ones */
  prompts: readonly string[];
  shared: readonly SharedFragmentId[];
  /** built per turn; closes over db, session, student; names unique across modes */
  tools(ctx: TurnCtx): ToolDef<any>[];
  /** optional, pure: derive mode state from transcript + DB rows */
  derive?(t: Transcript, ctx: TurnCtx): unknown;
  /** optional: context blocks injected as a user-role marker when they changed */
  context?(ctx: TurnCtx, derived: unknown): ContextBlock[];
}
export interface ToolDef<I> {
  name: string;
  description: string;                 // mechanics only; doctrine lives in prompts (LH ruling, tools.ts:100-110)
  input: z.ZodType<I>;
  endsTurn?: boolean;                  // pose-style or client-answered tools (LH terminate)
  run(input: I, ctx: TurnCtx): Promise<{ model: string; ui?: unknown; isError?: boolean }>;
}
```

`model` is the text the model sees; `ui` is the record-only payload (LH `details`, the "context diet": plan.ts:194-200). This split is what lets `show_scene` return "Scene shown" to the model while the UI gets the whole scene.

**Extension points for the three teammates** (they edit only their folder, never core):

| Owner | Adds | Folder |
|---|---|---|
| Socratic | prompt fragments (opening diagnosis, predict/check cycle, repair), any extra tool (for example `hint`), stop rules via `endsTurn` | `modes/prelecture-socratic/` |
| Visual | prompt fragments (3B1B-style doctrine, component catalogue), `show_scene`, scene zod schema | `modes/prelecture-visual/` (+ contract in `src/types/contracts.ts` via A) |
| Practice | prompt fragments (hint ladder, miss classes, arc), `pose_exam_problem`, `conclude_problem`, exam-bank access | `modes/practice/` |

Things that need core change (so say so before building): a new UI part type for a tool result, a new input type, a new shared question field.

### 7.4 One turn on our server

1. `POST /api/sessions/:id/turn {type:"text"|"answer"|…}`; check auth and ownership; reject with 409 if a turn is running for the session (in-memory set is enough for one server; use a DB lock column if the app ever scales out).
2. Append the input to `messages` (write-ahead). An `answer` must target the one dangling question tool_use.
3. `spec = resolveAgent(session)`: look up `MODES[session.mode]`; `prompt = compose(mode.prompts, mode.shared)`; `tools = mode.tools(ctx)`; run `mode.derive` and `mode.context` and append a context block only if it differs from the last one stored.
4. Run the loop (7.6), streaming SSE to the client.
5. Persist new messages (drop the question placeholder, as LH `persistTurn` does), write `ui` payloads, usage, then release the lock. On error persist partial output and mark the turn failed; retry is an explicit user action.

Mode switch mid-session (visual to Socratic): allowed, because LH shows that sharing a transcript across differently-tooled agents works as long as tool names differ per call shape (`tools.ts:198-205`) and history is never rewritten.

### 7.5 Student-dependent roadmap

Data (DB, per lecture and per student):

- `roadmap(lecture_id, status draft|published, nodes, edges, version)`: written only by teacher mode; students' modes read it. Shape as LH (`{id slug, title, summary?}`, `{from,to}`), validated as a DAG with the same checks as `createTree`. Use JSON in zod; mermaid is optional (LH chose it for model ergonomics and the UI renderer).
- `student_roadmap(student_id, lecture_id, added_nodes[{id, title, attaches_to, reason}])`: an **overlay** the student's agent can only **add** to. This departs from LH, where `plan_init` rewrites the whole tree, because the lecturer-approved base must not be rewritten by a student session.
- `answers`: the existing answer record per `ask_check` (correct, confidence, node id).

Behaviour:

- Position: derive `current` and `visited` from the `nodeId` tags exactly like `derivePlanStatusesLh` (`contracts/plan.ts:135-155`).
- Struggle signal: **new**, code-computed from `answers` per node (wrong count, wrong at confidence 70 or more, "don't know"). LH has no such counter (verified above); it relies on the model reading the answer result. Inject it as a context block so the model decides; keep the add itself validated in code.
- `roadmap_extend{nodes[{id, title, attachesTo, reason}]}`: code checks slug, id not already used, `attachesTo` exists in base or overlay, DAG, cap per node. Result text mirrors LH's diet: valid ids plus the reminder that `nodeId` must now use them. The prompt fragment can be adapted from "The map moves with him" (`10-planning.md:27-31`), including "build the missing ground one reasoning step at a time, never a wall of text".
- Walking: as in LH the code does not walk it. Optionally the context block lists "nodes whose prerequisites are visited" to nudge the next choice.

### 7.6 The loop on Bedrock (own loop; unverified items marked)

- Client: `new AnthropicBedrockMantle({awsRegion})`, as in `server/llm.ts:14-19`. Its type exposes only `messages` and `beta.messages` (`node_modules/@anthropic-ai/bedrock-sdk/mantle-client.d.ts:67-70`). Tool use with streaming on Mantle: **not run by me**; test one tool round trip first.
- Tools to the API: `{name, description, input_schema}` from zod 4 (`z.toJSONSchema`, version 4.6.7 installed; verify the output is accepted). The SDK also ships `betaZodTool` (`@anthropic-ai/sdk/helpers/beta/zod.d.ts:24`) and a tool runner under `lib/tools`; we do not need them.
- Loop:

```
messages = toApiMessages(session.messages)
for (;;) {
  res = await client.messages.stream({model, system: prompt, tools, messages, max_tokens})   // stream text deltas to SSE
  messages.push(assistant(res.content))
  if (res.stop_reason === "max_tokens") -> fail every tool_use in it (LH agent-loop.js:168-170)
  uses = res.content.filter(tool_use)
  if (!uses.length) break
  results = []
  for (u of uses) {                       // sequential: question tools must resolve in call order
    tool = registry[u.name]; parsed = tool.input.safeParse(heal(u.input))
    out = parsed.success ? await withTimeout(tool.run(...), 30s) : error(problems)    // error-back, model retries
    results.push({tool_use_id: u.id, content: out.model, is_error: out.isError})
  }
  if (cleanEndsTurn(uses, results)) { persist assistant with dangling tool_use, drop placeholder results; break }
  messages.push(user(results))
}
```

- Stop rule: a call to an `endsTurn` tool whose result is not an error ends the turn even in a mixed batch (LH stopper, `teacher-agent.ts:182-202`). Next turn, the `answer` input becomes `user: [tool_result(tool_use_id, content: answerJson)]`.
- No step cap on the main loop in LH; for a web app set a high cap (for example 12 model calls per turn) as a safety net, because a loop that never stops costs real money. This is our addition, not LH behaviour.
- Cache: keep system prompt and tool list byte-stable per mode, put dynamic context in messages, and set `cache_control` on the system block. **Bedrock Mantle caching support not verified.**
- Repair on load: any assistant `tool_use` without a following result (aborted question, mode switch) gets a synthetic interrupted result when building API messages (`native-messages.ts:58,721-757`); the Messages API rejects unmatched tool_use.

### 7.7 Suggested build order (cuts first)

1. `core/` loop with one dummy tool, one mode, persistence, 409 lock, SSE. Prove one tool round trip on Mantle.
2. Shared `ask_check` plus answer round trip plus `endsTurn`.
3. Socratic mode (prompts adapted from `teacher/` and `shared/`), the roadmap read and derive.
4. Teacher roadmap mode plus publish button; then `roadmap_extend` plus struggle block.
5. Visual and practice modes in parallel by their owners, against the `ModeModule` interface only.
6. Compaction, side chat, mode switching polish: only if time remains.

---

## 8. Not found, unverified, and mismatches

- **Not found**: any code-level struggle/mastery counter; any enforcement that a check follows each step or that a miss triggers repair; a max-steps cap on the main agent; automatic retry of provider errors in the main loop; a notes tool; a single-agent-with-dynamic-prompt implementation (the three-kind split is the design: `docs/archive/probe-teach-split.md:12-30`, labelled historical but matching the code).
- **Unverified (not run)**: Bedrock Mantle tool use, streaming with tools, and prompt caching; `z.toJSONSchema` output acceptance by Mantle; `MAX_ITERATIONS` value in `pdf-reader.ts`; the exact lines of `contextUpdates` and the UI `onError` path in `chat-handler.ts` (cited by range). Lines cited with `~` are approximate within a few lines.
- **Mismatches in LH itself**: plan size guidance (`plan.ts:171` vs `10-planning.md:23`); `docs/teaching-methodology.md` section 9 describes only the check while the real cadence is predict, teach, check (`28-predictions.md`).
- **Time**: finished inside the 45-minute cap. Not read in depth because they do not affect the agent design: `plugins/`, `electron/`, `components/` rendering, graph canvas, dictation, flashcards, auth/keys, theme code. Prompt bodies of `teacher/05-method.md`, `practice/10-doctrine.md`, `shared/20-question-tools.md` were summarized from `learnharness-map.md`, not re-read line by line here.
