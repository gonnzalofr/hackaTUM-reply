# Consultation: architecture and agent design for Vitruvian (hackaTUM 2026)

You are a senior consultant reviewing decisions for a hackathon team. **Read-only: no edits, no commits.** Time cap: 25 minutes. Be opinionated; disagree where you think we are wrong, and say why.

## Context to read first (all local)

Folder: `<repo>/.claude/sessions/2026-11-28-problem-definition/`
- `decisions-and-questions.md`: everything the owner (the collaborator) settled today. The sections "PIVOT settled at 14:55" and later are the current product; earlier sections are partly superseded (the tracker says which).
- An earlier map of the reference tutor, the open-source AI tutor we copy (file since removed; its code, prompts folder and tools folder were readable locally). Read its code where the map is thin.
- `research-agent-harness.md`, `research-visuals.md`, `research-knowledge-graph.md`: earlier research.
- `<repo>/docs/team-plan.jpg`: the team's whiteboard.

Product in one paragraph: a web app for universities, hosted by us on AWS (hackathon requirement; Reply's AWS account: Bedrock, EC2 small/mid without GPUs, S3, DynamoDB, RDS likely). Teachers upload course material and set lecture dates; for each lecture the teacher agrees a simple high-level roadmap with the AI; each student then gets a personal version that adapts when they struggle (adds neighbouring concepts). Students prepare before the lecture by choosing an explanation mode per step: visual (3Blue1Brown-style interactive visuals composed from a per-course component library) or Socratic; plus practice on past exams. Concepts become one-markdown-note-per-concept knowledge entries. Stack: Vite + React 19 + TypeScript, Hono on Node, Zod, pnpm; Claude Sonnet on Amazon Bedrock by default. Four teammates working in parallel; deadline Sunday 2026-11-29 10:00 (about 17 hours from now).

## Owner's positions (treat as given unless you see a serious problem)

- One server. Everything hosted on our side.
- **Agent design: do it the reference tutor's way, literally the same: ONE agent whose prompt and tools are steered by the current state and mode (an agentic workflow), not a set of separate specialised agents.** Teammates then add the tools of each mode (Socratic, visual, practice) from their SOPs.
- Sonnet by default for every model call.
- Roadmap in two steps: (1) simple roadmap the AI and lecturer agree on; (2) the student-dependent version.
- No canned AI replies during development: real Bedrock calls all the time.
- After development: a test framework where many Claude Haiku agents (via the Claude API), each with a different student profile (learning style, preferences, gaps), use our system at the same time to surface errors (including in visuals).
- Modular so teams work in parallel and test their part without breaking others.
- Few general docs; per-part directories (foundation, agent harness, design, marketing), each item of a part in its own directory.

## Questions (answer each)

1. **Hosting on one server:** EC2 + what (Docker? Caddy for HTTPS? pm2/systemd?), deploy flow from GitHub, and risks for a 17-hour build.
2. **Database: PostgreSQL vs SQLite vs DynamoDB** for this app on one server (users, courses, lectures, documents metadata, roadmaps, per-student progress, chat transcripts, concept notes as markdown in S3 or in the DB). The owner asks "why not PostgreSQL?". Recommend one, including where Postgres runs (same EC2 in Docker vs RDS) and which TS library (Drizzle, Kysely, Prisma, raw pg).
3. **The reference tutor's single-agent design applied to our product:** how its one agent switches between probe/teach/practice (prompt composition, state markers, tool sets per mode), and how to map that onto our modes (visual intro, Socratic, practice, teacher roadmap chat). What must stay identical, what must change (multi-user web server instead of a local Electron app; per-student state in a DB).
4. **Modularity for 4 people in parallel:** the module boundaries and interfaces (tool registry per mode? prompt fragments per mode in their own folders?) so each owner adds tools without touching the core loop.
5. **Live Bedrock in development:** cost and rate-limit risks of 4 developers calling Sonnet all day, and how to keep tests fast (record/replay? a small budget?) without canned replies in the product.
6. **The Haiku student-persona test framework:** design sketch (how personas drive the web app or API, what is measured, how visual errors are detected) and what to build now so it is easy later.
7. **Doc structure:** a directory layout for docs given the owner's rule (few general docs; part/item directories), and where phase docs and decisions live so every coding agent reads them.
8. Anything in the settled decisions you think is a mistake or a risk to finishing by Sunday 10:00.

## Reply format

Plain markdown, one section per question: your recommendation, the reasoning in 3–6 bullets, and the main risk. Then a short "Where I disagree with the owner" list. When done, finish with the `worker_done` command your Orca preamble gives (with `--subject` and `--outcome succeeded`), putting your full answer in the body or pointing to where you wrote it.
