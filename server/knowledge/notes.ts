/**
 * Concept notes as the tutor reads them: a one-line definition, a state, and the `<concept_notes>` block that
 * tells the tutor what the student already has written down about concepts related to this lecture (decision B7).
 * `definition` and `state` live in `concept_notes.meta`; a note without them falls back to the first sentence of its markdown.
 */
import type { ContextBlock } from '../agent/core/contracts'
import { isBlankText } from '../agent/core/transcript'
import type { Session } from '../../shared/core'
import type { EffectiveRoadmap } from '../../shared/roadmap'
import type { ConceptNote, DataStore, StoredMessage } from '../db/ports'

export const CONCEPT_NOTES_ID = 'concept_notes'
const MAX_LISTED = 30
const MAX_DEFINITION_CHARS = 240

const norm = (s: string) => s.trim().toLowerCase()
/** Keeps a title or definition from closing or opening a block tag. */
const plain = (s: string) => s.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()

/** The first sentence of a text: up to the first `.`, `!` or `?` that is followed by a space or the end. */
export function firstSentence(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  const end = /[.!?](?=\s|$)/.exec(flat)
  return (end ? flat.slice(0, end.index + 1) : flat).slice(0, MAX_DEFINITION_CHARS)
}

export function noteDefinition(note: ConceptNote): string {
  const stored = note.meta.definition
  return typeof stored === 'string' && stored.trim() !== '' ? stored.trim() : firstSentence(note.markdown)
}

export function noteState(note: ConceptNote): string {
  const stored = note.meta.state
  return typeof stored === 'string' && stored.trim() !== '' ? stored.trim() : 'unknown'
}

/**
 * The student's notes that relate to a lecture: a note whose slug or alias equals a roadmap node id, plus the notes
 * those notes list in `requires`. Sorted by slug so the rendered block is stable between turns.
 */
export function relatedNotes(notes: readonly ConceptNote[], nodeIds: readonly string[]): ConceptNote[] {
  const wanted = new Set(nodeIds.map(norm))
  const direct = notes.filter((n) => wanted.has(norm(n.slug)) || n.aliases.some((a) => wanted.has(norm(a))))
  const required = new Set(direct.flatMap((n) => n.requires.map(norm)))
  return notes.filter((n) => direct.includes(n) || required.has(norm(n.slug))).sort((a, b) => a.slug.localeCompare(b.slug))
}

export function conceptNotesBlock(notes: readonly ConceptNote[]): ContextBlock | null {
  if (notes.length === 0) return null
  const lines = notes.slice(0, MAX_LISTED).map((n) => `- ${plain(n.title)} [${n.slug}] (${noteState(n)}): ${plain(noteDefinition(n))}`)
  return {
    id: CONCEPT_NOTES_ID,
    text: ["The student's own notes from earlier work, on concepts related to this lecture. Read one in full with read_concept_note.", ...lines].join('\n'),
  }
}

const wrap = (block: ContextBlock) => `<${block.id}>\n${block.text}\n</${block.id}>`
const BLOCK = new RegExp(`<${CONCEPT_NOTES_ID}>\\n[\\s\\S]*?\\n</${CONCEPT_NOTES_ID}>`)

/**
 * The newest `<concept_notes>` block the model actually saw. `toApiMessages` drops a note the model never answered
 * (a failed turn or a retry), so only a note row followed by an assistant row with non-blank content counts here.
 * The turn's own note is not stored yet when this runs, so a trailing note row is a leftover and does not count.
 */
export function lastStoredConceptNotes(messages: readonly StoredMessage[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const row = messages[i]!
    if (row.role !== 'note') continue
    const next = messages[i + 1]
    if (next?.role !== 'assistant' || next.content.every(isBlankText)) continue
    for (const b of row.content) {
      const hit = b.type === 'text' ? BLOCK.exec(b.text) : null
      if (hit) return hit[0]
    }
  }
  return null
}

/**
 * The `<concept_notes>` block to join this turn's notes, or null: nothing to say, not a student session, or the
 * same block was already sent (the first turn of a session has no earlier one, so it always sends).
 */
export async function conceptNotesForTurn(args: {
  store: DataStore
  session: Session
  roadmap: EffectiveRoadmap | null
  messages: readonly StoredMessage[]
}): Promise<string | null> {
  const { store, session, roadmap, messages } = args
  if (session.kind !== 'student' || session.mode === 'teacher-roadmap' || !roadmap) return null
  const lecture = await store.getLecture(session.lectureId)
  if (!lecture) return null
  const notes = await store.listConceptNotes(lecture.courseId, session.userId)
  const block = conceptNotesBlock(relatedNotes(notes, roadmap.nodes.map((n) => n.id)))
  if (!block) return null
  const text = wrap(block)
  return text === lastStoredConceptNotes(messages) ? null : text
}
