# Decision log

Newest first. One entry per decision: what, why, and who decided. Open questions are at the bottom until they are decided.

## 2026-11-28: renamed to Socrates

- **The app is called "Socrates"** (replaces "Vitruvian"). Teach Kai stays the concept; Kai stays the classmate's name. The entry below keeps "Vitruvian" as history.

## 2026-11-28: renamed to Vitruvian

- **The app is called "Vitruvian"**, matching the project registered on the hackathon platform. Teach Kai stays the concept; Kai stays the classmate's name. Earlier entries keep the old name "Prove It" as history.

## 2026-11-28: reframe as "Teach Kai"

- **The student teaches a confidently wrong AI classmate (Kai) instead of being examined by an AI.** Why: an "AI examiner that asks Socratic questions" is the obvious entry in this track, and creativity is 40% of the score. Learning by teaching (the protégé effect) is better supported as a learning method and fits both Reply taglines word for word: the student has to *show their reasoning*, and the AI *never takes over the thinking* because Kai doesn't know the answer.
- **The engine stays.** Key claims, guardrails in code, the offline fallback and adaptation are unchanged in spirit. Each question gains Kai's `opening` and a `planted` misconception; the misconception gains a `correction` (revealed only when earned) and a Kai-voice `probe`. Code now also decides Kai's belief status and puts "Kai doubles down" ahead of missing claims.
- **Product name stays "Prove It"** for now; renaming (e.g. "Teach Kai") is open. (Superseded below: renamed to Vitruvian, then Socrates.)
- Proposed in PR `reframe/teach-kai`; the team confirms or reverts before registration closes.

## 2026-11-27: product (team on site)

- **We build "Prove It"** as scaffolded in #3: the problem, target learner, demo journey and stack in `README.md` and `CLAUDE.md`. The teammates on site are engineering it and have the most information, so their direction stands; the brainstorm framework from #4 (`docs/path-analysis.md`) was removed.

## 2026-11-27: kickoff alignment (Daniel)

- **Goal: win the Reply prize.** A bold, specific idea and one complete, polished flow, with a narrow scope. Creativity carries 40% of the score.
- **Testing:** anyone we can find at the venue, plus **AI agents simulating different user profiles** for wider coverage. Simulated results are always labelled as simulated and kept apart from observed ones, because the brief asks us to "distinguish benefits you expect from effects you have actually observed" ([`playtests.md`](playtests.md)).
- **Level 3: one bonus that fits the idea,** started only once the core flow works end to end.
- **Language:** all docs, code and commits in English.

## Open

- **Who takes which role** ([`roles.md`](roles.md)).
- **Rules to confirm with organisers:** AI-assistance policy, whether code written before the event is allowed, repo visibility, and the exact submission format and deadline (also in `TASKS.md` → Blockers).
