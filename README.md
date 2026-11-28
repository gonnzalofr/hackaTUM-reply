# Vitruvian

**You only know it if you can teach it. Set Kai straight.**

hackaTUM 2026 · Reply Student Tech Clash: *AI on Campus DE* (brief: [studentclash.reply.com](https://studentclash.reply.com/challenges/AI_on_Campus_DE.html); Reply's decks: [`docs/reply/`](docs/reply/)).

Team and roles: [`docs/roles.md`](docs/roles.md) · decisions: [`docs/decisions.md`](docs/decisions.md).

## The problem
Second-semester informatics students at TUM can often *run* an algorithm by hand (Dijkstra, Bellman-Ford, hashing) but can't explain *why* it works or when it breaks. Practice sheets and auto-graded quizzes only check final answers, so the gap stays invisible until the exam. Students also misjudge their own readiness: feeling sure is not the same as knowing.

- **Target learner:** a 2nd-semester student preparing for the GAD (Algorithms & Data Structures) exam, practising alone in the evenings of the last week before the exam.
- **Learning goal:** explain *why* core algorithms work and where they fail, in your own words, the way an oral examiner would expect.

## How it works
**Learning by teaching.** Explaining something to a confused peer is one of the most reliable ways to find out whether you understand it (the *protégé effect*). Vitruvian gives every student that peer: **Kai**, an AI study buddy who is confidently wrong.

**Challenge → action → feedback → reflection → progress**

1. **Challenge.** Kai opens with a wrong take that the teaching team planted, e.g. "Dijkstra breaks on negative edges because it loops forever, right?" First the student rates how sure they are that they can set Kai straight (1–5).
2. **Action.** The student explains, in their own words, what Kai got wrong and why.
3. **Feedback: Kai's notes.** A hidden grader maps the explanation onto **key claims written by the teaching team**: which ones Kai now "gets", half gets, or is still lost on (lost ones show only a hint label, not the answer). Kai's planted mistake is shown as *reinforced* (the student agreed with it), *still there*, or *struck through* (corrected).
4. **Follow-up.** Kai asks **one confused question**. If the student agreed with the mistake, Kai doubles down and raises a case that doesn't fit ("I ran it and it stopped, so how can it loop forever?"). Otherwise Kai asks about the weakest missing idea. **Kai never knows the answer**, so the AI can't take over the thinking. At most 2 follow-ups.
5. **Reflection.** Kai's notes are revealed in full, with why the mistake was wrong, and the student writes what Kai's questions made them realise.
6. **Progress & adaptation.** Mastery per concept, **mistakes spotted unprompted**, and **calibration**: the gap between stated confidence and first-answer score. The next question adapts: it confronts any mistake the student went along with, goes harder after a strong reply, or retries the same level after a weak one.

### Role of the AI
The model does what a rule-based system can't: it judges whether a free-form explanation actually expresses an idea (and whether the student agreed with or rejected Kai's mistake), and it phrases Kai's question about *this* student's gap. **Everything else is code** (`server/assess.ts`):
- the score and Kai's belief status are computed from claim statuses, never taken from the model;
- a "covered" verdict must quote the student verbatim, otherwise it is downgraded to "partial";
- code decides *whether* Kai asks again and what it targets first; a question that restates a key claim or a correction is replaced by an authored probe;
- claim texts and corrections reach the browser only once earned or when the round ends;
- Kai's reactions ("Wait, really? So I had that wrong…") are picked in code from the assessment, never generated;
- invalid output is retried once, then falls back to an offline keyword grader (shown as such in the UI). The offline grader understands simple negation, so "it doesn't loop forever" isn't read as agreeing with Kai.

Model output is schema-constrained (structured outputs) and validated with Zod before use.

## Run it

```bash
pnpm install
cp .env.example .env    # DEMO_MODE=true by default: no AWS needed
pnpm dev                # http://localhost:5173
```

Live AI: set `DEMO_MODE=false` and provide AWS credentials (env vars or `aws configure`) with Bedrock access. Optionally set `BEDROCK_MODEL` / `AWS_REGION`.

| Command | What it does |
|---|---|
| `pnpm dev` | Vite (:5173) + API (:8797) with `/api` proxy |
| `pnpm check` | lint + typecheck + tests + build (same as CI) |
| `pnpm build && pnpm start` | production: one Node process serves the app and the API |

## Demo steps (≈ 90 s)
1. Kai: "Dijkstra's priority queue is sorted by edge weight, right?" Pick confidence **4 – Fairly sure**, click **weak reply** (it agrees with Kai), then **Send to Kai**.
2. Kai: "Yes! I knew it." Kai's notes show the mistake *reinforced*. Then Kai doubles down: "…say the cheapest edge hangs off a node that is already really far from the start. Is that really the next-closest node?"
3. Correct Kai: "No, the queue is not ordered by single edges. The key is the tentative distance from the source, the whole path length, and it gets updated with decrease-key when we relax an edge." Kai: "Wait, really? So I had that wrong…" The mistake is struck through and the score rises.
4. Answer Kai's last question, write a one-line reflection, and click **Next question**. The progress panel shows overconfidence, and the next question confronts the same mistake (Dijkstra + negative edges, Kai: "it loops forever").
5. Second outcome: choose **strong reply**. Kai gets it at once, the mistake counts as *spotted on your own*, there is no follow-up, and the next question is harder (Bellman-Ford).

## What is functional vs simulated

| Part | Status |
|---|---|
| Kai's opening → reply → Kai's notes → Kai's follow-up → reflection → next | Functional |
| AI grading + Kai's follow-up (Claude on Amazon Bedrock) | Functional with `DEMO_MODE=false` and AWS access; the Kai prompt has not yet been run live |
| Offline grading (`DEMO_MODE=true` / fallback) | Functional, keyword-based (deliberately simpler; labelled in the UI) |
| Adaptation (`selectNext`), mastery, calibration | Functional, rule-based in `src/lib/learning.ts` |
| Question bank | 5 hand-written GAD questions, each with a planted mistake for Kai (our own content, not lecture material) |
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

- `main` here is the source of truth. Every PR on it is reviewed by the HackaTum bot on its latest commit; it merges once CI is green and the bot has approved that commit, and HackaTum merges it. Pushing a fix dismisses the approval and the review reruns. Don't self-merge. (gonnzalofr's own and import PRs can't be self-approved; they merge via the admin bypass, only after a clean review of that commit and green CI.)
- [gonnzalofr/hackaTUM-reply-collab](https://github.com/gonnzalofr/hackaTUM-reply-collab) ("the copy") is synced from `main` on every push; only the sync can update the copy's `main`, so nobody merges there. The collaborator works there on branches; reviewed PRs are imported here as one squashed commit, merged here, and the copy's PR is closed with a link to the import PR.
- How to push, and what a PR needs: [docs/COLLABORATION.md](docs/COLLABORATION.md).
