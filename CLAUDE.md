# Project Guidelines (hackaTUM 2026 · Reply "AI on Campus DE")

Brief and rubric: https://studentclash.reply.com/challenges/AI_on_Campus_DE.html (Creativity 40%, Impact 20%, Technical 20%, Presentation 20%; 3-minute pitch).
Reply's decks for this event live in `docs/reply/` (reference only; never edit them):
- `01_HackaTUM_2026_Pitch_Reply.pdf`, the kickoff deck. Its track taglines are the language judges will listen for. We sit on **Assessment, "Show Your Reasoning, Not Just Your Output"**, and **Learning, "Don't Just Solve It. Learn It!"** (AI that helps "without taking over the thinking"). Use those phrases in the pitch.
- `02_Reply_DeepDive.pdf` (searchable transcription in `deep-dive.md`), Reply's company intro plus the technical setup: AWS (Bedrock, SageMaker, Lambda, EC2 small/mid only with no GPUs, S3, DynamoDB, etc. in the team's region) and OpenRouter access. AI keys come from the Reply desk on Saturday, 9:00–20:00. Examples live in https://github.com/DataReply/makeathon. Never commit AWS keys or other secrets.

## Goal & primary demo journey
- Who owns which role: `docs/roles.md`. Why things are the way they are: `docs/decisions.md`.
- **User:** 2nd-semester TUM informatics student, the week before the GAD (Algorithms & Data Structures) exam.
- **Problem:** they can run algorithms by hand but can't explain *why* they work; practice sheets only check final answers.
- **Product, "Vitruvian" (Teach Kai):** the student learns by *teaching*. Kai, an AI study buddy, opens each round with a confidently wrong take (a planted misconception the teaching team wrote). The student has to set Kai straight. Behind Kai, a hidden grader checks the explanation against key claims the teaching team wrote; Kai then asks one confused follow-up about the weakest link. Kai never knows or gives the answer. Confidence is asked up front so we can show calibration ("do you know when you know?"), and we track whether the student spotted Kai's mistake unprompted.
- **Demo path:** pick confidence 4 → send the weak reply (it agrees with Kai) → Kai's notes show the mistake reinforced plus the claim checklist → Kai doubles down with a case that doesn't fit → the student corrects Kai → the mistake is struck through, score rises → reflect → progress panel shows overconfidence → next question targets the misconception (Dijkstra + negative edges). Then send the strong reply: Kai's mistake is spotted at once, no follow-up, and the next question is harder (Bellman-Ford). Pinned by `tests/learning.test.ts` → "demo journey".
- **Live URL:** `[pending: C]`

## Stack & commands
- **Stack:** Vite + React 19 + TypeScript + Tailwind v4 (UI) · Hono on Node (API, `server/`) · Zod contracts · Vitest · oxlint
- **AI:** Claude on Amazon Bedrock via the official `@anthropic-ai/bedrock-sdk` (`AnthropicBedrockMantle`), structured output with `messages.parse` + `zodOutputFormat`. Default model `anthropic.claude-opus-5-5` (env `BEDROCK_MODEL`).
- **Package manager:** pnpm 12 (pinned in `packageManager`), Node ≥ 22
- **Dev:** `pnpm dev` (Vite on :5173 + API on :8797; Vite proxies `/api`)
- **Verify all (run before every merge):** `pnpm check` = lint + typecheck + test + build (same steps as CI)
- **Prod:** `pnpm build && pnpm start` (one Node process serves `dist/` and `/api`; respects `PORT`)
- **Demo mode:** `DEMO_MODE=true` (the default) grades offline with keywords, so no AWS is needed. Set `DEMO_MODE=false` plus AWS credentials for the live AI (Kai + hidden grader).
- **Optional Visuals toolchain (Python/Docker):** pre-rendered Manim Community assets live in `public/visuals/` (`./visuals/render.sh` rebuilds them via pinned Docker digest; `visuals/render_template.py` is a standalone prototype CLI not yet wired to `server/`). Not required for `pnpm dev` or `pnpm check`.
- **Default route:** `/` defaults to `Teach Kai (Socratic)` (`#socratic`); `#visuals` opens the Pre-Lecture Visual Studio.

## Module ownership
Stay inside your directories. Ask the owner before touching theirs.
- **A (Integration, contracts, pitch):** `src/types/contracts.ts`, `src/types/knowledgeGraph.ts`, `src/lib/learning.ts` (scoring, calibration, `selectNext` adaptation), `src/lib/knowledgeGraph.ts` (student graph overlay + graph-aware adaptation), `CLAUDE.md`, `TASKS.md`, `README.md`, `docs/pitch*`
- **B (UI & flow):** `src/App.tsx`, `src/components/`, `src/hooks/`, `src/lib/api.ts`, `src/index.css`
- **C (Server, AI, deploy):** `server/` (`env.ts`, `llm.ts` prompt + Bedrock call, `assess.ts` guardrails, `app.ts` routes, `heuristic.ts`), `.env.example`, hosting config
- **D (Content, tests, QA):** `src/mocks/questions.ts` (question bank, key claims, keywords, examples), `src/mocks/graph.ts` (domain knowledge graph), `tests/`, `docs/playtests.md`
- **Visual + Interactive (Gonzalo):** `visuals/`, `public/visuals/`, `src/visuals/`, `docs/visual-cookbook.md`, `tests/visuals.test.ts`

## DO NOT EDIT without asking Teammate A
- `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` (new dependency → ask A)
- `src/types/contracts.ts`, `src/types/knowledgeGraph.ts` (contract change → ask A; UI + server must change together)
- `vite.config.ts`, `vitest.config.ts`, `tsconfig*.json`, `.oxlintrc.json`, `index.html`, `src/main.tsx`
- `.github/workflows/*`
- `docs/reply/**` (reference only)

## Interface, AI & fallback rules
- UI and server import shared types and schemas from `src/types/contracts.ts` only (server-side validation of the curriculum graph may also import `PublicKnowledgeGraphSchema` from `src/types/knowledgeGraph.ts` so Zod graph schemas stay out of the browser bundle).
- **`src/mocks/questions.ts` and `src/mocks/graph.ts` are server-only.** They hold the answers and full question-bank bindings. The UI gets `PublicQuestion`s from `GET /api/questions` and the stripped `PublicKnowledgeGraph` from `GET /api/graph`. Never import either from `src/components` or `src/App.tsx`. Never expose key-claim texts, misconception corrections, probes, or non-planted misconception texts to the client (`pnpm build` + a grep of `dist/` and `tests/knowledgeGraph.test.ts` are the checks).
- Keep all AWS/Bedrock calls in `server/`. Never put secrets in `VITE_*` vars, and never commit `.env`.
- The model only classifies against our claims and phrases Kai's follow-up. **Code decides** the score, Kai's belief status, whether there is a follow-up and what it targets, evidence validity, leak replacement (key claims *and* misconception corrections), and what is revealed when (`server/assess.ts`). Kai's in-character reactions are derived from the assessment in the UI, never generated. Keep it that way; it is our "guardrails in code" story.
- Every model failure must degrade to the offline grader (`source: "fallback"`), never to a blank screen.
- Learner progress lives in `localStorage` (`useLearnerState`). Wrap storage access in try/catch.

## AWS rules (from the event, binding)
- **Region `eu-west-1` only.** The team's services only work there (default `AWS_REGION` in `server/env.ts`).
- **Prefix everything you create with `team18-`**, especially global names: IAM roles and policies, S3 buckets, CloudFront.
- **Bedrock is EU only.** Use EU routing: on `bedrock-runtime`, use the `eu.` inference profiles (e.g. `eu.amazon.nova-lite-v1:0`). Our Mantle client in `eu-west-1` takes `anthropic.claude-*` IDs.
- **Small and mid-size instances only** (EC2, SageMaker, RDS), no GPUs. Databases: RDS MySQL, MariaDB or PostgreSQL.
- **Stop or delete what you don't use.** Access ends with the event and the accounts are wiped, so keep all code in our Git repo.
- **Never commit secrets** (access keys, passwords), not even to a private repo.

## Workflow & AI quota hygiene
- One task from `TASKS.md` at a time on a short-lived branch. Everything reaches `main` through a pull request (see README → Collaboration; `gonnzalofr/hackaTUM-reply-collab` mirrors `main`). The `main` ruleset requires 1 approving review of the latest push plus CI (`App (pnpm check)`, `Shell scripts`), squash only. HackaTum (the review bot) reviews every PR's latest commit, approves it or requests changes, and merges (squash) once CI is green and it has approved that commit. Pushing a fix dismisses the approval and the review reruns. gonnzalofr's own and import PRs can't be self-approved, so they merge via the admin bypass, only after a clean review of that exact commit and green CI. Don't self-merge.
- Do not loop on a failing command without reading the error. Do not refactor files you don't own.
- Sonnet for routine work; escalate to Opus only for hard bugs/architecture. `/clear` between tasks.
- Changing prompts in `server/llm.ts`? Run the live path by hand on both examples of 2 questions and note the result in `docs/playtests.md`.
