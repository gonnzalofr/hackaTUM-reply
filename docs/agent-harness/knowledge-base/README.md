# Knowledge base (concept notes and map)

Owner: the collaborator (with Claude). Loop context: [core-loop](../core-loop/README.md). Tables: [architecture](../../foundation/architecture/README.md).

## Purpose
Keep what students learn as granular, connected notes that models can read, and show them as a navigable map: the second brain and the learning tool are one thing (S2, S14).

## Settled
- Notes are **markdown, one concept per note**, never vague, no content repeated across notes; richness comes from links. Concepts link up to **container objects** (lecture, book chapter, course, free exploration), each with its own note listing its concepts (S15).
- Storage: a `concept_notes` table with a `markdown` column plus typed metadata, unique on `(course_id, slug)`, and a `.md` export (`/api/courses/:id/export.zip`) (S53; replaces files on disk).
- Exercise questions are not nodes: each concept note says which exercise types it appears in and how it leads to the solution (S19).
- Concept links to sources stay minimal (S36).
- The map lives natively in the app; no sync with Obsidian or Notion (S14).
- **The knowledge-graph page is a main element of the app** (2026-11-28 20:15): its own page in the sidebar, where the student sees and looks after their graph. A force-directed graph of the student's concepts, opened from the sidebar or with `Mod+G`.
- The map shows previous sessions and how they became nodes (S14); how is open below.
- MVP scope: slug and alias uniqueness only, no embedding or LLM dedup, no infinite deep zoom, one simple concept-map view with 10 to 15 pre-calculus concepts (S53, consultation §8).
- Owner: the collaborator with Claude. It was Gonzalo (to confirm) with Jaime also working on it; see the top entry of [`decisions.md`](../../decisions.md).

## Proposed note shape (research-knowledge-graph Option A, adapted to Postgres)
Concept: `slug` (immutable id), `title`, `aliases`, `definition` (one sentence), `parent` (0 or 1), `requires`, `contrasts_with`, `exercise_types`, `status` stub|draft|stable, then body sections "What it is", "Why it works and where it fails", "In exercises", "Connections". Container: `container_type`, `part_of`, `members[{concept, role}]`, `sources[{file, pages}]`. Inverses (children, "required by") are computed, never stored. Concept test: the definition fits one sentence without "and" joining two ideas.

## Interface with the core loop
Folders: `server/knowledge/` (table access, export), `src/features/knowledge/` (map and note views). Tools: `read_concept_note`, `upsert_concept_note` (shared tools; the app owns creation, the model never writes a row directly). UI: the concept-map page in the [student app](../student-app/README.md).

## First tasks
1. `concept_notes` access with unique slug and alias lookup; `upsert_concept_note` and `read_concept_note`.
2. `.md` export.
3. The knowledge-graph page over the pre-calculus notes, a force-directed graph (prototype approved first).

## Open questions
- **Session as a container type** listing the concepts it created or updated, so the map can show earlier sessions (S14; Q17, Q21 in the tracker).
- One parent per concept (recommended yes), hand-editing notes, and who writes them: AI core plus a "my understanding" section (recommended); per-concept learner state in a separate table (Q18 to Q20).
- Renderer: a force-directed layout (d3-force) is the plan (2026-11-28 20:15); React Flow or Cytoscape if that is faster to build.
- The 400-word note cap and any similarity thresholds are untested numbers.
- Upload formats beyond PDF and plain text (Q10).
