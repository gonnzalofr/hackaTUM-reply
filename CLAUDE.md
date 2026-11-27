# Project Guidelines (hackaTUM 2026 · Reply "AI on Campus DE")

Brief and rubric: `challenges/reply-ai-on-campus/challenge.md` (Creativity 40%, Impact 20%, Technical 20%, Presentation 20%; 3-minute pitch).
Reply's kickoff deck for this event: `challenges/reply-ai-on-campus/01_HackaTUM_2026_Pitch_Reply.pdf` (transcribed in `pitch-deck.md` next to it). Its track taglines are the language judges will listen for. We sit on **Assessment, "Show Your Reasoning, Not Just Your Output"**, and **Learning, "Don't Just Solve It. Learn It!"** (AI that helps "without taking over the thinking"). Use those phrases in the pitch.
Ignore the PDF in `challenges/reply-ai-on-campus/makeathon/`: it is the TUM.ai Makeathon deck with a different brief and rubric.
`challenges/` is read-only reference material. Never edit it or import from it.

## Goal & primary demo journey
- **Not confirmed by the team yet.** The direction and problem are being chosen in `docs/path-analysis.md`; the team is at **TU/e** (EE, Applied Physics and Mathematics), not TUM. Roles: `docs/roles.md`. Decisions: `docs/decisions.md`. Until the choice is recorded there, don't build features on the idea below.
- **User:** 2nd-semester TUM informatics student, the week before the GAD (Algorithms & Data Structures) exam.
- **Problem:** they can run algorithms by hand but can't explain *why* they work; practice sheets only check final answers.
- **Product, "Prove It":** the student explains a concept, an AI examiner checks the explanation against key claims the teaching team wrote, then asks one Socratic follow-up on the weakest link. It never gives the answer. Confidence is asked up front so we can show calibration ("do you know when you know?").
- **Demo path:** pick confidence → submit the weak example → see the claim checklist plus a misconception → answer the follow-up → score rises → reflect → progress panel shows overconfidence → next question targets the misconception. Then run the strong example: no follow-up, and the next question is harder.
- **Live URL:** `[pending: C]`

## Stack & commands
- **Stack:** Vite + React 19 + TypeScript + Tailwind v4 (UI) · Hono on Node (API, `server/`) · Zod contracts · Vitest · oxlint
- **AI:** Claude on Amazon Bedrock via the official `@anthropic-ai/bedrock-sdk` (`AnthropicBedrockMantle`), structured output with `messages.parse` + `zodOutputFormat`. Default model `anthropic.claude-opus-5-5` (env `BEDROCK_MODEL`).
- **Package manager:** pnpm 12 (pinned in `packageManager`), Node ≥ 22
- **Dev:** `pnpm dev` (Vite on :5173 + API on :8797; Vite proxies `/api`)
- **Verify all (run before every merge):** `pnpm check` = lint + typecheck + test + build (same steps as CI)
- **Prod:** `pnpm build && pnpm start` (one Node process serves `dist/` and `/api`; respects `PORT`)
- **Demo mode:** `DEMO_MODE=true` (the default) grades offline with keywords, so no AWS is needed. Set `DEMO_MODE=false` plus AWS credentials for the live examiner.

## Module ownership
Stay inside your directories. Ask the owner before touching theirs.
- **A (Integration, contracts, pitch):** `src/types/contracts.ts`, `src/lib/learning.ts` (scoring, calibration, `selectNext` adaptation), `CLAUDE.md`, `TASKS.md`, `README.md`, `docs/pitch*`
- **B (UI & flow):** `src/App.tsx`, `src/components/`, `src/hooks/`, `src/lib/api.ts`, `src/index.css`
- **C (Server, AI, deploy):** `server/` (`env.ts`, `llm.ts` prompt + Bedrock call, `assess.ts` guardrails, `app.ts` routes, `heuristic.ts`), `.env.example`, hosting config
- **D (Content, tests, QA):** `src/mocks/questions.ts` (question bank, key claims, keywords, examples), `tests/`, `docs/playtests.md`

## DO NOT EDIT without asking Teammate A
- `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` (new dependency → ask A)
- `src/types/contracts.ts` (contract change → ask A; UI + server must change together)
- `vite.config.ts`, `vitest.config.ts`, `tsconfig*.json`, `.oxlintrc.json`, `index.html`, `src/main.tsx`
- `.github/workflows/*`
- `challenges/**` (reference only)

## Interface, AI & fallback rules
- UI and server import shared types and schemas from `src/types/contracts.ts` only.
- **`src/mocks/questions.ts` is server-only.** It holds the answers. The UI gets `PublicQuestion`s from `GET /api/questions`. Never import it from `src/components` or `src/App.tsx`. (`pnpm build` + a grep of `dist/` for a claim text is the check.)
- Keep all AWS/Bedrock calls in `server/`. Never put secrets in `VITE_*` vars, and never commit `.env`.
- The model only classifies against our claims and phrases a follow-up. **Code decides** the score, whether there is a follow-up, evidence validity and leak replacement (`server/assess.ts`). Keep it that way; it is our "guardrails in code" story.
- Every model failure must degrade to the offline grader (`source: "fallback"`), never to a blank screen.
- Learner progress lives in `localStorage` (`useLearnerState`). Wrap storage access in try/catch.

## Workflow & AI quota hygiene
- One task from `TASKS.md` at a time on a short-lived branch. Everything reaches `main` through a pull request (see README → Collaboration; `gonnzalofr/hackaTUM-reply-collab` mirrors `main`). Self-merge (squash) once CI is green, provided you stayed in your folders.
- Do not loop on a failing command without reading the error. Do not refactor files you don't own.
- Sonnet for routine work; escalate to Opus only for hard bugs/architecture. `/clear` between tasks.
- Changing prompts in `server/llm.ts`? Run the live path by hand on both examples of 2 questions and note the result in `docs/playtests.md`.
