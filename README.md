# Prove It

**Explain it. Get challenged. Know what you actually know.**

hackaTUM 2026 · Reply Student Tech Clash: *AI on Campus DE* (brief: [`challenges/reply-ai-on-campus/challenge.md`](challenges/reply-ai-on-campus/challenge.md)).

> **Status (2026-11-27):** the idea below is a scaffold, not the team's decision yet. We choose the direction and problem in [`docs/path-analysis.md`](docs/path-analysis.md); roles are in [`docs/roles.md`](docs/roles.md) and decisions in [`docs/decisions.md`](docs/decisions.md).

## The problem
Second-semester informatics students at TUM can often *run* an algorithm by hand (Dijkstra, Bellman-Ford, hashing) but can't explain *why* it works or when it breaks. Practice sheets and auto-graded quizzes only check final answers, so the gap stays invisible until the exam. Students also misjudge their own readiness: feeling sure is not the same as knowing.

- **Target learner:** a 2nd-semester student preparing for the GAD (Algorithms & Data Structures) exam, practising alone in the evenings of the last week before the exam.
- **Learning goal:** explain *why* core algorithms work and where they fail, in your own words, the way an oral examiner would expect.

## How it works
**Challenge → action → feedback → reflection → progress**

1. **Challenge.** A conceptual question, e.g. "Why can Dijkstra return wrong distances with negative edge weights?" First the student rates their confidence (1–5).
2. **Action.** The student writes an explanation in their own words.
3. **Feedback.** An AI examiner maps the explanation onto **key claims written by the teaching team** and shows which are covered, partly there or missing (missing ones show only a hint label, not the answer). It flags known misconceptions.
4. **Follow-up.** The examiner asks **one Socratic question** about the weakest link. It never gives the answer. The student answers, gets re-assessed, and gets at most 2 follow-ups.
5. **Reflection.** All key claims are revealed, and the student writes what they had wrong.
6. **Progress & adaptation.** Mastery per concept, plus **calibration**: the gap between stated confidence and first-answer score. The next question adapts: it confronts a misconception, goes harder after a strong answer, or retries the same level after a weak one.

### Role of the AI
The model does what a rule-based system can't: it judges whether a free-form explanation actually expresses an idea, and it phrases a targeted question. **Everything else is code** (`server/assess.ts`):
- the score is computed from claim statuses, never taken from the model;
- a "covered" verdict must quote the student verbatim, otherwise it is downgraded to "partial";
- code decides *whether* there is a follow-up; a follow-up that restates a key claim is replaced by an authored probe;
- invalid output is retried once, then falls back to an offline keyword grader (shown as such in the UI).

Model output is schema-constrained (structured outputs) and validated with Zod before use.

## Run it

```bash
pnpm install
cp .env.example .env    # DEMO_MODE=true by default: no AWS needed
pnpm dev                # http://localhost:5173
```

Live AI examiner: set `DEMO_MODE=false` and provide AWS credentials (env vars or `aws configure`) with Bedrock access. Optionally set `BEDROCK_MODEL` / `AWS_REGION`.

| Command | What it does |
|---|---|
| `pnpm dev` | Vite (:5173) + API (:8797) with `/api` proxy |
| `pnpm check` | lint + typecheck + tests + build (same as CI) |
| `pnpm build && pnpm start` | production: one Node process serves the app and the API |

## Demo steps (≈ 90 s)
1. Pick confidence **4 – Fairly sure**, click **weak answer**, then **Submit**.
2. See 1/3 key ideas, the "loops forever" misconception, and the examiner's follow-up.
3. Answer the follow-up (e.g. "With non-negative weights a path can only get longer, so a later path to a settled node cannot be shorter.") and watch the score rise.
4. Finish the round, write a one-line reflection, and click **Next question**. The progress panel shows overconfidence, and the next question targets the misconception (Bellman-Ford).
5. Second outcome: on any question, choose **strong answer**. There is no follow-up, the round completes, and the next question is harder.

## What is functional vs simulated

| Part | Status |
|---|---|
| Question → answer → feedback → follow-up → reflection → next | Functional |
| AI grading + follow-up (Claude on Amazon Bedrock) | Functional with `DEMO_MODE=false` and AWS access |
| Offline grading (`DEMO_MODE=true` / fallback) | Functional, keyword-based (deliberately simpler; labelled in the UI) |
| Adaptation (`selectNext`), mastery, calibration | Functional, rule-based in `src/lib/learning.ts` |
| Question bank | 5 hand-written GAD questions (our own content, not lecture material) |
| Progress storage | Browser `localStorage` only; no accounts |
| Lecturer view | Not built (pitch mock only) |

## Architecture

```
Browser (React) ── /api ──▶ Hono server ──▶ assess.ts ──▶ llm.ts ──▶ Claude on Bedrock
   │  useLearnerState          │              │  guardrails   (structured output, Zod)
   │  selectNext (adaptation)  │              └─ heuristic.ts (DEMO_MODE / fallback)
   └─ localStorage             └─ questions.ts (key claims stay server-side)
```

Shared contract: [`src/types/contracts.ts`](src/types/contracts.ts). Team conventions: [`CLAUDE.md`](CLAUDE.md). Plan and cut list: [`TASKS.md`](TASKS.md). Testing notes: [`docs/playtests.md`](docs/playtests.md).

## Risks we considered
- **Data:** no accounts and nothing stored server-side; learner answers are sent to Bedrock in the configured AWS region (EU by default) and logged only as statuses and scores.
- **Availability:** if the model is down the night before the exam, offline grading keeps the app usable.
- **Who's left out:** text-first works in quiet libraries and for non-native speakers but is less realistic than a spoken oral exam; voice is future work.

## Collaboration

- [gonnzalofr/hackaTUM-reply-collab](https://github.com/gonnzalofr/hackaTUM-reply-collab) is a read-only mirror of `main` here. It is overwritten on every push to `main`.
- All work happens on branches (in either repo) and reaches `main` only through a pull request.
- Never commit or push to `main` in the copy.
- Pull requests in the copy are reviewed and imported into this repo as one squashed commit (the "Import collab branch" workflow or `scripts/import-collab.sh`).
