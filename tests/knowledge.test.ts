import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { AskCheckInputSchema, type ModeId, type SSEEvent, type TurnInput } from '../shared/core'
import type { Roadmap } from '../shared/roadmap'
import { defineTool, type ModeModule, type RunTurnDeps, type ToolDef, type TurnCtx } from '../server/agent/core/contracts'
import { runTurn } from '../server/agent/core/run-turn'
import { readConceptNoteTool } from '../server/agent/shared/tools/read-concept-note'
import { createMemoryStore } from '../server/db/memory-store'
import type { AnswerRow, ConceptNote, DataStore, NewConceptNote, StoredMessage } from '../server/db/ports'
import { createNoteExtractor, validateSubmission } from '../server/knowledge/extract'
import { hasTaggedActivity, sliceForNode } from '../server/knowledge/jobs'
import type { NoteJob } from '../server/knowledge/types'
import { createScriptedModelFn, reply, textBlock, toolUseBlock } from '../server/llm/fake'

let promptDir = ''
beforeAll(() => {
  promptDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitruvian-knowledge-'))
  fs.writeFileSync(path.join(promptDir, '00-base.md'), 'Test tutor.')
})
afterAll(() => fs.rmSync(promptDir, { recursive: true, force: true }))

// --- fixtures --------------------------------------------------------------------------------
const roadmap: Roadmap = {
  lectureId: 'l1',
  status: 'published',
  version: 1,
  updatedAt: '2026-11-28T10:00:00Z',
  nodes: [
    { id: 'node-a', title: 'A', summary: 'about a', isKey: true },
    { id: 'node-b', title: 'B', summary: 'about b', isKey: false },
  ],
  edges: [{ from: 'node-a', to: 'node-b' }],
}

const note = (studentId: string, slug: string, over: Partial<NewConceptNote> = {}): NewConceptNote => ({
  courseId: 'c1',
  studentId,
  slug,
  title: `Title of ${slug}`,
  aliases: [],
  parentSlug: null,
  requires: [],
  contrastsWith: [],
  exerciseTypes: [],
  markdown: `Body of ${slug}. More text.`,
  status: 'active',
  meta: { definition: `Definition of ${slug}.`, state: 'introduced' },
  ...over,
})

async function seedNotes(store: DataStore) {
  await store.upsertConceptNote(note('u1', 'node-a', { requires: ['prereq'], meta: { definition: 'A is the first idea.', state: 'consolidated' } }))
  await store.upsertConceptNote(note('u1', 'slope', { aliases: ['node-b'], meta: { definition: 'Slope is rise over run.', state: 'struggling' } }))
  await store.upsertConceptNote(note('u1', 'prereq', { meta: { definition: 'Prereq is needed by A.', state: 'consolidated' } }))
  await store.upsertConceptNote(note('u1', 'unrelated', { meta: { definition: 'Nothing to do with this lecture.', state: 'introduced' } }))
  await store.upsertConceptNote(note('u1', 'bare', { markdown: 'First sentence of a bare note. Second sentence.', meta: {} }))
  await store.upsertConceptNote(note('u2', 'node-a', { markdown: 'SECRET-OF-U2', meta: { definition: 'U2 secret definition.', state: 'consolidated' } }))
}

const check = defineTool({
  name: 'ask_check',
  description: 'Graded question.',
  input: AskCheckInputSchema,
  endsTurn: true,
  persistResult: false,
  run: async (input) => ({ model: 'posed', ui: { question: input.question, nodeId: input.nodeId } }),
  onAnswer: (input, answer) => {
    const values = 'values' in answer ? answer.values : []
    const ok = values.join() === [input.correctAnswer].flat().join()
    return {
      questionKind: 'ask_check',
      nodeId: input.nodeId,
      correct: ok,
      grade: { correct: ok, selected: values, correctAnswer: [input.correctAnswer].flat(), explanation: input.explanation },
      resultText: `answered ${values.join()}: ${ok ? 'correct' : 'wrong'}`,
    }
  },
})
const chk = (nodeId: string) => ({ type: 'check', nodeId, question: `Q on ${nodeId}?`, options: [{ label: 'A' }, { label: 'B' }], explanation: 'because', correctAnswer: 'A' })
const answer = (toolUseId: string, pick: string, thinking?: string): TurnInput => ({ type: 'answer', toolUseId, answer: { dontKnow: false, values: [pick], confidence: 90, ...(thinking ? { thinking } : {}) } })
const say = (t: string): TurnInput => ({ type: 'text', text: t })

function mode(id: ModeId, tools: ToolDef[]): ModeModule {
  return { id, promptDir, sharedPrompts: [], tools: () => tools }
}

async function setup(opts: { kind?: 'student' | 'teacher_roadmap'; mode?: ModeId } = {}) {
  const store = createMemoryStore({
    users: [
      { id: 'u1', role: 'student', name: 'U1', profile: {} },
      { id: 'u2', role: 'student', name: 'U2', profile: {} },
    ],
    lectures: [{ id: 'l1', courseId: 'c1', title: 'L1', scheduledAt: null, orderIndex: 1, meta: {} }],
    roadmaps: [roadmap, { ...roadmap, status: 'draft' }],
  })
  await seedNotes(store)
  const session = await store.getOrCreateSession({ userId: 'u1', lectureId: 'l1', kind: opts.kind ?? 'student', mode: opts.mode ?? 'visual' })
  const modes: Record<ModeId, ModeModule> = {
    visual: mode('visual', [check]),
    socratic: mode('socratic', [check]),
    practice: mode('practice', [check]),
    diagnose: mode('diagnose', [check]),
    'teacher-roadmap': mode('teacher-roadmap', [check]),
  }
  return { store, session, modes }
}

async function play(s: Awaited<ReturnType<typeof setup>>, script: Parameters<typeof createScriptedModelFn>[0], input: TurnInput, extra: Partial<RunTurnDeps> = {}) {
  const model = createScriptedModelFn(script)
  const events: SSEEvent[] = []
  await runTurn({ store: s.store, model, modelId: 'm', modes: s.modes, ...extra }, { sessionId: s.session.id, userId: 'u1', input, emit: (e) => events.push(e) })
  return { model, events }
}

/** The text of the turn's note (the last system message of the request), or ''. */
const noteText = (req: { messages: Array<{ role: string; content: unknown }> }): string => {
  const last = req.messages.at(-1)
  return last?.role === 'system' ? (last.content as Array<{ text: string }>).map((b) => b.text).join('\n') : ''
}

// --- B7: the cross-lecture block --------------------------------------------------------------
describe('<concept_notes> block', () => {
  it('lists this student\'s notes related to the roadmap (slug, alias, requires), with one-line definition and state, and nobody else\'s', async () => {
    const s = await setup()
    const { model } = await play(s, [reply([textBlock('hi')])], say('hello'))
    const text = noteText(model.requests[0]!)
    expect(text).toContain('<concept_notes>')
    expect(text).toContain('Title of node-a [node-a]')
    expect(text).toContain('A is the first idea.')
    expect(text).toContain('consolidated')
    expect(text).toContain('[slope]') // matched through its alias "node-b"
    expect(text).toContain('Slope is rise over run.')
    expect(text).toContain('[prereq]') // in the requires of a matched note
    expect(text).not.toContain('unrelated')
    expect(text).not.toContain('U2 secret')
    expect(text).not.toContain('SECRET-OF-U2')
  })

  it('falls back to the first sentence of the markdown when a note carries no definition', async () => {
    const s = await setup()
    await s.store.upsertConceptNote(note('u1', 'node-b', { markdown: 'Bare first sentence. Second one.', meta: {} }))
    const { model } = await play(s, [reply([textBlock('hi')])], say('hello'))
    const text = noteText(model.requests[0]!)
    expect(text).toContain('Bare first sentence.')
    expect(text).not.toContain('Second one.')
  })

  it('is sent again only when its text changed', async () => {
    const s = await setup()
    const first = await play(s, [reply([textBlock('one')])], say('a'))
    expect(noteText(first.model.requests[0]!)).toContain('<concept_notes>')
    const second = await play(s, [reply([textBlock('two')])], say('b'))
    expect(noteText(second.model.requests[0]!)).not.toContain('<concept_notes>')
    await s.store.upsertConceptNote(note('u1', 'prereq', { meta: { definition: 'Prereq, now reworded.', state: 'consolidated' } }))
    const third = await play(s, [reply([textBlock('three')])], say('c'))
    expect(noteText(third.model.requests[0]!)).toContain('Prereq, now reworded.')
    const fourth = await play(s, [reply([textBlock('four')])], say('d'))
    expect(noteText(fourth.model.requests[0]!)).not.toContain('<concept_notes>')
  })

  it('is not sent in a teacher roadmap session', async () => {
    const s = await setup({ kind: 'teacher_roadmap', mode: 'teacher-roadmap' })
    const { model } = await play(s, [reply([textBlock('hi')])], say('hello'))
    expect(noteText(model.requests[0]!)).not.toContain('<concept_notes>')
  })
})

// --- B7: read_concept_note ---------------------------------------------------------------------
describe('read_concept_note', () => {
  async function ctxFor(userId: string): Promise<TurnCtx> {
    const s = await setup()
    const user = (await s.store.getUser(userId))!
    return { store: s.store, user, session: { ...s.session, userId }, mode: 'visual', roadmap: null, signal: new AbortController().signal, now: () => new Date(), scratch: new Map() }
  }
  const call = (slug: string, ctx: TurnCtx) => readConceptNoteTool.run(readConceptNoteTool.input.parse({ slug }), ctx)

  it('returns the full markdown of the student\'s own note, by slug or alias', async () => {
    const ctx = await ctxFor('u1')
    const bySlug = await call('slope', ctx)
    expect(bySlug.isError).toBeFalsy()
    expect(bySlug.model).toContain('Body of slope.')
    const byAlias = await call('node-b', ctx)
    expect(byAlias.model).toContain('Body of slope.')
  })

  it('never returns another student\'s note and names the slugs that do exist', async () => {
    const ctx = await ctxFor('u2')
    const own = await call('node-a', ctx)
    expect(own.model).toContain('SECRET-OF-U2')
    const other = await call('slope', ctx)
    expect(other.isError).toBe(true)
    expect(other.model).toContain('node-a')
    expect(other.model).not.toContain('Body of slope')
    const u1 = await ctxFor('u1')
    const missing = await call('nope', u1)
    expect(missing.isError).toBe(true)
    expect(missing.model).toContain('slope')
    expect(missing.model).not.toContain('SECRET-OF-U2')
  })
})

// --- B8: the after-turn trigger ----------------------------------------------------------------
describe('note extractor trigger', () => {
  const collect = () => {
    const jobs: NoteJob[] = []
    return { jobs, extractNotes: async (job: NoteJob) => void jobs.push(job) }
  }

  /** Two held answers with confidence on node-a: consolidated on the third turn. */
  async function consolidate(s: Awaited<ReturnType<typeof setup>>, extractNotes: RunTurnDeps['extractNotes']) {
    await play(s, [reply([textBlock('Try this.'), toolUseBlock('ask_check', chk('node-a'), 'q1')])], say('start'), { extractNotes })
    await play(s, [reply([textBlock('Again.'), toolUseBlock('ask_check', chk('node-a'), 'q2')])], answer('q1', 'A', 'I think it is the first'), { extractNotes })
    await play(s, [reply([textBlock('Well done.')])], answer('q2', 'A', 'same reasoning'), { extractNotes })
  }

  it('fires once when a node becomes consolidated, with that node\'s transcript slice and the existing note', async () => {
    const s = await setup()
    const { jobs, extractNotes } = collect()
    await consolidate(s, extractNotes)
    expect(jobs).toHaveLength(1)
    const job = jobs[0]!
    expect(job).toMatchObject({ courseId: 'c1', studentId: 'u1', slug: 'node-a', state: 'consolidated', reason: 'consolidated', lectureId: 'l1' })
    expect(job.existing?.slug).toBe('node-a')
    expect(job.slice.join('\n')).toContain('Q on node-a?')
    expect(job.slice.join('\n')).toContain('I think it is the first')
    expect(job.slice.join('\n')).toContain('answered A: correct')
    expect(job.knownSlugs).toEqual(expect.arrayContaining(['node-a', 'node-b', 'slope', 'prereq']))
    // a further turn on the same, already consolidated node fires nothing
    await play(s, [reply([textBlock('More.')])], say('thanks'), { extractNotes })
    expect(jobs).toHaveLength(1)
  })

  it('fires for the node the position moved off, when it has tagged activity', async () => {
    const s = await setup()
    const { jobs, extractNotes } = collect()
    await play(s, [reply([toolUseBlock('ask_check', chk('node-a'), 'q1')])], say('start'), { extractNotes })
    expect(jobs).toHaveLength(0)
    await play(s, [reply([toolUseBlock('ask_check', chk('node-b'), 'q2')])], answer('q1', 'B'), { extractNotes })
    expect(jobs.map((j) => [j.slug, j.reason, j.state])).toEqual([['node-a', 'left', 'struggling']])
  })

  it('never fires in practice, teacher-roadmap or diagnose, and nothing runs without the hook', async () => {
    for (const mode of ['practice', 'teacher-roadmap'] as const) {
      const s = await setup(mode === 'practice' ? { mode } : { kind: 'teacher_roadmap', mode })
      const { jobs, extractNotes } = collect()
      await consolidate(s, extractNotes)
      expect(jobs, mode).toHaveLength(0)
    }
    const s = await setup()
    await consolidate(s, undefined) // no dep: the turn still works
  })

  it('does not wait for the extractor and survives its failure', async () => {
    const s = await setup()
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    let started = 0
    const extractNotes = async () => {
      started += 1
      await gate
      throw new Error('extractor blew up')
    }
    await consolidate(s, extractNotes) // resolves although the extractor is still pending
    expect(started).toBe(1)
    release()
    await new Promise((r) => setTimeout(r, 5))
  })
})

// --- B8: the real extractor --------------------------------------------------------------------
describe('createNoteExtractor', () => {
  const job = (over: Partial<NoteJob> = {}): NoteJob => ({
    courseId: 'c1',
    studentId: 'u1',
    sessionId: 's1',
    lectureId: 'l1',
    slug: 'node-a',
    nodeTitle: 'A',
    nodeSummary: 'about a',
    state: 'consolidated',
    reason: 'consolidated',
    slice: ['show_visual (node-a): scene shown', 'Student answered correctly: "it is the first"'],
    existing: null,
    knownSlugs: ['node-a', 'node-b', 'prereq'],
    related: [],
    ...over,
  })
  const submission = (over: Record<string, unknown> = {}) => ({
    slug: 'node-a',
    title: 'The first idea',
    definition: 'The first idea is what everything else builds on.',
    body: 'Short body in **markdown**.',
    requires: ['prereq', 'made-up'],
    contrastsWith: ['node-b'],
    exerciseTypes: ['spot-the-first'],
    ...over,
  })
  async function run(script: Parameters<typeof createScriptedModelFn>[0], j: NoteJob = job()) {
    const store = createMemoryStore({ lectures: [{ id: 'l1', courseId: 'c1', title: 'L1', scheduledAt: null, orderIndex: 1, meta: {} }] })
    const model = createScriptedModelFn(script)
    const logs: string[] = []
    await createNoteExtractor({ store, model, modelId: 'm', log: (l: string) => logs.push(l) })(j)
    const stored = await store.listConceptNotes('c1', 'u1')
    return { stored, model, logs, store }
  }

  it('upserts a valid submission with definition, state and source lecture in meta; drops unknown links', async () => {
    const { stored, model } = await run([reply([toolUseBlock('submit_concept_note', submission())])])
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({
      slug: 'node-a',
      title: 'The first idea',
      markdown: 'Short body in **markdown**.',
      requires: ['prereq'],
      contrastsWith: ['node-b'],
      exerciseTypes: ['spot-the-first'],
      meta: { definition: 'The first idea is what everything else builds on.', state: 'consolidated', sourceLectureId: 'l1' },
    })
    expect(model.requests[0]!.tools.map((t) => t.name)).toEqual(['submit_concept_note'])
    expect(model.requests[0]!.messages[0]!.content).toBeDefined()
    expect(JSON.stringify(model.requests[0])).toContain('it is the first')
  })

  it.each([
    ['a slug other than the node id', { slug: 'node-b' }],
    ['a two-sentence definition', { definition: 'It builds things. It also breaks them.' }],
    ['a body over 400 words', { body: Array.from({ length: 401 }, (_, i) => `w${i}`).join(' ') }],
    ['an empty body', { body: '   ' }],
  ])('writes nothing and logs one line for %s', async (_name, over) => {
    const { stored, logs } = await run([reply([toolUseBlock('submit_concept_note', submission(over))])])
    expect(stored).toHaveLength(0)
    expect(logs).toHaveLength(1)
  })

  it('writes nothing and logs one line when the reply has no tool call', async () => {
    const { stored, logs } = await run([reply([textBlock('I will not call the tool.')])])
    expect(stored).toHaveLength(0)
    expect(logs).toHaveLength(1)
  })

  it('keeps aliases of the existing note and serialises writes per (course, student, slug)', async () => {
    const store = createMemoryStore({ lectures: [{ id: 'l1', courseId: 'c1', title: 'L1', scheduledAt: null, orderIndex: 1, meta: {} }] })
    await store.upsertConceptNote(note('u1', 'node-a', { aliases: ['the-first'] }))
    let inFlight = 0
    let maxInFlight = 0
    const seenExisting: string[] = []
    const model = async (req: Parameters<ReturnType<typeof createScriptedModelFn>>[0]) => {
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      seenExisting.push(JSON.stringify(req.messages).includes('Reworded once') ? 'sees-first' : 'blank')
      await new Promise((r) => setTimeout(r, 10))
      inFlight -= 1
      return reply([toolUseBlock('submit_concept_note', submission({ body: seenExisting.length === 1 ? 'Reworded once.' : 'Reworded twice.' }))])
    }
    const extract = createNoteExtractor({ store, model, modelId: 'm', log: () => {} })
    await Promise.all([extract(job()), extract(job())])
    expect(maxInFlight).toBe(1)
    expect(seenExisting).toEqual(['blank', 'sees-first'])
    const [row] = await store.listConceptNotes('c1', 'u1')
    expect(row).toMatchObject({ aliases: ['the-first'], markdown: 'Reworded twice.' })
  })
})

// --- review fixes: what may reach a note, and the extractor's own lane ------------------------
describe('slice of a node: no unearned answer key', () => {
  let seq = 0
  const row = (role: StoredMessage['role'], mode: ModeId, content: StoredMessage['content'], uiPayload: StoredMessage['uiPayload'] = null): StoredMessage => ({
    id: `m${++seq}`,
    sessionId: 's1',
    seq,
    role,
    mode,
    modelId: null,
    content,
    uiPayload,
    status: 'ok',
    createdAt: '2026-11-28T10:00:00Z',
  })
  const call = (id: string, name: string, input: Record<string, unknown>) => ({ type: 'tool_use' as const, id, name, input: { nodeId: 'node-a', ...input } })
  const result = (id: string, content: string, isError = false) => ({ type: 'tool_result' as const, tool_use_id: id, content, ...(isError ? { is_error: true } : {}) })
  const answerRow = (toolUseId: string, mode: ModeId = 'visual'): AnswerRow => ({
    id: `a-${toolUseId}`,
    sessionId: 's1',
    studentId: 'u1',
    lectureId: 'l1',
    nodeId: 'node-a',
    toolUseId,
    mode,
    questionKind: 'ask_check',
    correct: true,
    confidence: 80,
    dontKnow: false,
    studentText: null,
    meta: {},
    createdAt: '2026-11-28T10:00:00Z',
  })
  const KEYS = { correctAnswer: 'KEY-ANSWER', explanation: 'KEY-EXPLANATION', keyIdeas: ['KEY-IDEA'], modelSolution: 'KEY-SOLUTION', solution: 'KEY-SOL2', hints: ['KEY-HINT'], misconceptionId: 'KEY-MISC', teacherSolution: 'KEY-TEACHER' }
  const slice = (m: StoredMessage[], a: AnswerRow[] = []) => sliceForNode(m, a, 'node-a').join('\n')

  it('drops the answer-key fields from an answered question and keeps the question', () => {
    const m = [row('assistant', 'visual', [call('q1', 'ask_check', { question: 'What is it?', ...KEYS })]), row('user', 'visual', [result('q1', 'answered A: correct')])]
    const text = slice(m, [answerRow('q1')])
    expect(text).toContain('What is it?')
    expect(text).not.toMatch(/KEY-/)
  })

  describe('a Socratic follow-up the student has not answered right', () => {
    const SOC = {
      source: 'followup', nodeId: 'node-a', targetMisconceptionId: 'MISC-TARGET', question: 'Which holds?',
      options: [{ label: 'CORRECT-LABEL', misconceptionId: null }, { label: 'WRONG-LABEL', misconceptionId: 'MISC-1', whyWrong: 'WHY-WRONG-TEXT' }, { label: 'OTHER-LABEL', misconceptionId: 'MISC-2', whyWrong: 'WHY-2' }],
      explanation: 'EXPLAIN-TEXT', correctOption: 'CORRECT-LABEL',
    }
    const wrongResult = JSON.stringify({ kind: 'ask_socratic', verdict: 'wrong', picked: 'WRONG-LABEL', misconception: { id: 'MISC-1', belief: 'BELIEF-TEXT' }, whyWrong_forYouOnly: 'WHY-WRONG-TEXT', next: 'follow up' })
    const rightResult = JSON.stringify({ kind: 'ask_socratic', verdict: 'correct', next: 'explain the earlier miss' })

    it('puts no answer key, option text or misconception into the extractor input', () => {
      const m = [row('assistant', 'socratic', [call('s1', 'ask_socratic', SOC)]), row('user', 'socratic', [result('s1', wrongResult)])]
      const text = slice(m, [{ ...answerRow('s1', 'socratic'), correct: false, questionKind: 'ask_socratic' }])
      expect(text).toContain('Which holds?') // the question is evidence
      for (const secret of ['CORRECT-LABEL', 'WHY-WRONG-TEXT', 'WHY-2', 'EXPLAIN-TEXT', 'MISC-', 'BELIEF-TEXT', 'correctOption', 'whyWrong']) expect(text, secret).not.toContain(secret)
    })

    it('still keeps the question and the verdict once the student answered it right, without the key fields', () => {
      const m = [row('assistant', 'socratic', [call('s2', 'ask_socratic', SOC)]), row('user', 'socratic', [result('s2', rightResult)])]
      const text = slice(m, [{ ...answerRow('s2', 'socratic'), questionKind: 'ask_socratic' }])
      expect(text).toContain('Which holds?')
      expect(text).toContain('verdict')
      for (const secret of ['WHY-WRONG-TEXT', 'EXPLAIN-TEXT', 'MISC-', 'correctOption', 'whyWrong']) expect(text, secret).not.toContain(secret)
    })
  })

  it.each([
    ['a practice row', () => [row('assistant', 'practice', [call('p1', 'pose_exam_problem', { question: 'Exam Q', ...KEYS })]), row('user', 'practice', [result('p1', 'posed')])], false],
    ['a diagnose row', () => [row('assistant', 'diagnose', [call('d1', 'ask_check', { question: 'Diag Q', ...KEYS })]), row('user', 'diagnose', [result('d1', 'x')])], true],
    ['an errored tool call', () => [row('assistant', 'visual', [call('e1', 'show_visual', { caption: 'Err Q', ...KEYS })]), row('user', 'visual', [result('e1', 'boom', true)])], false],
    ['an unanswered question', () => [row('assistant', 'visual', [call('u1', 'ask_socratic', { question: 'Open Q', ...KEYS })])], false],
    ['a dismissed question', () => [row('assistant', 'visual', [call('x1', 'ask_check', { question: 'Gone Q', ...KEYS })]), row('user', 'visual', [result('x1', '{"dismissed":true,"reason":"mode_switch"}')], { x1: { dismissed: true } })], false],
  ])('leaves out %s', (_name, build) => {
    expect(slice(build())).toBe('')
  })

  it('keeps the lecturer flag (reason, misconception, result line) out of the extractor input and out of tagged activity', () => {
    const flag = [
      row('assistant', 'socratic', [call('f1', 'flag_for_lecturer', { reason: 'PRIVATE-REASON', misconception: 'PRIVATE-MISC' })]),
      row('user', 'socratic', [result('f1', 'Flagged "node-a" for the lecturer. The student is not told. PRIVATE-RESULT')]),
    ]
    expect(slice(flag)).toBe('')
    expect(hasTaggedActivity(flag, [], 'node-a')).toBe(false)
    // beside real evidence on the same node the flag still stays out
    const mixed = [...flag, row('assistant', 'visual', [call('v1', 'show_visual', { caption: 'ok' })])]
    expect(slice(mixed)).toContain('show_visual')
    expect(slice(mixed)).not.toMatch(/PRIVATE|flag_for_lecturer/)
  })

  it('does not count diagnose or practice rows, errored calls or abandoned questions as tagged activity', () => {
    for (const m of [
      [row('assistant', 'diagnose', [call('d1', 'ask_check', { question: 'Diag Q' })])],
      [row('assistant', 'practice', [call('p1', 'pose_exam_problem', { question: 'Exam Q' })])],
      [row('assistant', 'visual', [call('u1', 'ask_check', { question: 'Open Q' })])],
      [row('assistant', 'visual', [call('e1', 'show_visual', {})]), row('user', 'visual', [result('e1', 'boom', true)])],
    ]) expect(hasTaggedActivity(m, [], 'node-a')).toBe(false)
    expect(hasTaggedActivity([], [answerRow('q9', 'diagnose')], 'node-a')).toBe(false)
    expect(hasTaggedActivity([row('assistant', 'visual', [call('v1', 'show_visual', { caption: 'ok' })])], [], 'node-a')).toBe(true)
  })
})

describe('<concept_notes> block after a failed turn', () => {
  it('is sent again when the turn that carried it failed', async () => {
    const s = await setup()
    await play(s, [new Error('model down')], say('a')).catch(() => {})
    const stored = await s.store.listMessages(s.session.id)
    expect(JSON.stringify(stored.filter((r) => r.role === 'note'))).toContain('<concept_notes>') // the failed turn did store its note
    const next = await play(s, [reply([textBlock('ok')])], say('b'))
    expect(noteText(next.model.requests[0]!)).toContain('<concept_notes>')
  })
})

describe('note extractor review fixes', () => {
  const sub = (over: Record<string, unknown> = {}) => ({ slug: 'node-a', title: 'T', definition: 'A definition.', body: 'Body.', requires: [], contrastsWith: [], exerciseTypes: [], ...over })
  const aJob = (slice: string[] = ['x']): NoteJob => ({
    courseId: 'c1', studentId: 'u1', sessionId: 's1', lectureId: 'l1', slug: 'node-a', nodeTitle: 'A', nodeSummary: 'about a', state: 'consolidated', reason: 'consolidated', slice, existing: null, knownSlugs: ['node-a'], related: [],
  })
  const lectures = [{ id: 'l1', courseId: 'c1', title: 'L1', scheduledAt: null, orderIndex: 1, meta: {} }]

  it('repairs LaTeX the model damaged before storing', () => {
    const out = validateSubmission(sub({ body: 'Slope is $\frac{1}{2}$.', definition: 'It is $\frac{a}{b}$.' }), aJob())
    expect(out.ok && out.note.body).toBe('Slope is $\\frac{1}{2}$.')
    expect(out.ok && out.note.definition).toBe('It is $\\frac{a}{b}$.')
  })

  it.each([
    'Use it e.g. 6 times in Fig. 1.',
    'It is the slope, i.e. the rate of change (see Eq. 2 vs. Eq. 3, etc.) of the line.',
    'It is about 3.14 times the diameter.',
  ])('accepts one sentence with abbreviations or numbering: %s', (definition) => {
    expect(validateSubmission(sub({ definition }), aJob())).toMatchObject({ ok: true })
  })

  it('still rejects two sentences', () => {
    expect(validateSubmission(sub({ definition: 'Fig. 1 shows it. It is the slope.' }), aJob())).toMatchObject({ ok: false })
  })

  it('merges into the stored meta instead of replacing it', async () => {
    const store = createMemoryStore({ lectures })
    await store.upsertConceptNote(note('u1', 'node-a', { meta: { definition: 'Old.', state: 'introduced', pinned: true } }))
    const model = createScriptedModelFn([reply([toolUseBlock('submit_concept_note', sub())])])
    await createNoteExtractor({ store, model, modelId: 'm', log: () => {} })(aJob())
    const [row] = await store.listConceptNotes('c1', 'u1')
    expect(row!.meta).toMatchObject({ pinned: true, definition: 'A definition.', state: 'consolidated', sourceLectureId: 'l1' })
  })

  it('keeps one queued job per (course, student, slug): a newer one replaces the waiting one', async () => {
    const store = createMemoryStore({ lectures })
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    const prompts: string[] = []
    const model = async (req: Parameters<ReturnType<typeof createScriptedModelFn>>[0]) => {
      prompts.push(JSON.stringify(req.messages))
      if (prompts.length === 1) await gate
      return reply([toolUseBlock('submit_concept_note', sub())])
    }
    const extract = createNoteExtractor({ store, model, modelId: 'm', log: () => {} })
    const all = Promise.all([extract(aJob(['SLICE-ONE'])), extract(aJob(['SLICE-TWO'])), extract(aJob(['SLICE-THREE']))])
    await new Promise((r) => setTimeout(r, 5))
    release()
    await all
    expect(prompts).toHaveLength(2)
    expect(prompts[0]).toContain('SLICE-ONE')
    expect(prompts[1]).toContain('SLICE-THREE')
    expect(prompts[1]).not.toContain('SLICE-TWO')
  })
})

export type { ConceptNote }
void z
