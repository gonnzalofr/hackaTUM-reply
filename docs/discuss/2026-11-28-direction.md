# Decisions and open questions (Sat 2026-11-28)

> **Archived copy.** Copied whole from the local file `decisions-and-questions.md` of the session folder, last edit 16:50 on 2026-11-28 (the 17:00 status is its last entry). History, not edited later: superseded items stay marked, so read it with [`../decisions.md`](../decisions.md) and [`../product/`](../product/), which hold what is true now. Files it names live in [`research/`](research/): `research-*.md`, `gemini-*.md` (the two files that mapped the reference tutor's source code were removed). Redactions: the IAM user name and the hackaTUM contact address are replaced by placeholders; the AWS key itself was never in this file.

Working tracker between the collaborator and Claude. "Settled" = the collaborator said it; "Open" = unclear, with Claude's recommendation where there is one. Problem ids (P1–P14, R1–R4) refer to the list in [`2026-11-27-problem-definition.md`](2026-11-27-problem-definition.md) (called `handoff.md` below).

## Settled

- **S1. Problem list accepted:** the 14 problems + 4 guardrails in `handoff.md` stand. Which are central: still later.
- **S2. Second brain and learning tool are one thing:** the app works as a second brain connected to the tool you learn with (see Q5 for what "connected" means). → P14
- **S3. Zoom as deep as you like:** diving into a node gives a finer, more detailed breakdown, with no fixed bottom. Zooming out shows the concept in the whole landscape. The product is an equilibrium between nitty-gritty understanding and the landscape view. → P1, P7, P10
- **S4. Transitions must feel seamless and natural:** moving from one context to another (deeper, sideways, back out) is a primary UX goal, not polish.
- **S5. Socratic is not for shaky concepts.** Socratic comes once the concepts are understood separately, to build practical, interconnected knowledge. This replaces Claude's earlier "seen but shaky → Socratic" mapping.
- **S6. A solid concept is not only skipped:** the student can also broaden it, exploring the fields that relate to or introduce that concept, to see it in a broader view. → P1, P4
- **S7. The student uploads their material:** syllabus, lecture slides and everything relevant, so the agent knows where the student starts and what they must cover. → P2
- **S8. Session focus picker:** a nice GUI to choose which lectures or courses each session focuses on.
- **S9. Exams:** e.g. an exam folder to practise on. → P11, P12 (details: Q8)
- **S10. UI/UX and graphical representation are where we score:** content shown graphically and intuitively; more intuitive than the reference tutor.
- **S11. Reference tutor strategy:** do not fork. Distill its main concepts and principles, pick the relevant ones, and build our own app from scratch in **Electron**: reuse ideas, fix and simplify. Its tutoring prompts / system prompts (the Socratic strength) may be copied verbatim. Goal: a fully working prototype.
- **S12. Next step:** schematize the reference tutor's features and code parts (map in progress; file since removed).


### Settled at 13:05

- **S13. Fully open source (AGPL-3.0).** We copy the reference tutor's prompts and use its ideas freely. (closes Q7)
- **S14. The second brain is a knowledge map maintained and used natively inside our app:** visual and navigable, showing previous sessions, how they became nodes, and how everything connects. No sync with Obsidian/Notion. Entries are **markdown files** (easy for AI models to read). (closes Q1)
- **S15. Notes are concept-based, one concept per file:** never a vague file, no content repeated across files; richness comes from connections, making the notes granular and interconnected. Concepts link up to **container objects** (a lecture, a book chapter, a course, free exploration), each with its own note describing it and linking its concepts, because the user may work from lectures, a book or open exploration. The hierarchy must remove noise and feel organised. Claude studies how best to build this graph (research running: `research-knowledge-graph.md`). (closes Q3)
- **S16. The user chooses the mode. Three modes:** explain (graphical, intuitive, lecture-like), Socratic, and practice (going over past exams with the AI, which pulls the questions from the PDF like the reference tutor). From practice the user can move smoothly into teaching mode when something isn't understood, and create notes about what they found. Claude's per-state mapping stands as guidance, not as automatic mode choice. (closes Q2)
- **S17. Electron only for now.** (Q6: the collaborator asked how much a later web port depends on the stack; answered 13:05.)
- **S18. The Prove It / Teach Kai build in the repo is replaced:** it was a proof of idea. (closes the repo part of Q6)
- **S19. Exams: only past exams the user uploads.** No generated exam-style questions (not controllable in the time we have). Exam questions are mapped to concepts but are **not** objects in the graph: each concept note shows which types of exercise it appears in and how it leads to their solution. (closes Q8)
- **S20. No managing agent:** the AI does not track exams, deadlines or pressure; the user has full control over what to study. No partitioning of content into sessions in the MVP. (closes Q9)

### New open questions (13:05)

- **Q16. What is left of the session focus picker (S8)** now that there are no deadlines or session partitioning: is it just choosing which container (lecture, chapter, course) or concept to work on now?
- **Q17. What a "session" is.** S14 says the map shows previous sessions and how they became nodes, while S20 says no session partitioning. Is a session simply a conversation (a chat transcript) whose outcome is new or updated concept notes, linked from those notes?

## Open

Most important first.

- ~~closed by S14~~ **Q1. What the "second brain" connects to.** Is it built into our app (the knowledge map *is* the second brain), or does it sync with an external notes tool (Obsidian, Notion)? Recommendation: built in; an Obsidian/Markdown export is a cheap later extra.
- ~~closed by S16~~ **Q2. Mode for each knowledge state, now that Socratic moved.** Proposed: never seen → introduction/explanation; seen but shaky → explanation with light checks (the reference tutor's teach mode without the question spam); each piece understood on its own → Socratic, linking concepts and applying them to practical problems; solid → skip or broaden (S6); held but wrong → confront. Open: is this right, and is Socratic then close to Gemini's Bridge (the student writes the connection) + Arena (unlabelled practice)?
- ~~closed by S15~~ **Q3. What a node in the map is.** A concept, a lecture, a session? Gemini's point (agreed yesterday): a tree is the wrong structure for knowledge itself. Recommendation: a concept graph underneath; the course → lecture → concept → sub-concept tree is one view of it, and the landscape is another.
- **Q4. Where deep zoom comes from.** Generated by the AI on demand (no bottom), anchored to the uploaded material? Recommendation: yes, with nodes beyond the syllabus visibly marked, so the student knows what is exam material and what is extra.
- **Q5. Broadening without getting lost.** Zooming out into adjacent fields is guardrail R2 (exploration without limits). Recommendation: the session's main thread stays visible, and every side trip closes with a one-line link back to it.
- ~~closed by S17, S18~~ **Q6. Electron vs web.** Electron means no live URL for judges; they see it only in the pitch and on our laptop. The reference tutor itself is Next.js inside Electron. Recommendation: a React app that runs in the browser and in an Electron shell, so we keep both. Rules lookup (12:47): Reply wants "a complete learning interaction that a juror can try" and lists "a web or mobile learning application"; desktop is not mentioned or excluded; a live URL is not mandated. Also: the current repo build (Prove It / Teach Kai) and the team roles A–D get replaced; teammates need to hear this.
- ~~closed by S13~~ **Q7. Licence.** Copying the reference tutor's prompts verbatim makes our app a derivative of AGPL-3.0 code, so our project has to be AGPL-3.0 (open source) with credit. Rules lookup (12:47): no hackaTUM or Reply rule on pre-existing code, licences or IP was found (checked hack.tum.de, its FAQ, Reply's challenge page, both Reply decks; /rules and /code-of-conduct are 404). Reply: "You can use any tools that suit your team's skills". Confirm with <the hackaTUM contact address> if it matters. OK to licence our app AGPL-3.0?
- ~~closed by S19~~ **Q8. What the exam folder does.** Options: (a) practise on uploaded old exams, with step-by-step feedback; (b) map exam questions to concepts, so the map shows what the exam weighs; (c) generate new exam-style questions. Which?
- ~~closed by S20~~ **Q9. What the session focus picker sets.** Only which lectures/courses to cover, or also a goal and deadline ("exam in 5 days, lectures 3–7")?
- **Q10. Upload formats for the prototype.** Recommendation: PDF (slides, exams, syllabus) and plain text; no handwriting.
- **Q11. Which visuals are the core.** AI-generated videos (Manim-style: unreliable, see TheoremExplainAgent), AI-generated interactive HTML/JS widgets, hand-built interactive widgets, or the graphical knowledge map itself. Needs a proof of concept.
- **Q12. Demo topic.** Since uploading real course slides is central, demo with a real TUM course whose slides we can show (e.g. GAD, Analysis), or keep the damped oscillator / RLC idea?
- **Q13. AI backend.** Bedrock Claude via Reply's keys (current repo), or whatever the reference tutor uses? Depends on the map.
- **Q14. Prototype scope for Sunday 10:00.** Which features get built and which are pitch only.
- **Q15. Project registration.** hack.tum.de lists "Saturday 10:00 - Project Registration Deadline". Did the team register the project? (Asked 12:47.)

## Submission facts (rules lookup, 12:47)

- Deadline Sunday 10:00, pitches 10:15–12:30; teams of 2–4 (hack.tum.de).
- Reply hand-in: the presentation is required; share materials (agent, documents, prototype files) if possible. One 3-minute pitch.
- Reply Level 2 coding deliverables: a working application or prototype; a short README with setup and demo steps; a brief description of target learner, learning goal, problem addressed and the AI agent's role; a demo of the learning interaction with at least two different outcomes. Also: playtest feedback with observations/screenshots.

## Reference tutor extraction: Claude's proposal (12:55, not settled)

From the earlier map of the reference tutor (file since removed; claims spot-checked against the code).
- Copy verbatim: teaching prompts in `src/agent/prompts/` (~560 lines markdown, no templating), with the check-after-every-step rule (`teacher/20-teaching.md` item 4, `28-predictions.md`) softened. Prompt-only rule; no code enforces it.
- Rebuild simpler: probe, quiz/question tools with confidence, practice mode + hint ladder, PDF/notes import, demo builder (single-file HTML, tested in headless Chromium, sandboxed iframe) and visual builder (SVG → resvg → self-check), side questions.
- Build new: zoomable concept map, per-concept knowledge state driving the mode (the reference tutor has no learner state), syllabus/slides as starting point, session focus picker, exam folder.
- Skip: plugin host (~12k lines), subscription/CLI bridges, SSE recovery, job store, signing/updates, flashcards, dictation, knowledge-graph extractor.
- Engine option: the reference tutor's agent engine library and its provider library (MIT, ~25 providers incl. Bedrock) in Electron main, React renderer over IPC, no Next.js.
- Open: plan size conflict (`src/agent/tools/plan.ts:71` "5–15 nodes" vs `teacher/10-planning.md` no ceiling); flashcards back for P13 forgetting?

## Knowledge map storage: draft from `research-knowledge-graph.md` (13:25, not settled)

- Option A (recommended there): `knowledge/{concepts,containers,sources,_meta}/`, flat folders, immutable slug file names, hierarchy in a single `parent` frontmatter field, app-owned index rebuilt from files. Dedup: the AI calls `propose_concept`; app checks aliases, then BM25 + embedding candidates, then an LLM judge (same/child/parent/related/different); lint for orphans, two-idea definitions, size cap (~400 words, untested). Exercise types once in `_meta/exercise-types.yml`; past exam questions only in a sidecar index. Renderer: Cytoscape.js after a one-day spike (2,000 synthetic concepts, 200-node view); draw only the area around the focus.
- Rejected there: Dendron-style dotted names (re-parenting renames files); database-first (two sources of truth).
- Q18. One parent per concept? (Claude: yes; other homes via containers or `requires`.)
- Q19. Can the student edit the markdown by hand? (Claude: yes; files are the truth.)
- Q20. Who writes the notes: AI textbook-style core, the student's own understanding, or both? (Claude: AI core + a "my understanding" section; per-concept learner state in a separate file.)
- Q21. Session as a container type listing the concepts it created/updated? (Claude: yes; answers Q17.)

## Discussion session (started 14:40)

- PR #3 merged in the copy (squash, 13:38 UTC): `docs/team-plan.jpg`, the team's whiteboard plan; branch kept until the bot imports it. Photo has no EXIF/GPS data.
- **Q22. Whiteboard vs the collaborator's settled points.** The board: goal "make sure all students are prepared for the lecture", goal set by the lecturer, a teacher platform where the teacher lays the skeleton (uploads slides, textbook; deadlines) and agents deepen it per student; visual + interactive (Gonzalo) and Socratic (Bart) as pre-lecture; practice towards the exam; design: Linear-like app, agent mascot, shadcn; marketing: app structure, decision making, problem → solution, final video. Conflicts with S7 (student uploads), S20 (no deadlines, student in control).

### PIVOT settled at 14:55 (supersedes S7, S8, S14 "student controls", S17, S20 where they conflict)

- **S21. Product for universities, used by individual teachers.** Teachers schedule the context and content of their classes. Purpose: make sure students are on the same track and prepared before a lecture. Reply's table liked it. **Focus: pre-lecture preparation (all students at the same level for the lecture) and practice towards exams (close to what the reference tutor already does).**
- **S22. Teacher portal:** the teacher uploads all course content (slides, textbook, past exams) and sets the deadline of every lecture. Students no longer upload material.
- **S23. The student starts from the teacher's roadmap**, not free choice. The roadmap is high level (no nitty gritty; the student skips obvious concepts and finishes prep in a few steps). When the tutor agents find the student can't follow a concept, the student's roadmap adapts to cover the neighbouring concepts. The knowledge map base stays important.
- **S24. Goal:** understanding is the core, but the main goal is being prepared for the lecture, understanding intuitively everything it will cover. Pre-lecture + help with studying (practice mode, exercises, past exams).
- **S25. Visuals are core:** Manim-style simulations and video structure, inspired by 3Blue1Brown. Base components so agents are fast and don't rebuild everything; control over look and quality via a standard the agents must follow. **Component libraries per course** (calculus ≠ electronic circuits). **Bart** writes the SOP for recreating diagrams and builds the component library for the demo.
- **S26. Demo course: pre-calculus introduction** before a first calculus lecture (trivial to follow for judges, graphical).
- **S27. Agent harness is the hardest part.** Deploy on AWS; models via Reply's credentials for the tutor agents. The agents must behave in a very specific manner: permissions and tool-calling services; investigate sandboxes vs static tool calling with no terminal. (Research running: `research-agent-harness.md`; visuals: `research-visuals.md`.)
- **S28. Before teammates start: the collaborator + Claude set up the whole app skeleton** (tech stack, base, how UI/UX behaves and looks), then the parts are worked on sequentially and in parallel.
- **S29. Docs:** one doc per part; agent-harness docs probably the largest. Work in **phases and lanes** so code merges cleanly. A roles file so anyone can tag the owner in an issue on their area.
- **S30. Whiteboard (`docs/team-plan.jpg`) is an input:** design = Linear-like app, agent mascot, shadcn; marketing = app structure, decision making, problem → solution, final video. Team asked for an Excalidraw diagram.
- **S31. Later, not MVP:** more proofs; free mode where users upload their own content, explore new topics, and connect one subject to another.

### Open after the pivot (14:55)

- Q23. Electron vs web app now that teachers + students share content via AWS.
- Q24. Teacher portal scope in the MVP (upload, lecture dates, AI-drafted roadmap the teacher edits/approves, class readiness overview?) and auth.
- Q25. Final roles: whiteboard says Visual + Interactive = Gonzalo, Socratic = Bart; the collaborator says Bart = visuals SOP + component library. Jaime's and the collaborator's lanes. GitHub handles of Bart and Jaime.
- Q26. Manim (Python, pre-rendered video) vs browser-native interactive components (waiting on `research-visuals.md`).
- Q27. What the Excalidraw diagram shows (architecture? user flow?).

### Research back (15:20)

- `research-visuals.md`: React + Mafs (interactive SVG maths) + KaTeX + mathjs + Zod scene spec + own step player; agents emit a schema-validated JSON scene spec, not code; Manim only for 1–2 optional hero clips (measured locally: 6 s secant scene 1.2 s at 480p15, 4.4 s at 1080p60; `MathTex` failed without `dvisvgm`). Mafs renders on React 19.3.1 in jsdom (needs a pnpm override for `use-resize-observer` peer); real-browser run owed. 12 components in build order; first 8 + schema ≈ 12 h. Input for Bart's SOP.
- `research-agent-harness.md`: own ~100-line loop on `AnthropicBedrockMantle` (already in `server/llm.ts`); every tutor capability is static tool calling with validation in code, no terminal or sandbox; new visuals via the JSON spec; 8 tutor tools across 3 modes; guards in code. Claude Agent SDK, AgentCore, the reference tutor's engine library (Converse only, not Mantle) rejected. Assumed Electron (S17); revisit if Q23 goes web.
- Verified by Claude against the claude-api skill: forced `tool_choice` `any`/`tool` returns 400 on Claude Opus 5.5 and Sonnet 5.5 → "always end with a question" must be a validator in our loop. Bedrock IDs take the `anthropic.` prefix (`anthropic.claude-opus-5-5`) via `AnthropicBedrockMantle`; whether Reply's account has access to the 5.5 models is unverified → ~$0.05 probe first.
- Q28. Do we have Reply's AWS credentials yet (desk open Sat 09:00–20:00)?

### Settled at 15:30

- **S32. Web app hosted on AWS** (hackathon requirement). Stack: Vite + React + TypeScript (+ Hono, Zod, pnpm as in the repo). Closes Q23; replaces S17.
- **S33. PR-only workflow with CI rules:** block pushes to main; teammates not used to GitHub must be guided.
- **S34. Teacher portal = Claude's MVP proposal** (create course, upload per lecture, set dates, AI-drafted roadmap the teacher edits/approves, readiness overview), plus: a teacher has **multiple courses**; an upload section showing courses, documents per course, lecture deadlines; students get a **ping** when a lecture is near. The teacher must fully agree with the high-level roadmap sent to every student; a nice UI/UX for the teacher to sketch and visualise the roadmap with the AI. Closes Q24.
- **S35. Pre-lecture roadmaps are per lecture and independent:** no chain lecture 1 → 2 → 3. Each covers the concepts the lecture will discuss plus the notions and intuition the student may lack (e.g. pre-calculus concepts and how they relate to higher-level maths and abstraction).
- **S36. Concept links to sources stay minimal:** a concept may be tied to lecture content or a book passage, but minimal and non-intrusive; exactness is hard to control across input types; aim for the simplest thing that gets most of the result.
- **S37. The student actively chooses the explanation mode.** Internally there is a roadmap of when visual vs Socratic fits: visual introduces concepts and topics so the student can put knowledge to use; Socratic then fills the gaps. Closes Q2/Q5-era mode question.
- **S38. Excalidraw board for the collaborator to assign owners** (not an architecture diagram): `docs/diagrams/app-parts.excalidraw` (uncommitted). Excalidraw diagrams for SOPs and frameworks come later. Docs that tell every agent the stack and how to develop in this repo are what matters.
- **S39. Work split (the collaborator's draft, "we'll check again"):**
  - Agent harness (biggest; several people; includes sandboxing, knowledge-graph intake, responsive features): visual & interactive 3b1b-style = Gonzalo (to confirm); Socratic = Bart; practice on exams and lecturer exercises = Jaime; teacher platform (interacts with the agent to agree the roadmap; upload section; deadlines/pings) = ?.
  - Design = the collaborator: Linear-app identity, shadcn, his taste library (the collaborator's local taste library, linear entry); reusable component base set up first, as a priority; UI/UX foundation docs. Agent mascot (humanoid/orb, animated) only if time.
  - Marketing, demo and pitch, led by Tomé: app structure and technical edge; decision making (how the agent decides, what backs it: sources, the reference tutor's experience); problem and pain with statistics (Tomé); demo video, Linear-style product walkthrough with animations (Jaime).
- **S40. AWS credentials exist** (credentials not yet set up locally: `.env` was still identical to `.env.example` with empty keys, and no AWS profile or `aws` CLI was configured).

### Open (15:30)

- Q29. Tomé: a fifth member, or Bartolomé? hack.tum.de: "A team must have between 2 and 4 members."
- Q30. Teammates and the collab flow: only the collaborator and `gonnzalofr` are collaborators on the copy; the review bot acts only on their PRs; the copy's `main` has no ruleset or protection (the collaborator: push, not admin); the sync workflow force-pushes the copy's `main`. Gonzalo must decide where Bart/Jaime/Tomé open PRs.
- Q31. Owners for: core agent loop & tools, knowledge graph, pre-lecture roadmap, teacher platform, student app, roadmap co-design UI, AWS deploy.

### Settled at 15:40

- **S41. Bart = Tomé** (same person): team is the collaborator, Gonzalo, Bart, Jaime (4, within the 2–4 rule). Closes Q29. Bart owns Socratic and leads marketing/pitch (problem & pain).
- **S42. Two synced repos:** the collaborator works in `hackaTUM-reply-collab`; Bart and Jaime have access to and work in the other repo (`gonnzalofr/hackaTUM-reply`). Issue syncing between the two is being set up. Closes Q30 (PR-only rules live on the main repo's ruleset).
- AWS env var names given to the collaborator: `AWS_REGION` (eu-central-1 unless Reply says otherwise), `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN` only for temporary credentials; `DEMO_MODE=false` for live calls.

### Owners settled at 15:50 (board updated)

- The collaborator: design system, AWS hosting & deploy, core agent loop & tools, pre-lecture roadmap (+ Phase 0 foundation with Claude).
- Gonzalo: visual & interactive (to confirm), knowledge graph.
- Bart: Socratic tutor, marketing lead, app structure & tech edge, decision making, problem & pain.
- Jaime: practice, demo video.
- Unassigned for now (filled later): teacher platform, student app, roadmap co-design UI, agent mascot.

### Settled at 16:10 (skeleton stopped: plan first)

- **S43. Plan before building:** no skeleton until structure, hosting architecture and agents are planned and discussed. The skeleton agent was stopped; its uncommitted work is parked in `a local scratch worktree` (not merged, reuse or delete later).
- **S44. One server**, everything hosted on our side (web app). Database: the collaborator asks "why not PostgreSQL?" → researched with Gemini Neon as consultant.
- **S45. Agent design = the reference tutor's way, literally the same:** ONE cloud agent, steered by different prompts depending on current status and mode (an agentic workflow), not separate specialised agents. Extract the reference tutor's functions. A phase "core agent loop and tools" (the collaborator + Claude mostly) sets up the agent so teammates with SOPs add the tools of each mode (Socratic, visual, practice). All decisions of this phase live in its phase docs.
- **S46. Sonnet by default for every call.**
- **S47. Roadmap in two steps, simple, close to the reference tutor:** (1) a simple roadmap the AI and the lecturer agree on; (2) the student-dependent one.
- **S48. No canned AI replies during development:** real AWS/Bedrock responses as much as possible. (Supersedes the DEMO_MODE canned-reply idea.)
- **S49. Test framework after development:** many Claude Haiku agents at once, each with a different student identity profile (learning styles, preferences), learn through our system to surface errors (incl. visuals). Run via the Claude API.
- **S50. Modular design:** teams work in parallel and sequentially, test their part without breaking what others develop; speed and simplicity matter.
- **S51. Current work:** Gonzalo on visuals; Bart on marketing and researching Socratic prompts; Jaime thinking about the knowledge base, how to set up the docs, and the practice flow. (Knowledge graph owner was Gonzalo at 15:50; now Jaime is thinking about the knowledge base: to confirm.)
- **S52. Docs:** keep general docs as few as possible; docs per part (foundation, agent harness, design, marketing), each item of a part in its own directory. Store every decision of this chat in docs so agents know them.
- Pull 16:05: upstream has only Gonzalo's issue mirroring (`.github/workflows/mirror-issues.yml`, `scripts/mirror-issues.sh`, COLLABORATION.md "Issues"); no teammate docs on `main`. Local `main` reset to `origin/main` (e2d5b26; PR #3 photo identical upstream as #14); remote branch `docs/team-plan` deleted.
- Running: Gemini Neon worker (dispatch `ctx_92d78007e6ff`, brief `gemini-brief-3-architecture.md`); single-agent blueprint of the reference tutor (file since removed).

### Research back (16:40)

- `gemini-architecture-consultation.md` (Gemini 4 Neon, worker `ctx_92d78007e6ff`): EC2 t3.medium + Docker Compose (Caddy, app, Postgres 16) + sslip.io HTTPS; Postgres on the same EC2 via Drizzle; the reference tutor's architecture copied (stateless per-turn rebuild, static prompt fragments, terminal question tools, per-mode tool names, code guards) but mode stored explicitly; `ModeDefinition` per mode folder; split contracts per mode; offline scripted model only in CI tests; 4 persona-test hooks now; rewrite CLAUDE.md now; scope cuts. Disagreements with the collaborator presented 16:30 (CI offline, Haiku for chores, notes in Postgres, explicit mode, cuts): awaiting his decision.
- Earlier research file on the reference tutor's single-agent design (file since removed): the reference tutor = one stateless loop with three agent kinds (prober, teacher, practice) over one transcript + a tool-less side chat; each turn builds a fresh agent for the kind chosen by code (practice flag at session creation; a successful end of the probe in the transcript → teacher). Plan and teach are the same teacher agent. System prompt fixed per kind; all learner state through the transcript; state enforced inside tools (quiz rejected if its node id is not in the plan). 19 main tools, 8 sub-agents (async job pipeline ~3k lines: drop). Plan = validated mermaid written once, replaced wholesale. Port: `core/` + `modes/{teacher-roadmap, prelecture-visual, prelecture-socratic, practice}` each exporting a `ModeModule`; student roadmap = additive overlay on the lecturer's; visual = one `show_scene` tool validating the scene spec. Unverified: tool use, streaming, caching and Zod→JSON Schema on Bedrock Mantle → test one tool round trip first.

### Settled at 16:55

- **S53. The collaborator agrees with the converged Claude + Gemini recommendations (16:30 message):** EC2 t3.medium + Docker Compose (Caddy, app, Postgres) + sslip.io HTTPS; Postgres on the same EC2 via Drizzle; the reference tutor's architecture with the mode stored on the session; mode folders + split contracts + `pnpm mode:repl`; live Bedrock in the app, scripted fake model only in CI tests plus `pnpm test:live`; 4 persona-test hooks now; concept notes as markdown in Postgres with .md export; scope cuts (one-click role switch instead of logins, no KG dedup/deep zoom, no Manim/mascot, 6 core visual components). Model: Sonnet everywhere for now; Haiku for a chore only if measured slow. Pings vs badge: Claude said the collaborator's call; treat as badge unless he says otherwise.
- **AWS (from the collaborator, 16:55):** team account console sign-in (console user `<team IAM user>`), region **eu-west-1**. The collaborator will add the password himself. NOTE: a console password does not work for the SDK; programmatic access keys are needed.
- Pulled 16:55 (`main` @ a33a92a): Bart's #12 "Target eu-west-1 and document the event's AWS rules" (default region eu-west-1; CLAUDE.md "AWS rules (from the event, binding)": `team18-` prefix on everything, Bedrock EU only, Mantle in eu-west-1 takes `anthropic.claude-*`, small/mid instances, RDS MySQL/MariaDB/PostgreSQL allowed, stop unused resources, accounts wiped after the event, never commit secrets) and #10 "Rename the app to Socrates" (was Vitruvian). Collab repo has no open PRs; the main repo's PRs are not visible to the collaborator's account.

### Meeting notes (Wispr, 14:31, Spanish; the collaborator: his chat statements win on any conflict) — new or differing points

- Socratic sessions have **no time limit** (voluntary tool). Only limit: don't keep reviewing what the student already masters. Goal: level the students before the lecture and teach what the professor wants, not go further. A student who already knows answers ~3 questions and is done; the one who doesn't is the main focus. The student can ask to raise or lower the level to stay in the learning sweet spot. In per-user question testing, approach 3 didn't work well and approach 1 gave poor results.
- Teacher uploads slides, answers and the book per lecture; AI suggests a structure, later expanded into smaller concepts per student. Teacher edits the structure (titles, sections) and **marks key concepts to prioritise**. Teacher deadlines: unseen in other tools for teachers; to discuss.
- Order of work: design and real development in parallel first; demo and video once something is finished; marketing and pitch after (they need product). Overnight work at the hotel; the team wants to continue after the event as a product. Skeleton with a TODO per file, tagging tasks the reference tutor can solve.
- Design: Linear.app reference (like LunaBots), futuristic, minimalist, spacious; generic cream colour rejected (models without references produce generic designs). Mascot: orb or pixel character; for now three dots while thinking (function before form). Dark and light themes.
- Visuals: a box in the page where the AI draws, part of the design; 3Blue1Brown style (open-source code) and LaTeX. For demo and video: easy, practised, precomputed examples in a folder, extended later.
- Modules: Socratic is almost done (replicate what the reference tutor does, adapted to pre-lecture content). Visual interactive checks whether what was understood is correct; Socratic covers only lectures and prior content. Practice: exercises inside the app; LaTeX works natively in the reference tutor. The agent follows an initial prompt with steps per phase; no separate workflow needed.
- Two repos so an external collaborator doesn't appear as a contributor (rules forbid it); a bot creates the PRs. Data privacy (EU rules, teacher access) is backend and not evaluated: later.
- Marketing demo: one-minute video tomorrow morning showing the web with pre-calculus exercises and graphs.
- Demo entry: one start page with a Teacher/Student button, no credentials.
- Conflict: notes give marketing and pitch to Gonzalo; the collaborator (15:50) gave them to Bart → the collaborator's word stands.

### Settled at 17:05

- **S54. Knowledge base owner: the collaborator (with Claude)** from now on. Jaime merged `docs/practice-agent-knowledge-base.md` (#20, 465 lines): a Practice agent spec built on the Teach Kai engine (teacher-authored solution points and mistakes, photo of paper work, 3-level hint ladder per part, code decides, offline grader fallback, "after the lecture"). Differs from the tracker's "practice close to the reference tutor on uploaded past exams" and "no canned replies": the collaborator will make it how he likes.
- **S55. The app is called Vitruvian** (Bart's rename to Socrates, #10, reverted). Code part: collab PR #6 (`fix/name-vitruvian`); docs part in the docs PR.
- Docs draft running in a worktree (Claude subagent), told about S54, S55 and Jaime's spec.

### 17:00 status

- **Docs merged:** collab PR #7 (`docs/vitruvian-docs`, squash c462f3a): CLAUDE.md rewritten and importing `TASKS.md`, `docs/decisions.md`, `docs/roles.md` (auto-loaded into every Claude session); part/item folders; Jaime's spec at `docs/agent-harness/practice/knowledge-base.md`; owners board at `docs/diagrams/app-parts.excalidraw`. Name PR #6 merged.
- **AWS access key created** in the console (user `<team IAM user>`, description `team18-vitruvian-local-dev`) and written to `.env` (chmod 600, git-ignored), region eu-west-1. Console tab moved off the key page.
- **Bedrock probe:** Mantle (`AnthropicBedrockMantle`) is explicitly denied for the team (policy `hackatum-student-bedrock-models` denies `bedrock-mantle:CreateInference`). On `bedrock-runtime` (`AnthropicBedrock`): `eu.anthropic.claude-haiku-5-5` works (676 ms for a one-word reply); Sonnet 5.5 (eu., global. and plain), Opus 5.5, Sonnet 4.6, Sonnet 4.5, Haiku 4.5 are explicitly denied by the same policy. Tool round trip + streaming on Haiku 5.5: tool call first event 2.5 s, total 2.8 s, tool result answered in 1.6 s; `output_config.effort` accepted. → "Sonnet by default" is not possible on Reply's Bedrock: decision needed (ask the Reply desk to allow Sonnet before 20:00 / Haiku 5.5 / OpenRouter / Claude API).
