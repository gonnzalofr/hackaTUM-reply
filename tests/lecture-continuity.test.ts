/**
 * Lecture continuity on the demo seed: a second lecture follows the first, and the tutor opens it already holding the
 * student's lecture 1 notes. Real mode modules and a scripted model; the Postgres idempotence check runs only when
 * TEST_DATABASE_URL is set (the same switch as tests/data.test.ts).
 */
import { describe, expect, it } from 'vitest'
import manifest from '../public/visuals/manifest.json'
import { resolveSceneId } from '../shared/modes/visual'
import type { SSEEvent } from '../shared/core'
import { RoadmapEdgeSchema, RoadmapNodeSchema } from '../shared/roadmap'
import { runTurn } from '../server/agent/core/run-turn'
import { MODES } from '../server/agent/modes'
import { createPgDb } from '../server/db/pg-store'
import { createSeededMemoryStore, DEMO_NODES, DEMO_NODES_2, EXAM_QUESTIONS_2, seedPostgres, SEED_IDS } from '../server/db/seed'
import { conceptNotesForTurn, relatedNotes } from '../server/knowledge/notes'
import { createScriptedModelFn, reply, textBlock } from '../server/llm/fake'

const noteText = (req: { messages: Array<{ role: string; content: unknown }> }): string => {
  const last = req.messages.at(-1)
  return last?.role === 'system' ? (last.content as Array<{ text: string }>).map((b) => b.text).join('\n') : ''
}

async function firstTurn(userId: string, lectureId: string) {
  const store = await createSeededMemoryStore()
  const session = await store.getOrCreateSession({ userId, lectureId, kind: 'student', mode: 'visual' })
  const model = createScriptedModelFn([reply([textBlock('hi')])])
  const events: SSEEvent[] = []
  await runTurn({ store, model, modelId: 'm', modes: MODES }, { sessionId: session.id, userId, input: { type: 'text', text: 'hello' }, emit: (e) => events.push(e) })
  return { store, text: noteText(model.requests[0]!) }
}

describe('seeded lecture 2', () => {
  it('follows lecture 1 in the same course, with a published roadmap, slides and an exam bank', async () => {
    const store = await createSeededMemoryStore()
    const lectures = await store.listLectures(SEED_IDS.course)
    expect(lectures.map((l) => l.id)).toEqual([SEED_IDS.lecture, SEED_IDS.lecture2])
    expect(Date.parse(lectures[1]!.scheduledAt!)).toBeGreaterThan(Date.parse(lectures[0]!.scheduledAt!))
    const rm = await store.getRoadmap(SEED_IDS.lecture2, 'published')
    expect(rm?.status).toBe('published')
    expect(rm!.nodes.length).toBeGreaterThanOrEqual(3)
    const ids = new Set(rm!.nodes.map((n) => n.id))
    expect(ids.size).toBe(rm!.nodes.length)
    for (const n of rm!.nodes) {
      expect(RoadmapNodeSchema.safeParse(n).success, n.id).toBe(true)
      expect(DEMO_NODES.some((d) => d.id === n.id), `${n.id} must be a new concept, not a lecture 1 node`).toBe(false)
      expect(n.sceneIds?.length).toBeGreaterThan(0)
      for (const sceneId of n.sceneIds!) expect(resolveSceneId(manifest, { sceneId }).ok, `${n.id}: ${sceneId}`).toBe(true)
    }
    for (const e of rm!.edges) {
      expect(RoadmapEdgeSchema.safeParse(e).success).toBe(true)
      expect(ids.has(e.from) && ids.has(e.to)).toBe(true)
    }
    expect(DEMO_NODES_2.some((n) => n.isKey)).toBe(true)
    const docs = await store.listDocuments(SEED_IDS.lecture2)
    expect(docs.map((d) => d.kind).sort()).toEqual(['exam', 'slides'])
    expect(docs.find((d) => d.kind === 'exam')?.meta.questions).toHaveLength(EXAM_QUESTIONS_2.length)
    expect(EXAM_QUESTIONS_2.every((q) => q.topics.every((id) => ids.has(id)))).toBe(true)
    expect((await store.searchChunks(SEED_IDS.lecture2, 'power rule', 3)).length).toBeGreaterThan(0)
  })

  it('keeps lecture 1 as it was: same nodes, same first lecture in the list', async () => {
    const store = await createSeededMemoryStore()
    expect((await store.getRoadmap(SEED_IDS.lecture, 'published'))?.nodes.map((n) => n.id)).toEqual(['functions-and-graphs', 'average-rate-of-change', 'limits-intuition', 'secant-to-tangent'])
    expect((await store.listLectures(SEED_IDS.course))[0]!.id).toBe(SEED_IDS.lecture)
  })
})

describe('the tutor opening lecture 2 knows lecture 1', () => {
  it('puts the lecture 1 notes that relate to the lecture 2 roadmap into the first-turn context, with their state', async () => {
    const { text } = await firstTurn(SEED_IDS.sam, SEED_IDS.lecture2)
    expect(text).toContain('<concept_notes>')
    for (const slug of ['secant-to-tangent', 'average-rate-of-change', 'limits-intuition', 'functions-and-graphs']) expect(text, slug).toContain(`[${slug}]`)
    expect(text).toMatch(/\[secant-to-tangent\] \(struggling\)/) // Sam's state travels with the note
  })

  it('does not hand a student the other student\'s state', async () => {
    const { text } = await firstTurn(SEED_IDS.alex, SEED_IDS.lecture2)
    expect(text).toMatch(/\[secant-to-tangent\] \(consolidated\)/)
    expect(text).not.toContain('(struggling)')
  })

  it('does not put the student\'s own lecture 1 concepts, with a state, into a lecture 1 session', async () => {
    for (const user of [SEED_IDS.alex, SEED_IDS.sam]) {
      const { text } = await firstTurn(user, SEED_IDS.lecture)
      for (const slug of ['secant-to-tangent', 'average-rate-of-change', 'limits-intuition', 'functions-and-graphs']) expect(text, `${user} ${slug}`).not.toContain(`[${slug}]`)
      expect(text).not.toMatch(/\((consolidated|struggling|introduced)\)/)
    }
  })

  it('conceptNotesForTurn leaves out notes sourced from the session\'s own lecture and keeps the others and unsourced ones', async () => {
    const store = await createSeededMemoryStore()
    const lecture = (await store.getLecture(SEED_IDS.lecture2))!
    const base = { courseId: lecture.courseId, studentId: SEED_IDS.alex, aliases: [], parentSlug: null, requires: [], contrastsWith: [], exerciseTypes: [], markdown: 'Note.', status: 'active' as const }
    await store.upsertConceptNote({ ...base, slug: 'own-lecture', title: 'Own lecture', meta: { sourceLectureId: lecture.id, state: 'consolidated' } })
    await store.upsertConceptNote({ ...base, slug: 'other-lecture', title: 'Other lecture', meta: { sourceLectureId: SEED_IDS.lecture, state: 'introduced' } })
    await store.upsertConceptNote({ ...base, slug: 'no-source', title: 'No source', meta: {} })
    const roadmap = { nodes: [{ id: 'own-lecture', title: 'a', summary: 'b' }, { id: 'other-lecture', title: 'a', summary: 'b' }, { id: 'no-source', title: 'a', summary: 'b' }] }
    const session = await store.getOrCreateSession({ userId: SEED_IDS.alex, lectureId: lecture.id, kind: 'student', mode: 'visual' })
    const text = await conceptNotesForTurn({ store, session, roadmap: roadmap as never, messages: [] })
    expect(text).not.toContain('[own-lecture]')
    expect(text).toContain('[other-lecture]')
    expect(text).toContain('[no-source]')
  })

  it('relatedNotes matches a note whose title or alias is named in a node title or summary, and follows requires all the way down', () => {
    const n = (slug: string, aliases: string[], requires: string[]) => ({ id: slug, courseId: 'c', studentId: 's', slug, title: slug.replace(/-/g, ' '), aliases, parentSlug: null, requires, contrastsWith: [], exerciseTypes: [], markdown: 'm.', status: 'active', meta: {}, updatedAt: '' })
    const notes = [n('a', ['tangent slope'], ['b']), n('b', [], ['c']), n('c', [], []), n('d', ['unrelated phrase'], [])]
    const hit = relatedNotes(notes, [{ id: 'x', title: 'X', summary: 'Uses the Tangent Slope at every point.' }]).map((x) => x.slug)
    expect(hit).toEqual(['a', 'b', 'c'])
    expect(relatedNotes(notes, [{ id: 'a', title: 'A', summary: '' }]).map((x) => x.slug)).toEqual(['a', 'b', 'c']) // slug match still works
  })
})

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL
describe.skipIf(!TEST_DATABASE_URL)('pg seed', () => {
  it('is idempotent with two lectures: a second run changes no row except the dates', async () => {
    const { db, close } = createPgDb(TEST_DATABASE_URL!)
    try {
      await seedPostgres(db)
      const snap = async () => {
        const r = await db.execute<{ t: string; n: number; h: string }>(
          `select 'lectures' t, count(*)::int n, md5(string_agg(id||title||order_index, ',' order by id)) h from lectures union all
           select 'roadmaps', count(*)::int, md5(string_agg(lecture_id||status||version||nodes::text||edges::text, ',' order by lecture_id, status)) from roadmaps union all
           select 'documents', count(*)::int, md5(string_agg(id||storage_key, ',' order by id)) from documents union all
           select 'chunks', count(*)::int, md5(string_agg(content, ',' order by document_id, chunk_index)) from document_chunks union all
           select 'notes', count(*)::int, md5(string_agg(slug||student_id||markdown||meta::text, ',' order by student_id, slug)) from concept_notes` as never,
        )
        return JSON.stringify([...r])
      }
      const first = await snap()
      await seedPostgres(db)
      expect(await snap()).toBe(first)
      expect(first).toContain('{"t":"lectures","n":10') // 2 pre-calculus + 3 linear algebra + 2 physics + 3 past-course lectures
    } finally {
      await close()
    }
  })
})
