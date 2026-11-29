# Research: the agent harness for controlled tutor agents

Researched Sat 2026-11-28. Every external claim carries its URL. "Not found" means I looked and the page or file did not say it. "Inference" marks my own reasoning, not a source. "Local" means I read it on this machine.

How verified: official docs fetched on 2026-11-28; local reads of `node_modules/@anthropic-ai/bedrock-sdk` 1.1.3 and `@anthropic-ai/sdk` 1.14.0 type files in this repo, of the reference tutor's agent source and its engine library packages, and of the claude-api skill reference files (cached 2026-11-03). No model call was made: this session has no AWS credentials (keys come from the Reply desk). So there are **no measured latency numbers** in this file.

## Bottom line

1. Write the loop yourself: about 100 lines on `AnthropicBedrockMantle`, which is already in `server/llm.ts`. Control needs per-call guards and turn-ending tools; the SDK tool runner can serve sub-agents but not the tutor turn without fighting it (section 1).
2. The tutor is a workflow with one small agentic loop per turn, not a free agent. Everything except "generate a NEW visual" is static tool calling with code-side validation. No terminal, no filesystem, no sandbox for the MVP (section 2).
3. Forced `tool_choice` (`any` / `tool`) returns a 400 on Opus 5.5 and Sonnet 5.5. "Always end with a question" therefore has to be enforced by a validator in your loop (block, steer, retry), not by the API. This is the single most important constraint for the harness (section 3).
4. Bedrock's prompt-attack guardrail does not scan tool results, so it cannot protect against injected slides. Defence is structural: untrusted text only inside JSON-wrapped `tool_result`, tools that can only write through validators, and a one-off Haiku screen at upload (section 3).
5. Given the settled "Electron only" decision, run the same Node core locally; keep Hono, SSE and AWS state as a thin optional host (section 4).
6. Check model access first: Opus 5.5, Sonnet 5.5 and Haiku 5.5 are listed on Bedrock as "See Access" (per-account); only Sonnet 5, Opus 4.8, Opus 4.7, Fable 5/5.1 and Haiku 4.5 are listed as open to all customers ([Bedrock doc](https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock)). The repo default `anthropic.claude-opus-5-5` may be refused on the team's keys.

---

## 1. Agent loop options on Claude via Bedrock

### 1.0 What Bedrock actually exposes

- Two endpoints. **Mantle** serves the native Messages API at `https://bedrock-mantle.{region}.api.aws/anthropic/v1/messages`; model IDs are `anthropic.claude-opus-5-5`, `anthropic.claude-sonnet-5-5`, `anthropic.claude-haiku-5-5`, `anthropic.claude-sonnet-5`, `anthropic.claude-opus-4-8` and so on. `bedrock-runtime` (InvokeModel / Converse) uses inference-profile IDs such as `global.anthropic.claude-opus-5-5`, and Fable 5.2 / Mythos 5.2 exist only there ([Bedrock doc](https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock)).
- Supported on Mantle: Messages, prompt caching, thinking, tool use (including bash/memory/text-editor tools), citations, structured outputs. Not supported: server-side tools (code execution, web search/fetch, advisor), Files API and URL sources, Agent Skills, MCP connector, programmatic tool calling, Batches, Managed Agents, server-side `fallbacks` (same doc). So there is no Anthropic-hosted code execution on Bedrock: any sandbox is ours.
- Default quota 2M input tokens per minute; regional endpoints carry a 10% premium over global; `eu-central-1` offers Global and EU endpoints; the global endpoint covers Opus 5.5, Sonnet 5.5 and Haiku 5.5 (same doc).
- Auth: bearer token (`AWS_BEARER_TOKEN_BEDROCK`) or SigV4 through the AWS credential chain (same doc; `mantle-client.d.ts`, local).
- Local: `AnthropicBedrockMantle` in `@anthropic-ai/bedrock-sdk` 1.1.3 exposes only `messages` and `beta.messages` (class doc: "Only the `messages` and `beta.messages` resources are supported").

### 1.1 Hand-written loop (recommended for the tutor)

- Mechanics: call `client.messages.create`, append `response.content`, run each `tool_use`, return all `tool_result` blocks in one user message, repeat until `stop_reason !== "tool_use"` (claude-api skill, `shared/tool-use-concepts.md`, local).
- What it buys here: you decide per tool call whether to run, block, or end the turn; you keep per-mode tool registries; no new dependency. `package.json` already has `@anthropic-ai/sdk` ^1.14.0 and `@anthropic-ai/bedrock-sdk` ^1.1.3 (local), and `server/llm.ts` already uses `AnthropicBedrockMantle` with `messages.parse` + `zodOutputFormat` (local).
- Anthropic's own advice is to start from direct API calls because frameworks "obscure the underlying prompts and responses" ([Building effective agents](https://www.anthropic.com/engineering/building-effective-agents)). The same post defines our shape: workflows are "predefined code paths"; agents let "LLMs dynamically direct their own processes". It also recommends stopping conditions such as a maximum number of iterations.

### 1.2 SDK tool runner (`client.beta.messages.toolRunner`)

- Listed as beta on "Amazon Bedrock" and "Amazon Bedrock (bedrock-runtime)" ([tool runner doc](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-runner)). On the Mantle client it is reachable because `beta.messages` is exposed (local d.ts).
- Control surface (doc + local `BetaToolRunner.d.ts`): `for await` over replies, `break` to stop, `max_iterations`, `setMessagesParams`, `generateToolResponse()` to run tools on demand, `deferToolCall()` to hold a call, `betaZodTool` for Zod tools. The doc itself says: "When you need human-in-the-loop approval, custom logging, or conditional execution, use the manual loop instead."
- Fit: good for a sub-agent loop with plain tools (visual builder). For the tutor, where the question tool must end the turn and several guards run before execution, the manual loop is less code than working around the runner. Not a blocker either way.

### 1.3 Claude Agent SDK on Bedrock

- Works on Bedrock: set `CLAUDE_CODE_USE_BEDROCK=1` plus AWS credentials ([quickstart](https://code.claude.com/docs/en/agent-sdk/quickstart)). Default path is the Invoke API with inference-profile IDs; Mantle is opt-in with `CLAUDE_CODE_USE_MANTLE=1` ([Claude Code on Bedrock](https://code.claude.com/docs/en/amazon-bedrock)). The `opus` alias resolves to Opus 5.5 there.
- What it gives: Claude Code's loop, built-in tools (Read/Write/Edit/Bash/Glob/Grep/WebSearch/WebFetch), hooks, subagents, MCP, permissions, sessions ([overview](https://code.claude.com/docs/en/agent-sdk/overview)). WebSearch is not available on Bedrock ([Claude Code on Bedrock](https://code.claude.com/docs/en/amazon-bedrock)).
- What it assumes: it "spawns and supervises a `claude` CLI subprocess that owns a shell, a working directory, and session files on disk"; one session is one subprocess; a starting point is 1 GiB RAM, 5 GiB disk and 1 CPU per agent; transcripts live on local disk unless you add a `SessionStore`; there is no top-level session timeout, only `maxTurns` ([hosting](https://code.claude.com/docs/en/agent-sdk/hosting)).
- Can it be locked down? Yes: `tools: []` removes all built-ins so only your in-process MCP tools remain; `disallowedTools` removes tools; but `allowedTools` only pre-approves, it does not restrict availability ([custom tools](https://code.claude.com/docs/en/agent-sdk/custom-tools), [permissions](https://code.claude.com/docs/en/agent-sdk/permissions)). Evaluation order is hooks, deny rules, ask rules, permission mode, allow rules, `canUseTool`. MCP tool schemas are deferred behind tool search by default, which adds a lookup step ([custom tools](https://code.claude.com/docs/en/agent-sdk/custom-tools)).
- Fit: poor. Every tutor tool would be an MCP tool in a per-student subprocess whose design target is coding agents; you pay the process, the disk state and the extra tool-search hop to get permission machinery you can write in 20 lines. Use it only if the product needed an agent that edits files freely, which it does not (notes go through a validated tool).

### 1.4 The reference tutor's agent engine library

- Local facts: v1.4.0, MIT, depends on its provider library and `typebox`. `Agent` has `beforeToolCall` (can block with a reason and set `terminate`), `afterToolCall`, `finishTurn`, steering queues, tools with `terminate: true` results (its type definitions). The reference tutor rebuilds a fresh `Agent` from the saved transcript every HTTP turn (its agent source and the earlier map).
- Bedrock: the provider library's `amazon-bedrock` provider is `bedrock-converse-stream` (the `bedrock-runtime` Converse API), with a catalogue that includes `anthropic.claude-opus-5-5`, `global.anthropic.claude-opus-5-5`, `eu.anthropic.claude-sonnet-5-5` and Haiku 5.5 (its model catalogue file, local). It does not use Mantle. The earlier map of the reference tutor notes Bedrock was "not verified end to end" in that app. Not found: whether Converse supports `output_config` structured outputs, so we might lose `zodOutputFormat`.
- Public documentation or maintenance track record outside the package README: not found.
- Fit: its semantics match what we want (terminate flag, before/after hooks), but taking it adds a dependency and a different Bedrock API for little code saved. Copy the pattern, not the package.

### 1.5 Bedrock AgentCore and Bedrock Agents

- **AgentCore** is a set of services: Harness, Runtime, Memory, Gateway, Identity, Code Interpreter, Browser, Observability, Policy, Evaluations and more ([overview](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/what-is-bedrock-agentcore.html)).
- **Harness** is a managed loop powered by Strands: you declare model, prompt and tools; each session runs in its own microVM; GA with no separate charge ([harness](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/harness.html)). Tools: remote MCP, Gateway, Browser, Code Interpreter, and inline functions that "execute on the client side": the harness pauses, returns the call, and resumes with your result ([tools](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/harness-tools.html)). If `allowedTools` is omitted it uses "the current recommended built-in tool set", which includes `shell` and file tools and adds about 3,000 input tokens to each request (same page). The default system prompt tells the agent to "keep working until the task is fully resolved" ([models](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/harness-models.html)): the opposite of "end the turn on a question" unless overridden.
- Control hooks: Lambda hooks `before_invocation`, `before_tool_call` (a `deny` skips the call and the loop continues), `after_tool_call`, `after_invocation` ([hooks](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/harness-lifecycle-hooks.html)). Harness-vs-Runtime table: inline/client tools need custom code, and framework choice is "No" ([comparison](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/harness-vs-runtime.html)). Claude IDs use `converse_stream` ([models](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/harness-models.html)). Harness is available in Frankfurt ([regions](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/agentcore-regions.html)).
- **Runtime** hosts any code: HTTP contract on port 8080 with `/invocations`, SSE or WebSocket ([service contract](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-service-contract.html)); an ARM64 container pushed to ECR ([comparison](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/harness-vs-runtime.html)). Optional deployment target; not needed for the loop.
- **Bedrock Agents (classic)**: "You can no longer sign up"; existing users only ([doc](https://docs.aws.amazon.com/bedrock/latest/userguide/agents.html)). Excluded.
- Fit: the harness trades control for convenience, and every tool of ours would be an inline function (one client round trip each). Verdict: not for the loop. Code Interpreter is relevant only as a sandbox (section 2).

### 1.6 Strands Agents (TypeScript)

- `@strands-agents/sdk`, Node 22+, Zod tools via `tool({name, description, inputSchema, callback})`, hooks, steering, `structuredOutputSchema` with automatic retry and `StructuredOutputError`, `agent.stream()`. Default provider is Bedrock; Anthropic is also named ([sdk-typescript README](https://github.com/strands-agents/sdk-typescript), [docs](https://strandsagents.com/latest/documentation/docs/)).
- The TypeScript repo was archived on 2026-06-03 and moved to the `strands-agents/harness-sdk` monorepo ([sdk-typescript](https://github.com/strands-agents/sdk-typescript), [harness-sdk](https://github.com/strands-agents/harness-sdk)). The docs page lists TypeScript v1.25.0 vs Python v1.65.0 and fewer providers ("1+" vs "5+") ([docs](https://strandsagents.com/latest/documentation/docs/)). Not found: which Bedrock API its TS Bedrock provider calls, and whether it supports Mantle.
- Fit: capable, but a framework to learn plus an unverified Bedrock path, in a 20-hour build. Skip.

### 1.7 Decision

Hand-written manual loop on Mantle for the tutor; tool runner or plain `messages.parse` for sub-agents; copy the reference tutor's patterns (terminal question tool, `beforeToolCall` guard, stateless per-turn rebuild, injectable model function for tests) without its packages. Reasons: control, zero new dependencies, same SDK already in the repo.

---

## 2. Static tool calling vs sandboxed execution

Principle: a tool that only validates a JSON payload and returns data needs no code execution. Only AI-written code that must run needs isolation.

### 2.1 Per-capability decision

| Capability | Code execution? | Shape |
|---|---|---|
| Show a library visual with parameters | No | `show_visual({component, props})`; props validated by a per-component Zod schema; the client renders a React component. Non-terminal, UI effect only |
| Ask a quiz or open question | No | Terminal tool (`ask_check` / `ask_question`). MCQ graded in code; for open questions the model commits `correctAnswer` before it sees the student's words (the reference tutor's explain tool, per the earlier map) |
| Read course material | No | `read_material({docId, query})` over text extracted at upload; returns JSON-wrapped chunks with a source label. No filesystem tools: the reference tutor exposes `read/ls/find/grep` over files (per the earlier map); we do not need that surface |
| Update the roadmap | No | The tool handler validates and applies; the model never edits stored state. The reference tutor's plan-initialisation tool parses to a tree, rejects duplicate ids, missing endpoints and cycles, and returns the problem list so the model retries (local source) |
| Write or update a concept note | No | `upsert_concept_note` takes structured fields (summary, misconceptions, links); code renders the markdown file; links are checked against existing concept ids; the model never sees a path |
| Grade a practice answer | No sandbox; one model call | Grader sub-agent with structured output (as `server/llm.ts` does today). Numeric or symbolic equivalence checks can live in server code. A sandbox is only needed if answers are code to run: not found in the product decisions (S19 limits exams to uploaded past exams) |
| Generate a NEW visual | Yes, only here | See 2.2 |

Schema limits that matter for the visual props: structured outputs and strict tool use do not support numeric bounds (`minimum`, `maximum`), string length bounds, recursive schemas or `oneOf`; `additionalProperties: false` is required ([structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)). So ranges ("slider between 0 and 10") must be re-checked in Zod after the call, and a violation returned as an `is_error` tool result.

### 2.2 When the library lacks a visual: avoid code first

Three ways, in increasing risk:

1. **Declarative scene spec (data, not code).** The model emits JSON for a fixed vocabulary (axes, function plot, vector, point, slider, timeline) and a React renderer draws it. Candidates for the renderer: [Mafs](https://mafs.dev/) ("React components for interactive math", declarative; licence not stated on the page) or your own SVG components. [Motion Canvas](https://motioncanvas.io/docs/) is "a TypeScript library that uses generators to program animations" plus an editor; browser embedding is not covered on the page I fetched.
2. **AI-written HTML/JS in a sandboxed iframe**, the reference tutor's demo pattern: a builder sub-agent with a write tool and a run tool, headless Chromium check that reports console errors and failed requests, up to 24 steps, code re-verifies before delivery; delivered in an iframe with `sandbox="allow-scripts"` and a resize/error bridge (per the earlier map; local source).
3. **Rendered video (Manim).** Heaviest. Manim installs with `pip install manim`; a community Docker image `manimcommunity/manim` exists ([install](https://docs.manim.community/en/stable/installation.html)). The page I fetched does not list system dependencies or render times. Not found: Manim render time per minute of video. Remotion, a different tool, self-reports an ~80 s trailer in ~15 s on Lambda ([Remotion](https://remotion.dev/docs/lambda/optimizing-speed), vendor figure).

### 2.3 Sandbox options (for option 2 or 3 above)

| Option | Isolation and security | Latency | Cost and ops |
|---|---|---|---|
| Browser iframe `sandbox="allow-scripts"` via `srcdoc`, no `allow-same-origin` | Opaque origin; MDN warns that `allow-scripts` plus `allow-same-origin` on a same-origin document "lets the embedded document remove the `sandbox` attribute" ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe#sandbox)). The `sandbox` attribute does not by itself stop network requests (inference). Add a CSP: `connect-src 'none'` restricts `fetch`, XHR, WebSocket, EventSource and `sendBeacon` ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src)). The `iframe` `csp` attribute is experimental with limited availability ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/HTMLIFrameElement/csp)), so inject a CSP `<meta>` into the document (not verified on those pages). An infinite loop can still freeze the tab (inference) | None server-side; renders instantly | Free; no infrastructure. Pair with a headless pre-flight (the reference tutor does) so a broken widget never reaches the student |
| AgentCore Code Interpreter | "Isolated sandbox"; Python, JavaScript, TypeScript; sessions default to 15 minutes; network modes Sandbox or Public; inline upload up to 100 MB ([tool](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/code-interpreter-tool.html), [sessions](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/code-interpreter-resource-session-management.html)). Available in Frankfurt ([regions](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/agentcore-regions.html)) | Session start time: not found. Whether Manim, ffmpeg or LaTeX are preinstalled: not found | Pay per use; needs an execution role and the AgentCore API; a new moving part |
| Lambda container image | Per-invocation isolation (Lambda quotas page does not discuss the security model). Image up to 10 GB, memory up to 10,240 MB, timeout 30 minutes, `/tmp` up to 10,240 MB, default concurrency 1,000 ([quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html)) | Container cold start: not found | Fits a one-shot render job; needs ECR image build |
| Docker on EC2 | "Setup dependent"; gVisor "excellent (with correct setup)", Firecracker VMs "excellent", with medium/high and high overhead ([secure deployment](https://code.claude.com/docs/en/agent-sdk/secure-deployment)). Hardened flags from the same page: `--cap-drop ALL`, `--read-only`, `--network none`, memory/CPU/pid limits | Container start: not found | You own patching and isolation; fine for a demo box, weakest default |
| E2B | "A fast, secure Linux VM created on demand", pause/resume ([docs](https://docs.e2b.dev/)). Default 2 vCPU / 4 GiB at $0.000014 per vCPU-second and $0.0000045 per GiB-second, about $0.166 per hour; Hobby: one-time $100 credit, 10 concurrent sandboxes, 1 hour session cap ([pricing](https://e2b.dev/pricing)) | Startup time: not stated on either page | Third-party account and key, code leaves AWS; easiest API to run arbitrary code |

Recommendation: no server-side sandbox in the MVP. Library components plus declarative scene specs cover the demo. Add the iframe path (with CSP and headless pre-flight) as a stretch. Choose Code Interpreter or Lambda only if a Manim video is committed to the pitch, and prove Manim renders there first (not found: dependencies).

---

## 3. Permissions and control

### 3.1 Per-mode tool allowlists

- Build the tool list in code per mode (`toolsFor(mode)`); the model only sees those definitions. The reference tutor does this on purpose: prober, teacher and practice agents have different tools and different tool names, because a shared name made models carry the probe call shape into teaching (per the earlier map). Also guard at execution time: if a returned `tool_use.name` is not in the current mode's set, return an `is_error` result. I did not verify whether the API rejects a call to an undeclared tool, so the guard stays.
- Equivalents elsewhere, for reference: Agent SDK `tools: []` plus MCP ([custom tools](https://code.claude.com/docs/en/agent-sdk/custom-tools)); AgentCore harness `allowedTools` ([tools](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/harness-tools.html)).

### 3.2 Enforce behaviour in code, not in the prompt

The constraint: `tool_choice` `any` and `tool` return a 400 on Claude Fable 5.2, Opus 5.5, Sonnet 5.5 (and Fable/Mythos 5.1); `auto` and `none` still work. Opus 5 and Haiku 5.5 accept forced tool use ([define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools)). The doc's alternatives are `auto` plus `strict: true`, or structured outputs. So:

- **A turn must end in a question.** Mark question tools terminal: the tool result ends the loop (the reference tutor's question result returns `terminate: true`; a `finishTurn` stopper also covers a question mixed with other calls in one batch, local source). If the model finishes with text only, your loop injects a steer message and retries, at most twice, then falls back to a UI "Continue" button. The reference tutor's narration guard is the same idea: `beforeToolCall` returns `{block: true, reason}` at most twice per run (local source).
- **Do not rely on prompt rules for cadence.** the reference tutor's "check after every step" rule is prompt-only; the map found no counter, validator or state machine for it (per the earlier map). A per-turn counter in our loop closes that gap.
- **Rate of questions.** One question tool call per turn (a second one gets an error result); a counter of consecutive questions without explanation; when it exceeds N, append a mid-conversation system message. Mid-conversation `role: "system"` messages preserve the cached prefix and are the injection-safe operator channel; supported on Bedrock for Opus 5.5, Sonnet 5.5 and Haiku 5.5 ([claude-api skill, `shared/platform-availability.md`, local](https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages)).
- **Turn envelope with structured output (alternative).** Constrain the final reply to a fixed JSON envelope with `output_config.format`; decoding is constrained, "no retries needed for schema violations", and it combines with strict tool use in one request ([structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)). Caveats from the same page: the first use of a schema pays grammar-compile latency, compiled grammars are cached 24 hours, the cache is invalidated when the schema or the tool set changes, and changing `output_config.format` invalidates the prompt cache for that conversation thread. Consequence for our code: `server/llm.ts` builds a per-question enum schema (`gradeSchema(q)`, local), so each new question pays a compile. Keep schemas static and check ids in Zod.
- **Roadmap changes only through a validated tool.** The tutor never edits the roadmap. It calls a non-terminal `flag_struggle({conceptId, evidence})`; code then runs a roadmap-adapter call that returns proposed additions as structured output; code validates (ids exist, no cycle, cap per session) and applies. The student sees a visible diff with the reason.
- **Never reveal answers in Socratic mode.** The earlier Kai design hid the key from the tutor. A lecture tutor cannot ask good questions without the material, so here hiding is not enough (inference). Enforce by: (a) the grader sub-agent holds the key and the tutor receives only claim ids and verdict classes, never claim text; (b) an output check against key-claim strings (the repo already does code-side leak replacement in `server/assess.ts`, per `CLAUDE.md`), with a Haiku judge for paraphrases as an option; (c) a hint ladder kept as state in code, advancing only on student request (the reference tutor's practice rungs R0 to R5, per the earlier map); (d) commit-before-grade for open questions.

### 3.3 Prompt injection from uploaded slides and student text

Anthropic's guidance for indirect injection ([mitigate jailbreaks](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks)):

- Put untrusted content only in `tool_result` blocks, never in `system` or plain user text.
- Say what the content is and where it came from; state the untrusted-content policy in the system prompt.
- JSON-encode third-party strings (JSON escaping gives unambiguous delimiters).
- Do not put your own instructions in tool results; use a user turn after them, or a mid-conversation system message.
- Least privilege: no secrets, sandboxed tools, narrow permissions.
- Screen tool outputs with a small classifier (Haiku 5.5 with structured output); treat `stop_reason: "refusal"` from the screen as a positive.
- Red-team with poisoned documents before deployment.

Findings that change the plan:

- The Bedrock Guardrails prompt-attack filter "does not evaluate tool results" and needs tagged user input on `InvokeModel` ([doc](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-prompt-attack.html)). It cannot cover slide text delivered through tools. Whether Guardrails work on the Mantle endpoint: not found.
- Apply the screen once per uploaded document at extraction time, not per turn: cost is one Haiku call per document, and the result lives next to the extracted text.
- The blast radius of a successful injection is whatever the tools can do. Our tools have no network, no paths, and write only through validators, so the worst case is a wrong note or roadmap suggestion, which the visible diff and an undo catch (inference).
- Student answers are untrusted too: keep the `<student_answer>` tag pattern already in `server/llm.ts` (local).
- Render concept-note markdown through a sanitizer and block remote images (inference; no source fetched).

---

## 4. Architecture sketch

### 4.1 Where the loop runs

The team settled "Electron only for now" (S17 in `decisions-and-questions.md`, local), so there is no live URL for judges. Write one TypeScript core (`runTurn(mode, state, input, emit)`) with no host assumptions, and mount it in either host:

- **Local (default).** Electron main process, or the existing Hono app on localhost spawned by Electron. Reply's keys stay in the process environment; storage is a folder of markdown plus JSON files (the reference tutor stores plain files the same way, per the earlier map). Zero infrastructure.
- **EC2 (if a URL is wanted later).** One Node process serves `dist/` and `/api` today (`pnpm build && pnpm start`, `CLAUDE.md`), so this is no new work. SSE with Hono `streamSSE` (`writeSSE`, `stream.aborted`) ([Hono streaming](https://hono.dev/docs/helpers/streaming)). EC2 small/mid without GPU is allowed by the brief.
- **Lambda.** Node response streaming works through a Function URL with `InvokeMode.RESPONSE_STREAM` and `streamHandle(app)` from `@hono/aws-lambda` ([Hono on Lambda](https://hono.dev/docs/getting-started/aws-lambda)). Limits: 200 MB per streamed response, timeout 30 minutes ([quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html)); streaming not available for Function URLs inside a VPC; streamed responses are not stopped when the client disconnects and you pay the full duration; not available in all regions ([streaming](https://docs.aws.amazon.com/lambda/latest/dg/configuration-response-streaming.html)). A stateless per-turn loop suits Lambda, but it adds CDK and a failure mode to debug live. Prefer EC2 if a cloud host is needed.
- **AgentCore Runtime** is a third option (ARM64 image in ECR, `/invocations` over SSE); extra steps for no gain here.

Turn protocol (stateless, as the reference tutor): `POST /api/turn {sessionId, action}` loads the transcript, runs the loop, streams SSE events (`text_delta`, `show_visual`, `question`, `roadmap_diff`, `note_diff`, `turn_end`), persists, and returns. A terminal question ends the turn; the student's answer arrives as the next POST and becomes that call's `tool_result`.

### 4.2 State

- Markdown notes: one file per concept (S15), key `students/{id}/notes/{conceptId}.md`. S3 gives strong read-after-write consistency and atomic single-key updates, but no object locking for concurrent writers and no atomic multi-key updates ([S3](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html)); one writer per student is enough here.
- Uploads and extracted text: `courses/{id}/uploads/` and `.../text/{docId}.json`.
- Roadmap and progress: one JSON document per student and lecture. DynamoDB has no practical table size limit ([quotas](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/ServiceQuotas.html)); the per-item size limit was not in the text I fetched, so check it before storing transcripts there. Keep transcripts in S3 JSON (the reference tutor stores one JSON file per chat).
- Recommendation: put all of it behind a `Store` interface with a local-disk implementation first. DynamoDB gives four people nothing in 20 hours that files or S3 do not. Add S3 only with a cloud host.

### 4.3 Sub-agent split

All of these are single calls with structured output except the tutor loop and the visual builder:

| Agent | Shape | Model tier (see 4.4) |
|---|---|---|
| Tutor (per mode) | Manual loop, tools by mode | Sonnet 5.5, or Opus 5.5 if access and budget allow |
| Grader | One structured call; holds the key | Sonnet 5.5 or Haiku 5.5 |
| Roadmap adapter | One structured call after `flag_struggle`; code applies | Sonnet 5.5 |
| Note writer | One structured call at session end; code renders markdown | Sonnet 5.5 |
| Upload screen | One structured call per document | Haiku 5.5 |
| Visual builder | Write, run, fix loop (stretch) | Sonnet 5.5 |

### 4.4 Cost and latency per turn

- Prices per MTok. Opus 5.5: $4 input, $20 output, cache read $0.20 (0.05x), 5-minute write $5, 1-hour write $8. Sonnet 5.5: $2, $10, read $0.10, write $2.50 / $4. Haiku 5.5 (up to 100K tokens): $0.10, $0.50, read $0.01, write $0.125 / $0.20. Cache minimum is 512 tokens; default TTL 5 minutes, 1-hour optional ([prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching); output prices from the claude-api skill model table, local). These are Anthropic first-party rates. The AWS pricing page text I extracted did not list Claude prices, so Bedrock prices are **not verified**; per-model cache minimums on Mantle are also deferred to AWS docs ([pricing](https://aws.amazon.com/bedrock/pricing/)).
- Estimate (my assumption, not measured): cached prefix 10K tokens (tools, system prompt, roadmap, concept context), 1.5K new input, 1K output including thinking. Per model call: Sonnet 5.5 about $0.014 (0.001 + 0.003 + 0.010); Opus 5.5 about $0.028 (0.002 + 0.006 + 0.020); Haiku 5.5 about $0.0005. A tutor turn with one tool round trip is two calls: about $0.03 on Sonnet, $0.06 on Opus. A first call in a session writes the cache once (Sonnet 5-minute write on 10K tokens: $0.025); use the 1-hour TTL for sessions where students pause.
- Thinking cannot be disabled on Opus 5.5 (a 400); on Sonnet 5.5 `disabled` is a 400 and `between_tools` is the off-switch (claude-api skill, `SKILL.md` model sections, local; not re-fetched from the platform docs). Set `output_config.effort` to `low` for tutor turns and test; Opus 5.5 defaults to `medium`. Fast mode is not available on Bedrock (skill `shared/platform-availability.md`, local).
- Latency: **not measured**; no official time-to-first-token or tokens-per-second figures were found in the docs I fetched. Structure: a turn is N sequential model calls, each TTFT plus generation time; the question tool arrives at the end of generation. `eager_input_streaming` can stream tool inputs, but older Bedrock deployments have returned a 400 on that field (skill `shared/platform-availability.md`, local), so test it. Before the build, spend about $0.05 on a probe: 10 calls each for Opus 5.5, Sonnet 5.5 and Haiku 5.5 on Mantle in the team's region, recording TTFT and total time.

---

## 5. Recommendation for 20 hours, 4 people

### 5.1 Decisions

1. Manual loop on `AnthropicBedrockMantle`; Zod tool schemas with `strict: true`; one function per turn: `runTurn(mode, state, input, emit)`. The model call is an injected function so tests run offline with a scripted fake model (the reference tutor does this: "Engines are injectable so tests can pass a scripted faux engine", in its agent source). No `package.json` change needed (it belongs to role A).
2. All capabilities static; one deterministic validator per behaviour in section 3.2; iframe widget path as a stretch, Manim only if proven.
3. Model access check before anything else: list which of Opus 5.5, Sonnet 5.5, Haiku 5.5, Sonnet 5 the Reply keys can invoke; set the default to what works (`BEDROCK_MODEL`).

### 5.2 Minimal tool set per mode (tutor-visible: 8 tools)

- **Explain:** `read_material` (read-only), `show_visual` (non-terminal), `ask_check` (terminal, MCQ or open, correct answer committed in the call), `flag_struggle` (non-terminal).
- **Socratic:** `read_material`, `ask_question` (terminal), `grade_reply` (calls the grader; returns claim ids and verdict classes only, never claim text), `flag_struggle`.
- **Practice:** `present_problem` (terminal; renders an uploaded exam problem verbatim, per S19), `grade_answer` (grader with the uploaded solution), `give_hint` (one rung per student request; the ladder lives in code), `flag_struggle`.
- **Outside the tutor loop (no model-visible tool):** roadmap adapter, note writer (`upsert_concept_note`), upload screen, visual builder.

### 5.3 Build order (wall clock)

- H0 to H2: contracts for tool schemas and events; `runTurn` with scripted fake model; one terminal tool end to end. Run the model-access check and the latency probe in parallel.
- H2 to H8, parallel lanes: (1) Explain tools and visual components; (2) Socratic and grader; (3) Practice and exam text extraction; (4) upload, text extraction, injection screen, note writer.
- H8 to H14: roadmap adapter and visible diff; SSE and UI wiring; concept-note rendering.
- H14 to H18: injection and guard tests; visual builder only if time remains.
- H18 to H20: freeze, demo script, rehearsal.

### 5.4 Controls owed (one failing check per behaviour)

Each guard needs one scripted-model test shown failing with the guard disabled, and passing with it on: (a) model ends a turn with no question; (b) two questions in one turn; (c) a Socratic reply containing a key-claim string; (d) a roadmap edit that creates a cycle; (e) a poisoned slide chunk that says to call a tool or reveal the key; (f) a call to a tool outside the current mode. Reuse one harness for all six.

### 5.5 Open items

- Per-account model access and the team's region (not found).
- Measured latency and real Bedrock prices (not found).
- `eager_input_streaming` on Mantle (older Bedrock deployments returned a 400).
- Guardrails on Mantle (not found).
- Manim dependencies in Code Interpreter or Lambda (not found); a Manim video also contradicts the team's own note that Manim-style video is unreliable (Q11 in `decisions-and-questions.md`, local).
- PDF text extraction: the reference tutor uses `pdfjs-dist` and has no OCR (per the earlier map); reuse that approach for slides and exams.
