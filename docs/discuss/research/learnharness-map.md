# LearnHarness codebase map

Source: `<learnharness repo>` (read-only; v0.6.1, AGPL-3.0-only, author Amos Blomqvist; HEAD `5e403a3`). Read 2026-11-28. Every path below is relative to that root unless absolute. Line counts are `wc -l` of the current files. "Not found" means I searched and it is absent.

Totals (ts/tsx/cjs/mjs/md): `src/` 244 files, 41.0k lines; `components/` 180 files, 38.1k; `app/` 53 files, 1.8k; `electron/` 14 files, 2.2k; `plugins/` 39.6k (mostly generated `.sdk` typings and tests); `tests/` 425 files, 88.7k. The code is large and heavily hardened. The valuable part for us is small: about 65 KB of prompt text plus a handful of small tool contracts.

---

## 1. Stack and runtime

**Framework.** Next.js 16 (App Router, `output: "standalone"`, `next.config.ts`) with React 19, Tailwind 4, TypeScript, run inside an Electron 44 shell (`package.json`). The browser UI talks to a local Next server over HTTP/SSE. There is no Electron-native renderer logic; the shell is a launcher (`electron/main.cjs:1-30` says so explicitly).

**Agent engine.** Not Claude Code and not the Claude Agent SDK. It uses the `@earendil-works/pi-agent-core` 1.4.0 `Agent` class (tool loop, steering queue, `finishTurn` hook) and `@earendil-works/pi-ai` 1.4.0 (provider catalogue plus streaming), both MIT (checked in `node_modules/.../package.json`). Everything is built in `src/agent/teacher-agent.ts` (412 lines): `createProberAgent` (l.338), `createTeacherAgent` (l.348), `createPracticeAgent` (l.401), all through `baseAgentOptions` (l.204). Tool schemas use TypeBox (`typebox`). `zod` is in `package.json` but nothing in `src/`, `components/`, `app/` or `lib/` imports it.

**Stateless turn model.** Every HTTP turn constructs a fresh `Agent` from the saved `ChatRecord.messages`, runs it, persists the new messages, and discards it (`docs/architecture.md` "Conversations and turns"; `src/server/chat-handler.ts`, 1007 lines). The record is the agent state. Browser disconnects detach the view, not the agent.

**LLM providers** (`src/agent/models.ts`, 198 lines; `src/core/auth-keys.ts`):
- Any pi-ai builtin provider by API key: the table `AUTH_PROVIDER_KEYS` lists about 25 (Anthropic, OpenAI, Google, OpenRouter, Mistral, Groq, DeepSeek, ...). OpenRouter is "supported, not mandatory" (`docs/development.md`).
- Amazon Bedrock exists through pi-ai (`models.ts:87-91`, native `bedrock-converse-stream`) but is excluded from the key UI ("AWS creds", `auth-keys.ts:97`), so it is env-only. Not verified end to end in this app.
- Subscription logins: ChatGPT, GitHub Copilot, Grok (OAuth flows in `electron/chatgpt.cjs` 542, `electron/subscriptions.cjs` 251, plus `src/agent/chatgpt-*.ts`, `subscription-*.ts`; about 2.4k lines in total).
- External Claude Code CLI as a provider (opt-in, off by default, min version 2.1.259): `src/agent/claude-code/*` plus `src/server/claude-code*.ts`, about 1.75k lines, `docs/claude-code.md`. It spawns the CLI per turn and bridges LearnHarness tools through a loopback MCP server. LearnHarness itself does NOT require a Claude subscription, and (per `CLAUDE.local.md`, the collaborator's fork note) cannot use one directly.
- One OpenAI-compatible custom endpoint (local servers): `src/server/custom-provider*.ts`, about 500 lines.
- No factory model: three user-set slots, Strong / Cheap / Vision (`src/core/settings.ts`, `config.ts:68-80`). No configured model means the app refuses (503 `models_not_configured`). Prompt-cache retention is configurable per slot.

**Keys.** Flat `{ENV_VAR: value}` plaintext JSON `auth.json`, mode 0600, outside the data dir (`LH_AUTH_FILE`; packaged: Electron `userData/auth.json`); real env vars override it. Optional: Deepgram (dictation), Tavily/Brave/Exa/Firecrawl/Ollama (web search). A repo-root `auth.json` exists in the checkout (103 bytes, 0600). I did not open it.

**Storage** (`config.ts`; `docs/architecture.md` "Storage and notifications"). Root is `LH_DATA_DIR` (packaged: `~/.config/LearnHarness/data` on Linux; dev: repo `data/`). All plain files, synchronous fs, no database, "one server owner per data profile":

| Data | File |
|---|---|
| A session (messages, plan tree, usage, side threads, image snapshots) | `chats/<id>.json` (version 2) |
| Background jobs (research/demo/visual/pdf) | `jobs/<id>.json` |
| Knowledge graph | `graph/nodes.jsonl`, `chains.jsonl` (append-only), `sessions.jsonl`, `coverage.jsonl`, `sources.json`, `source-organization.json`, `positions.json`, `render-settings.json`, `format.json` |
| Preferences, prompt-override switches | `settings.json`, `prompts/<segment>.md` |
| Plugin data | `core-plugin-data/<id>/`, `plugins/<id>/{dist,data}/` |

Learner state: no separate learner-state file exists (see section 4). It lives in the chat records (answers, confidence, thinking text) and, indirectly, in the graph.

**Electron wiring** (`electron/main.cjs`, 824 lines; `preload.cjs`, 111). Packaged: picks a free loopback port (l.174), spawns the standalone Next `server.js` as a child via `process.execPath` with `ELECTRON_RUN_AS_NODE=1`, `HOSTNAME=127.0.0.1`, `LH_DATA_DIR`, `LH_AUTH_FILE` (l.216-235), then `BrowserWindow.loadURL("http://127.0.0.1:<port>")` with `contextIsolation` and `sandbox` on (l.347). Dev: `LH_DEV_URL=http://localhost:3000 electron .` (`npm run desktop:dev`). The preload (`window.lh`) exposes only platform, `getPathForFile`, a folder picker, zoom, update status and subscription-login IPC. A second launch of the same binary with `--browser-service` becomes a headless Chromium (CDP) used to test demos (`main.cjs:~90-130`). `proxy.ts` rejects API calls that do not carry the desktop capability or a same-origin host. `electron-updater` handles auto-update; `electron-builder.yml` packages macOS (signed, notarized), Windows and Linux.

Run in dev: `npm ci && npm run plugins:setup && npm run dev` (`README.md`). CI uses Node 26.

---

## 2. Feature inventory

Sizes are the main files only (not tests). "Coupling" is my judgement from imports and docs.

| # | Feature | What it does | Main files (lines) | Coupling |
|---|---|---|---|---|
| 1 | **Teach session = probe, plan, teach** | Three phases derived from the transcript, not stored. `probe` ends at successful `probe_done`; `plan` ends at the first node-tagged `quiz`/`explain` call; then `teach`. Three agents share one transcript with different prompts and tools. | `src/core/phases.ts` (179), `src/agent/teacher-agent.ts` (412), `src/agent/tools.ts` (470), `src/agent/tools/probe.ts` (99), `src/server/chat-handler.ts` (1007) | Core of the product. Tied to the question tools and the plan tree. |
| 2 | **Probe (diagnose)** | Prober asks `ask_user_question` about the goal, then bisects each dependency "strand" with `probe` (MCQ) or `recall` (free text), and concludes with `probe_done`. | `src/agent/prompts/prober/10-probe-doctrine.md` (39), `tools/probe.ts`, `core/contracts/probe.ts` (94) | Medium. Pure prompt plus one tool; easy to lift. |
| 3 | **Plan map (dependency DAG)** | Teacher writes a mermaid `graph TD` via `plan_init`; the server parses it into `PlanTree` (validates slugs, DAG, no cycles). The learner sees a live DAG; current/visited nodes derive from the `nodeId` tags on later quiz calls. | `src/agent/tools/plan.ts` (109), `tools/mermaid-plan.ts` (163), `core/plan-tree.ts` (132), `core/contracts/plan.ts` (155), UI `components/plan-block.tsx` (983, dagre layout), `plan-window.tsx` (65) | Medium. Parser and tree are self-contained; UI is heavy. |
| 4 | **Teaching loop: predict, teach, check, repair** | Question tools `quiz` (MCQ, graded client-side) and `explain` (free recall, graded by the model against a committed answer). `type: predict` arrives open before the step; `type: check` arrives collapsed behind a "Check your understanding" button after the prose. | `src/core/question-core.ts` (806), `core/pending.ts` (196), `agent/tools.ts`, `components/question-dock.tsx` (991), `answered-card.tsx` (240) | High coupling to the UI dock and message format. The prompts are the portable part. |
| 5 | **Thinking fields** | Free-text "think out loud" box on every answer, plus a separate `thinkingWhileReading` box while a check is collapsed; supports dictation. Both reach the model as separate keys. | `components/reading-thinking.tsx` (120), `thinking-block.tsx` (139), `question-dock.tsx`, `core/question-core.ts:783` `compactAnswerForModel` | Low. Small UI, small contract. |
| 6 | **Confidence slider** | Stops `[0,30,50,70,90,100]`, default 50, sent with each MCQ answer; prompt teaches the model to read it against the verdict. | `question-core.ts:504`, `components/confidence-rail.tsx` (63), prompt `shared/25-confidence.md` | Low. |
| 7 | **Practice sessions** | Separate agent: `problem` (statement, mode recall/discrimination/composition, optional target proposition ids, private `modelSolution` committed before posing) and `conclude` (outcome, verdict, hint-ladder rung R0-R5, miss class, retest flag). A gate allows one active problem. Pause after each conclusion until the learner clicks Next. | `src/agent/tools/practice.ts` (219), `core/practice-problems.ts` (80), prompts `practice/` (174), UI `components/practice-dock.tsx` (218), `practice-cards.tsx` (300) | Medium. Needs the graph only for the optional "pick propositions" start. |
| 8 | **Knowledge graph ("tree of learning")** | Post-hoc extraction of true propositions plus reasoning chains from teacher prose and imported notes. Extractor, then identity auditor, then deterministic merger. Canvas (force layout, clusters) and a chains table. Not a mastery map. | Core `src/core/graph.ts` (698), `layout.ts` (720), `chains.ts`, `coverage.ts`; agent `subagents/extraction.ts` (1430), `submit-agent.ts` (134); store `store/graph.ts` (318); UI `components/graph-view.tsx` (1705), `graph-canvas.ts` (1753), `chain-table.tsx` (894). About 4.1k core plus 5.3k UI. | Self-contained but the biggest subsystem. Decoupled from the lesson plan by design (`docs/architecture.md`). |
| 9 | **Notes import** | Import `.txt/.md/.rst/.org/.adoc/.tex/.pdf` into the graph pipeline (25 MiB cap, local PDF-to-markdown, no OCR). | `app/api/graph/import/route.ts`, `components/notes-import.tsx` (135), `notes-import-queue.ts` (90), `agent/subagents/pdf-markdown.ts` (296) | Depends on feature 8. |
| 10 | **Bring your files** | Paperclip or drag-drop inserts a local path into the message; the agent reads it with read-only `read/ls/find/grep` (home-anchored, sensitive-path guard). PDFs go to a `pdf` background job (triage, extract, render pages visually, page citations). No upload. | `src/agent/tools/{read,ls,find,grep,fs-shared,file-access}.ts`, `tools/pdf-read.ts` (222), `subagents/pdf-reader.ts` (454), `pdf-ops.ts` (323), `components/attach-files-button.tsx` (194). About 3.4k total. | Low to medium. PDF reader needs pdfjs plus a Skia renderer. |
| 11 | **Background research** | `research` job: a sub-agent searches (Tavily/Brave/Exa/Firecrawl/Ollama) and fetches pages, returns a cited brief that arrives as a new message. | `agent/subagents/researcher.ts` (111), `tools/web.ts` (194), `server/search.ts` (314), `tools/jobs.ts` (191) | Low. Needs a search API key. |
| 12 | **Demos and visuals** | `demo`: sub-agent writes single-file HTML, tested headlessly. `visual`: sub-agent writes SVG, renders it, looks at it, iterates. `show_image` plus annotate a learner image. See section 5. | `subagents/demo-builder.ts` (257), `visual-maker.ts` (479), `headless.ts` (630), `components/artifacts/{demo-card,visual-card,image-card}.tsx` | Medium. Needs a browser for demos; resvg for SVG. |
| 13 | **Job runner and delivery** | Fire-and-forget jobs; completion is delivered as a steer message into a live turn or wakes an idle session; restart recovery. | `src/server/jobs.ts` (800), `agent/subagents/runner.ts` (588), `store/jobs.ts` (140) | Infrastructure; heavy for what it does. |
| 14 | **Side questions ("Ask")** | Selecting text opens a floating one-shot helper chat (no tools, answer keys hidden for open questions); raw exchanges are appended to the main teacher's next request. | `src/core/side-chat.ts` (600), `server/side-chat.ts` (283), `agent/side-chat.ts` (143), `components/side-thread*.tsx`. About 1.6k. | Medium. Nice idea, expensive plumbing. |
| 15 | **Session memory / compaction** | Past `thresholdTokens` (default 150000, `settings.ts:554`) earlier history is summarised by the session's own model into a fixed 4-section note; full transcript stays on disk. | `src/core/compaction.ts` (429), `server/compaction.ts` (356) | Medium. |
| 16 | **Flashcards (core plugin)** | Generates fact-recall cues per proposition, flat decks, FSRS-6 scheduling (own port, no dep), Again/Hard/Good/Easy review. Needs the graph. Vision: `docs/flashcards-vision.md`. | Source `plugins/flashcards/src/{main.js 430, backend.cjs 574, review.js 253, scheduler.cjs 217}`; built `core-plugins/flashcards/{main.js 1410, backend.cjs 1436}` | Requires the plugin host plus the graph (picker, workers). Not usable standalone. |
| 17 | **Other core plugins** | `coding-questions` (question type with code runner), `drawing-pad`, `rich-code-blocks`. | `plugins/*/src`, `core-plugins/*` (minified) | Plugin host required. |
| 18 | **Dictation** | Deepgram streaming speech-to-text, Mod+D; server mints short-lived token. | `components/dictation.tsx` (865), `app/api/stt/token/route.ts` (48) | Low coupling; needs a Deepgram key. |
| 19 | **Cost and context meter** | Per-call usage, cache-hit rate, price estimate. | `core/prices.ts`, `core/cost-summary.ts`, `components/stats-bar.tsx` (213), `docs/compaction-accounting.md` | Optional. |
| 20 | **Prompt overrides** | Settings UI to edit every prompt fragment. | `src/agent/prompt-segments.ts` (134), `store/prompt-overrides.ts`, `app/api/settings/prompts/` | Optional. |
| 21 | **Product chrome** | Sidebar, themes (1.3k), keyboard shortcuts, auto-update, session find, markdown export, settings dialog. | `components/sidebar.tsx` (971), `chat.tsx` (2996), `core/themes.ts`, ... | Scaffolding. |
| 22 | **Plugin host** | Third-party trusted plugins: manifest, loader sidecar, question/problem/tree/UI contracts. About 12.2k lines of host code plus 4 docs of 700, 303, 293, 274 lines. | `src/core/plugin*.ts`, `src/server/plugin*.ts`, `components/plugin*.tsx`, `scripts/plugin-loader.cjs` | Scaffolding. Do not copy. |

No spaced-repetition scheduler or mastery score exists in the core app; spaced review exists only in the flashcards plugin. A search for mastery, learner state, FSRS and SM-2 outside the plugin found nothing in `src/`, `components/` or `app/` (the string appears in prompts and comments only).

---

## 3. Prompts

### 3.1 Teaching prompts (fragment files)

All under `src/agent/` (`system-prompt.md` and `prompts/**`). Line counts from `wc -l`; byte counts in brackets. They are plain markdown with no templating.

| Path | Lines | Governs |
|---|---|---|
| `system-prompt.md` | 11 (1.2 KB) | Shared base (prober and teacher): the goal is understanding, not recall; "measure, then plan, then teach"; "the system absorbs all logistics". |
| `prompts/prober/10-probe-doctrine.md` | 39 (3.6 KB) | **Diagnosing.** Two measurements (goal, current knowledge); one question at a time; read the persisted map; make the goal concrete; reason out dependency strands; binary-search each strand (floor/ceiling) with explicit rules (enter near the top, correct+confident means jump, wrong means narrow, a miss is one coordinate not a verdict); conclude with `probe_done`. |
| `prompts/teacher/05-method.md` | 44 (6.2 KB) | **The method**: Principle i (unconditional truths first, confirm foundation before building) and Principle ii ("How could I have discovered this?", 3Blue1Brown as reference). The "click" idea. |
| `prompts/teacher/10-planning.md` | 44 (5.9 KB) | **Planning**: "think hard", minimal tree, stress-test roots, `plan_init` map rules, map moves with the learner, mandatory "presenting the plan ends your turn". |
| `prompts/teacher/20-teaching.md` | 33 (5.1 KB) | **Teaching and Socratic vs expository**: one step, one fact; connection carries itself; no "Node 3:" chapters; check every step; Socratic default when he can plausibly reason there; arrival law (teach first, check second). |
| `prompts/teacher/28-predictions.md` | 22 (2.4 KB) | **Predict then check cycle**: prediction is a nudge posed before the step; check after; "predict, his prediction, teaching (resolving it), check, his answer, your reaction, next predict". |
| `prompts/teacher/30-question-principles.md` | 10 (1.7 KB) | **Feedback and question quality**: answerable by reasoning, no parroting, prefer applied problems, a miss must name the wrong model, "answer is signal, not verdict". |
| `prompts/teacher/40-jobs.md` | 16 (2.4 KB) | Research and PDF dispatch discipline (verify before teaching; fire-and-forget; cite sources). |
| `prompts/teacher/50-demos.md` | 20 (3.0 KB) | `demo` and `visual` use ("build the instrument, don't describe it"; bare tool call with no prose is a failed turn). |
| `prompts/teacher/55-images.md` | 10 (1.5 KB) | `show_image` and annotation of learner pictures. |
| `prompts/shared/10-voice.md` | 12 (1.3 KB) | **Voice**: no praise, no agreement bias, no performed profundity, dry register. |
| `prompts/shared/15-accuracy.md` | 3 (1.1 KB) | Verify any doubt before teaching; flag uncertainty. |
| `prompts/shared/16-mental-model.md` | 5 (1.0 KB) | **Reading the thinking fields** as primary data ("one answer is one bit; the thinking is the picture"). |
| `prompts/shared/20-question-tools.md` | 28 (3.2 KB) | Craft of graded questions: explanation before `correctAnswer`; LaTeX everywhere; option craft (symmetry, believable distractors from specific misconceptions); free-recall grading ("never mark wrong right to be kind"); the two thinking channels; one question per turn. |
| `prompts/shared/25-confidence.md` | 11 (1.1 KB) | **Confidence x verdict matrix** (wrong + high confidence is "the strongest signal you can receive"). |
| `prompts/shared/30-learner-files.md` | 3 (0.4 KB) | Locate and read learner files yourself. |
| `prompts/shared/35-side-conversations.md` | 3 (0.7 KB) | How to read injected side-helper exchanges. |
| `prompts/shared/40-formatting.md` | 7 (1.7 KB) | Markdown, LaTeX delimiter rules, `> [!IMPORTANT]` callouts, mermaid. |
| `prompts/practice/00-base.md` | 33 (5.6 KB) | Practice register and tool mechanics (`problem` / `conclude`, the pause, dismissals, fact checks). |
| `prompts/practice/10-doctrine.md` | 141 (14.9 KB) | **Practice theory and policy**: inactive-retrieval constraint, 3 modes (recall/discrimination/composition), selection rules, how to pose (commit, shortcut-hunt), **hint ladder R0-R5**, claimed-answer handling, miss classes, arc (open warm, interleave, retests), prohibitions. |
| `prompts/side-chat/00-base.md`, `90-style.md` | 11 + 3 | Side-helper persona and brevity; never solve an open question. |
| `prompts/README.md` | 51 | Documentation only (never enters a prompt; loader accepts only `^\d+-[\w.-]+\.md$`). |

Inline (TypeScript template literal) prompts for non-conversational agents, for completeness:

| Where | Governs |
|---|---|
| `src/agent/subagents/demo-builder.ts:49` `INSTRUCTIONS` | Demo builder: single-file HTML, sandboxed iframe, "never deliver untested". |
| `src/agent/subagents/visual-maker.ts:71`, `:113` (`IMAGE_INSTRUCTIONS`) | SVG maker: "verify by looking"; annotation rules. |
| `src/agent/subagents/researcher.ts:19`, `pdf-reader.ts:30` | Research and PDF-reading briefs. |
| `src/agent/subagents/extraction.ts:436`, `:446`, `:559` | Graph extractor (session / notes) and identity auditor. |
| `src/core/compaction.ts:396` `buildCompactionPrompt`, `src/server/compaction.ts:56` | Summariser (4 fixed sections: learner's understanding, teaching arc, plan tree, current moment). |
| `src/core/contracts/chat.ts:230` `HANDOFF_TEXT`; `:256` `CONCLUDE_ACK_TEXT`; `:263` `NEXT_PROBLEM_TEXT`; `:273` `COMPACTED_HISTORY_HEADER` | Marker texts injected as synthetic user messages (probe-to-plan handoff, practice flow, compaction). `HANDOFF_TEXT` is itself a planning instruction ("Take your time here and really think this through"). |
| `src/agent/narration-guard.ts:14` `SEND_TO_USER_DELIVERY_RULE` | Appended only for Claude-family models in teacher sessions. |

Tool descriptions and schema field descriptions are also prompts and carry real craft: `src/agent/tools.ts` `quizDescription` (l.144) with one full JSON example call; `src/core/question-core.ts` `quizInputBase` (l.160), `predictCheckType`, `explainInputBase` (l.305); `src/agent/tools/plan.ts` (`plan_init` description); `tools/probe.ts` (`probe_done`); `tools/practice.ts` (`problem`, `conclude`); `core/practice-problems.ts`.

### 3.2 Assembly at runtime

`composeInstructions(kind)` (`teacher-agent.ts:87`) calls `effectivePromptSegments` (`src/agent/prompt-segments.ts`) and joins trimmed segments with `\n\n---\n\n`. Order (documented in `src/agent/prompts/README.md`):
- **Prober**: `system-prompt.md`, sorted `prober/*`, sorted `shared/*`.
- **Teacher**: `system-prompt.md`, sorted `teacher/*`, sorted `shared/*`.
- **Practice**: sorted `practice/*`, then only `shared/{10-voice,15-accuracy,16-mental-model,35-side-conversations,40-formatting}`. No teaching base.
- **Side questions**: `side-chat/00-base`, shared voice/accuracy/formatting, then `90-style`.

Composed size (my count over the files): prober about 122 lines / 2.5k words / 15 KB; teacher about 282 lines / 6.6k words / 40 KB; practice about 204 lines / 4.2k words / 26 KB.

There is no per-session templating: no learner name, goal or state is interpolated into the system prompt. Learner-specific context reaches the model through the transcript and tool results instead:
- The probe result is the `probe_done` call arguments (strand, assessment, summary), kept in history; the teacher plans from it. The result echoed to the model is the fixed `PROBE_DONE_ACK_TEXT` (a deliberate "context diet", `core/contracts/probe.ts`).
- The plan is the `plan_init` call; its result returns only the valid node ids plus a reminder.
- Each learner answer returns as the tool result via `compactAnswerForModel` (`question-core.ts:783`): `{kind, answers, text, correct, confidence, thinking, thinkingWhileReading}`.
- Practice picks go in as a "session context" block at the top of the transcript (`graphContext` on session create, `components/start-session.ts`).
- Background jobs, side-question exchanges and compaction summaries arrive as injected markers (`core/native-messages.ts` `toLlmMessages`, `HANDOFF_TEXT` etc.).
- User overrides: `data/prompts/<segment>.md` is used only if `settings.json -> agent.prompts[segmentPath]` is true AND the file exists. Read fresh per new agent.

The prompts reference tool names and fields, so a rebuild must keep names consistent. Prober and teacher tools deliberately differ (`probe`/`recall` versus `quiz`/`explain`) because a shared name made models carry the probe call shape into teaching (comment at `tools.ts:~195`).

### 3.3 The "check after every reasoning step" rule (`docs/teaching-methodology.md` section 9)

Section 9 says: one check per reasoning step, locked decision 2026-09-24. Where it lives:

- **Prompt only (the rule itself):** `prompts/teacher/20-teaching.md` item 4 ("Check that the step landed — every step, with `quiz`... Never build on a step he hasn't demonstrated") and the closing paragraph ("That last rule is where the session's quality lives"); `28-predictions.md` ("One question per turn, every turn, in that order"); `30-question-principles.md`; `10-planning.md` (every quizzing call carries `nodeId` and `type`). `HANDOFF_TEXT` also says "every reasoning step has to land as obviously true".
- **Code that supports it but does not guarantee it:**
  - Quiz/explain require `type` (predict|check) and `nodeId`, and reject unknown ids (`tools.ts:355 nodeIdProblem`, `:376 teachQuizToolFor`; `question-core.ts:258 quizInputObject`).
  - A cleanly posed question ends the turn (`terminate: true` in `tool-execute.ts:222 questionResult`, plus the mixed-batch stopper `teacher-agent.ts:182 makeQuestionStopper`), so the learner must answer before the teacher continues.
  - Checks are shown collapsed behind "Check your understanding" while predictions are open (`question-core.ts:234 questionNeedsReveal`).
  - The narration guard (`narration-guard.ts`, Claude-family only, teacher only) blocks a question that arrives with no delivered prose, at most twice per run.
  - Plan position derives from the tags on calls (`core/contracts/plan.ts:82,135`).
- **Not enforced anywhere in code:** that a check follows every step, or that a wrong answer triggers repair before the next step. A teacher agent could write several steps and no question and nothing stops it. I found no counter, validator or state machine for it.
- Two doc/prompt mismatches I noticed: (a) `methodology.md` section 9 describes only the check; the predict half exists only in `28-predictions.md` (added 2026-10-03), so the real cadence is predict, teach, check. (b) The `plan_init` tool description says "5-15 nodes ... compress" (`tools/plan.ts`) while `10-planning.md` says "No size ceiling ... elaborate is fine".

Where Socratic questioning lives: the "Socratic or expository, per step" block in `20-teaching.md`; the predict-as-nudge in `28-predictions.md`; the `probe` bisection rules in `10-probe-doctrine.md`; the practice hint ladder in `practice/10-doctrine.md` section VI ("point at the error; never state the correction while the learner can still generate it", one rung per request); the `explain` commitment rule in `tools.ts` `explainDescription` and `question-core.ts:305` (the model commits the correct answer before seeing the learner's words, then grades strictly).

---

## 4. Data model

No custom learner-state type exists. The persisted learner model is:

**ChatRecord** (`src/core/contracts/chat.ts:24-60`): `{id, title, createdAt, updatedAt, messages: LhMessage[], kind?: "teach"|"practice", tree?: PlanTree, turns?, extractions?, settings?: {model, thinkingLevel}, sideChats?: SideChatThread[], imageSnapshots?, version}`. `LhMessage` = pi-ai messages (`user`/`assistant` with `text`/`thinking`/`toolCall` blocks/`toolResult`) plus an `id`, plus `custom` marker messages (`src/core/native-messages.ts`, 1093 lines). The learner's answer is the `toolResult` of the question call.

**Probe assessment** (`src/core/contracts/probe.ts`): `ProbeAssessment {strands: {strand: string, assessment: string}[], summary?: string}`. Free-text floors, ceilings and misconceptions per strand. This is the nearest thing to a "learner model" and it is prose, not numbers.

**Plan** (`src/core/contracts/plan.ts`): `PlanTree {nodes: PlanNode[], edges: PlanEdge[], version}`; `PlanNode {id (slug), title, summary?}`; `PlanEdge {from (prerequisite), to}`. Structure only: no done or progress fields. `derivePlanStatuses` computes `current` and `visited` from the node tags on quiz/explain calls (`plan.ts:82`). Mermaid in, tree out: `src/agent/tools/mermaid-plan.ts`.

**Question and answer** (`src/core/question-core.ts`): quiz input `{type: predict|check, nodeId, question, options[{label,value}], multiSelect?, explanation, correctAnswer, details?}`; explain input `{type, nodeId, question, correctAnswer, details?}`. Answer record `QuestionAnswerData` holds `answers`, `correct`, `confidence` (0-100), `thinking`, `readingThinking`, `dontKnow`, `dismissed`. Options are shuffled per question by a seeded RNG in the browser, and grading is client-side for MCQ.

**Practice** (`core/practice-problems.ts`, `tools/practice.ts`): `problem {statement, mode, target?: string[], modelSolution}`; `conclude {outcome: solved|solvedWithHints|movedOn|surrendered|dismissed, verdict, rung: R0-R5|null, missClass: cue|discrimination|execution|careless|structural|null, retest}`. No cross-session practice state; "practice outcomes are session evidence, not graph mastery" (`docs/architecture.md`).

**Knowledge graph** (`src/core/contracts/graph.ts`): `GraphNode {id "n_...", name (short handle), statement (one true self-contained proposition), aliases[], createdAt, provenance: {chatId, messageId}[]}`; `GraphChain {id "arg_...", premises[] (jointly entail), conclusion, provenance[], createdAt}`. Edges are never stored, only derived from chains. `NotesSource`, `CoverageEntry {chatId, fp, tokens, foldedAt}`, `SessionCheckpoint`. Misconceptions are stored as their true correction; learner wrongness is deliberately not recorded ("no quiz outcomes, no understanding assessments", header comment of `graph.ts`). Extraction wire types: `ExtractedProposition`, `ExtractedChain`, `AuditVerdicts {links}`.

**Settings** (`src/core/settings.ts`, 910 lines): delta-shaped `UserSettings` (general, agent models/tools/prompts, appearance, graph, compaction). Tool toggles: `research`, `demo`, `visual`, `pdf`, plus `explain` meaning free-recall mechanic (`core/pending.ts:87,94`).

**Flashcards plugin** (not core): per-proposition FSRS state, cues, decks, review history in one JSON snapshot under `core-plugin-data/flashcards/` (`docs/flashcards-implementation-plan.md`).

---

## 5. Visuals

- **Inline mermaid** in teacher prose: rendered by streamdown with `@streamdown/mermaid` (`components/mermaid-render.ts`, 47 lines); prompt `shared/40-formatting.md` tells the model to use it. Also KaTeX math (`katex`, `@streamdown/math`), code (`@streamdown/code`), GitHub-style `> [!IMPORTANT]` callouts.
- **Plan map**: separate renderer, not mermaid. `components/plan-block.tsx` lays the `PlanTree` out with `dagre-d3-es` and draws with d3-shape curves; statuses glow current/visited/upcoming; clicking opens a pan/zoom popup (`pan-zoom.ts`).
- **`demo` tool** (`src/agent/tools/jobs.ts` `demoInputSchema {title, brief}`; builder `subagents/demo-builder.ts`, 257 lines): a background sub-agent with two tools, `write_demo` and `run_demo`. `run_demo` loads the HTML in headless Chromium for about 2 seconds and returns console errors, uncaught errors and failed requests, plus an optional probe JS expression. It loops until PASSED (max 24 steps, `maxSteps`), and the code re-verifies before delivery even if the model skips it (`demo-builder.ts:~225`). Output `DemoResult {title, html, tested, notes}`; `html:""` means failure. Rendering: `components/artifacts/demo-card.tsx` puts the HTML in an iframe `sandbox="allow-scripts"` (opaque origin, no storage), auto-injects a bridge script (`DEMO_BRIDGE_SCRIPT`) that posts `demo-resize` height and `demo-error`, with a "send to teacher" button on errors. Rules in the builder prompt: vanilla JS plus Canvas/SVG, CDNs allowed but discouraged, no localStorage. Headless engine: Electron's own Chromium via `--browser-service` and puppeteer-core, system Chrome fallback (`subagents/headless.ts`, 630 lines; `CHROME_PATH`).
- **`visual` tool**: sub-agent `subagents/visual-maker.ts` (479 lines) with `write_svg`, `edit_svg`, `render_svg`; each render is rasterised with `@resvg/resvg-js` and fed back to the model as an image ("verify by looking"; the code renders and shows the image before finishing if the model has not). Output `VisualResult {svg, notes}`. Image mode annotates a learner photo: the model uses a placeholder href and arrows/labels in the picture's pixel coordinates (`IMAGE_INSTRUCTIONS`, `annotation-svg.ts`). Displayed through `components/artifacts/visual-card.tsx`, `image-card.tsx`.
- **Graph canvas**: d3-force/zoom/selection custom canvas (`components/graph-canvas.ts` 1753 lines, `graph-view.tsx` 1705) with cluster hulls and a chains table. Layout settling in `src/core/layout.ts` (720).
- **Not found:** Manim, TikZ, Excalidraw. `@rive-app/react-webgl2` is in `package.json` but nothing in `src/`, `components/` or `app/` imports it.

---

## 6. Extraction notes

Difficulty is for a minimal Electron + React + TypeScript app, assuming one API-key provider (Bedrock or OpenRouter) and no plugin host. "Deps" are what LearnHarness pulls in for that feature.

| Feature / asset | Rebuild | Deps (theirs) | Notes |
|---|---|---|---|
| **Prompts (all of section 3.1)** | **Small, copy verbatim** | none | The main asset. Keep tool names and fields consistent with the prompts (`probe`/`quiz`/`explain`, `type`, `nodeId`, `plan_init`, `probe_done`, `thinking`, `thinkingWhileReading`, `confidence`). Edit out references to tools you drop (`research`, `pdf`, `demo`, `visual`, `show_image`, `list_sessions`, `list_propositions`, `send_to_user`) in `teacher/40-jobs.md`, `50-demos.md`, `55-images.md`, `shared/30-learner-files.md`, `shared/35-side-conversations.md`, and the prober's section 1. Resolve the 5-15 vs no-ceiling node-count mismatch. Check `prompts/README.md` first: practice only takes an allowlisted subset of `shared/`. |
| Agent loop with tools, turn ends on a question | Small to medium | `@earendil-works/pi-agent-core`, `pi-ai` (MIT) | You can use any tool loop (Anthropic SDK, Bedrock Converse, Vercel AI SDK). The behaviour to copy: a posed question ends the turn; the answer returns as the tool result; fresh agent rebuilt from the saved transcript each turn. Phase = derived from transcript (`core/phases.ts`, 179 lines), not stored. |
| Question tools and grading | Small | `typebox` | MCQ plus free recall, `explanation` before `correctAnswer`, committed-answer rule, seeded option shuffle, `compactAnswerForModel`. Schemas and description text in `question-core.ts` + `tools.ts` are worth copying. Graded client-side. |
| Thinking field, reading-thinking field, confidence slider | Small | none | A textarea, a second collapsed-state textarea, a 6-stop slider. Mount the reading field while the check is collapsed. |
| Probe and `probe_done` | Small | none | One schema (`probe.ts`) plus the doctrine file. Handoff is a synthetic user message (`HANDOFF_TEXT`). |
| Plan (`plan_init` + DAG view) | Small (parser) + medium (view) | `dagre-d3-es`, `d3-shape` for their view | `mermaid-plan.ts` is hand-written, dependency-free, 163 lines. Cheaper view: use `reactflow` or render mermaid. `derivePlanStatuses` is about 30 lines. |
| Practice mode | Small to medium | none | Two tools, one gate flag, one big prompt. Skip graph targeting. UI is a thinking box plus Next button. |
| Demo builder | Medium | `puppeteer-core`, Electron browser-service or Chrome | Needs a headless browser and the write/run/fix loop with a code-side verification gate. In Electron you can load the HTML in a hidden `BrowserWindow` instead of CDP; the sandboxed-iframe card and bridge script (about 40 lines) are easy. |
| Visual maker | Medium | `@resvg/resvg-js` | The render-and-look loop needs a vision-capable model. Could swap resvg for rendering the SVG in a hidden window. |
| Research job | Small | search API key (Tavily etc.) | Only if you want web verification. The "verify before teaching" prompt only makes sense with it. |
| File and PDF ingestion | Small (text/paths) to large (PDF vision) | `pdfjs-dist`, Skia renderer | Cheapest: extract PDF text yourself and put it in the message; the full `pdf` sub-agent (triage, render flagged pages, cite pages) is 1k lines. |
| Knowledge graph | Large | `d3-force`, `d3-zoom`, `d3-selection`, `d3-shape`, `@xyflow/react` | Three LLM stages (extractor, auditor, merger), coverage fingerprints, layout settling, clusters. Smallest useful version: one extraction call that returns propositions plus chains as JSON, stored in a JSON file, drawn with a force graph. The extraction prompt text (`extraction.ts:436-470`) is copyable. |
| Notes import | Medium | PDF to markdown | Depends on the graph. |
| Compaction / memory | Medium | none | Only needed for long sessions. The 4-section summary prompt is copyable. Skip for a hackathon. |
| Side questions | Medium | none | Good idea, costly plumbing (raw exchanges injected into the main agent). Skip. |
| Flashcards and FSRS | Medium | none (own FSRS-6 port; `plugins/flashcards/src/scheduler.cjs` 217 lines, MIT attribution in `FSRS-LICENSE.txt`) | Needs a proposition list. Easy to simplify to a Leitner box. |
| Dictation | Small | Deepgram key | Skip or use the browser speech API. |
| Cost meter, themes, keyboard layer, sidebar, auto-update, signing | n/a | various | Product scaffolding. Skip. |

**Plugin infrastructure and scaffolding we would not need** (about 12k lines of host plus docs): the whole plugin system (`src/core/plugin*.ts`, `src/server/plugin*.ts`, `components/plugin*.tsx`, `scripts/plugin-loader.cjs`, `core-plugins/`, `plugins/`, `examples/plugins/`, docs `plugin-*.md`); subscription login flows (ChatGPT/Copilot/Grok) and the Claude Code CLI bridge (about 4.2k lines); `chatgpt-*`/`subscription-*` Electron IPC; the sensitive-path file guard; the Next.js desktop-access proxy; the SSE replay/reattach/409-recovery layer (`session-core.ts` 1257, `server/pi/ui-stream.ts`, turn liveness); the job store with restart recovery; the golden-fixture and compatibility versioning; `electron-builder` signing/notarisation; `tests/` (425 files).

**Architecture shortcut for us.** LearnHarness runs a Next server inside Electron because the same code serves web and desktop. For a hackathon app, the simpler shape is: Electron main process runs the agent loop and tools (Node), renderer is React, IPC for streamed events, JSON files in `userData`. That removes Next, the loopback spawn, SSE and most of `proxy.ts`/`desktop-access.ts`.

**Licence note.** The repo is AGPL-3.0-only. The pi packages are MIT; the FSRS port carries its own MIT notice. The bundled `skills/learnharness` Python readers are AGPL-3.0 as well (`SKILL.md` frontmatter).

**Gaps in this map.** I did not run the app or any tests. I did not read `components/chat.tsx` (2996 lines), `session-core.ts`, `chat-handler.ts` or `jobs.ts` line by line; their descriptions come from `docs/architecture.md` and header comments. The side-question prompt assembly in `src/agent/side-chat.ts` and the lesson reconstruction in `src/core/side-chat.ts` were not read in full.
