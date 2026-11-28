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

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** A note's title or alias must be at least this long to count as "named" in a node's text ("map" in "mapping" is not a mention). */
const MIN_PHRASE_CHARS = 4

export interface RelatedNode {
  id: string
  title: string
  summary: string
}

/**
 * The student's notes that relate to a lecture. A note is related when
 * - its slug or alias equals a roadmap node id (same concept, same lecture or an earlier one), or
 * - its title or an alias is named, as a whole phrase, in a node's title or summary (a later lecture's roadmap says
 *   "the tangent slope from lecture 1" and the earlier note is about exactly that; node ids differ between lectures), or
 * - it is in the `requires` of a related note, followed all the way down.
 * Sorted by slug so the rendered block is stable between turns.
 */
export function relatedNotes(notes: readonly ConceptNote[], nodes: readonly RelatedNode[]): ConceptNote[] {
  const wanted = new Set(nodes.map((n) => norm(n.id)))
  const prose = nodes.map((n) => `${n.title} ${n.summary}`.toLowerCase())
  const named = (phrase: string) => {
    const p = norm(phrase)
    if (p.length < MIN_PHRASE_CHARS) return false
    const re = new RegExp(`(?<![a-z0-9])${escapeRe(p)}(?![a-z0-9])`)
    return prose.some((t) => re.test(t))
  }
  const bySlug = new Map(notes.map((n) => [norm(n.slug), n]))
  const related = new Set(
    notes.filter((n) => wanted.has(norm(n.slug)) || n.aliases.some((a) => wanted.has(norm(a))) || [n.title, ...n.aliases].some(named)).map((n) => n.slug),
  )
  const queue = [...related]
  for (let slug = queue.pop(); slug !== undefined; slug = queue.pop()) {
    for (const req of bySlug.get(norm(slug))?.requires ?? []) {
      const hit = bySlug.get(norm(req))
      if (hit && !related.has(hit.slug)) {
        related.add(hit.slug)
        queue.push(hit.slug)
      }
    }
  }
  return notes.filter((n) => related.has(n.slug)).sort((a, b) => a.slug.localeCompare(b.slug))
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
  // Notes from this very lecture are left out: the roadmap's node states already carry this lecture's progress, and a
  // note's own state would let the tutor skip a concept the student is only now preparing. A note with no source stays.
  const notes = (await store.listConceptNotes(lecture.courseId, session.userId)).filter((n) => n.meta.sourceLectureId !== session.lectureId)
  const block = conceptNotesBlock(relatedNotes(notes, roadmap.nodes))
  if (!block) return null
  const text = wrap(block)
  return text === lastStoredConceptNotes(messages) ? null : text
}
