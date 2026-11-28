import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadExamBank } from '../server/agent/modes/practice/exam-bank'
import { createApp } from '../server/app'
import { createMemoryStore } from '../server/db/memory-store'
import type { DataStore } from '../server/db/ports'
import { createLocalBlobStore } from '../server/ingestion/blob-store'
import { createExamExtractor, validateExamSubmission } from '../server/ingestion/exam-extract'
import { createIngestDocument, ingestPdf } from '../server/ingestion/ingest'
import { createScriptedModelFn, reply, textBlock, toolUseBlock, type ScriptedTurn } from '../server/llm/fake'
import type { User } from '../shared/core'

/** A text PDF with one page per entry of `pages` (no parentheses in the text: they are PDF string delimiters). */
function makePdf(pages: string[]): Uint8Array<ArrayBuffer> {
  const objs: string[] = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  pages.forEach((text, i) => {
    const stream = `BT /F1 12 Tf 14 TL 20 180 Td (${text}) Tj ET`
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 3000 200] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`)
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
  })
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objs.forEach((o, i) => {
    offsets.push(out.length)
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return new TextEncoder().encode(out) as Uint8Array<ArrayBuffer>
}

const PAGE_1 = 'Question 1 [4 points]. Compute the average rate of change of f of x equals x squared between x equals 1 and x equals 3.'
const PAGE_2 = 'Question 2 [6 points]. Explain why the secant line through two points of a graph approaches the tangent line. Solution to question 2: let the second point approach the first and the slope settles.'
const EXAM_PDF = makePdf([PAGE_1, PAGE_2])

const submission = (over: Record<string, unknown> = {}) => ({
  questions: [
    { page: 1, number: '1', statement: 'Compute the average rate of change of $f(x) = x^2$ between $x = 1$ and $x = 3$.', topics: ['average rate of change'], points: 4 },
    {
      page: 2,
      number: '2',
      statement: 'Explain why the secant line through two points of a graph approaches the tangent line.',
      topics: ['secant to tangent', 'limits'],
      points: 6,
      teacherSolution: 'let the second point approach the first and the slope settles.',
    },
  ],
  ...over,
})
const submit = (input: unknown) => reply([toolUseBlock('submit_exam_questions', input)])

const teacher: User = { id: 'prof', role: 'teacher', name: 'Prof', profile: {} }
const otherTeacher: User = { id: 'prof-2', role: 'teacher', name: 'Prof 2', profile: {} }
const student: User = { id: 'stu', role: 'student', name: 'Stu', profile: {} }

let dir = ''
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'vitruvian-exam-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

function setup(turns: ScriptedTurn[]) {
  const store = createMemoryStore({
    users: [teacher, otherTeacher, student],
    courses: [{ id: 'c1', teacherId: teacher.id, title: 'Pre-Calculus', subjectType: 'pre-calculus', createdAt: '2026-11-01T00:00:00.000Z' }],
    lectures: [{ id: 'lec-1', courseId: 'c1', title: 'Limits', scheduledAt: null, orderIndex: 1, meta: {} }],
  })
  const model = createScriptedModelFn(turns)
  const logs: string[] = []
  const extractExam = createExamExtractor({ model, modelId: 'm', log: (l) => logs.push(l) })
  const blobs = createLocalBlobStore(dir)
  return { store, model, logs, extractExam, blobs }
}

describe('exam extraction at upload', () => {
  it('stores the segmented questions in documents.meta and the practice bank loads them', async () => {
    const { store, extractExam, blobs, model } = setup([submit(submission())])
    const { document } = await ingestPdf({ store, blobs, lectureId: 'lec-1', kind: 'exam', filename: 'precalc-exam.pdf', bytes: EXAM_PDF, extractExam })
    expect(document.meta).toMatchObject({ extraction: { status: 'ok' } })
    const bank = await loadExamBank(store, 'lec-1')
    expect(bank).toEqual([
      { id: expect.stringMatching(/^precalc-exam-[0-9a-f]{6}-q1$/), source: 'precalc-exam.pdf, page 1, question 1', statement: submission().questions[0]!.statement, topics: ['average rate of change'], points: 4 },
      {
        id: expect.stringMatching(/^precalc-exam-[0-9a-f]{6}-q2$/),
        source: 'precalc-exam.pdf, page 2, question 2',
        statement: submission().questions[1]!.statement,
        topics: ['secant to tangent', 'limits'],
        points: 6,
        teacherSolution: 'let the second point approach the first and the slope settles.',
      },
    ])
    // The model saw the page text, labelled by page, as data, and was not forced to call the tool.
    const sent = JSON.stringify(model.requests[0])
    expect(sent).toContain('Question 2 [6 points]')
    expect(model.requests[0]!.tools.map((t) => t.name)).toEqual(['submit_exam_questions'])
    expect(model.requests[0]).not.toHaveProperty('toolChoice')
  })

  it('asks the shared model client for queue priority: an upload that reaches it is a teacher write, never turned away by a full queue', async () => {
    const { store, extractExam, blobs, model } = setup([submit(submission())])
    await ingestPdf({ store, blobs, lectureId: 'lec-1', kind: 'exam', filename: 'precalc-exam.pdf', bytes: EXAM_PDF, extractExam })
    expect(model.requests[0]!.priority).toBe(true)
  })

  it('numbers ids from the printed question number and keeps them unique', async () => {
    const { store, extractExam, blobs } = setup([
      submit({
        questions: [
          { page: 1, number: '3 a)', statement: 'Compute the average rate of change of $f(x) = x^2$.', topics: ['rate'] },
          { page: 1, number: '3 a)', statement: 'Compute the average rate of change between x equals 1 and x equals 3.', topics: ['rate'] },
        ],
      }),
    ])
    await ingestPdf({ store, blobs, lectureId: 'lec-1', kind: 'exam', filename: 'Pre Calc 2024.pdf', bytes: EXAM_PDF, extractExam })
    expect((await loadExamBank(store, 'lec-1')).map((q) => q.id)).toEqual([expect.stringMatching(/^pre-calc-2024-[0-9a-f]{6}-q3a$/), expect.stringMatching(/^pre-calc-2024-[0-9a-f]{6}-q3a-2$/)])
  })

  it('keeps every question when two uploads share a filename or a seeded id (ids are unique per document)', async () => {
    const { store, extractExam, blobs } = setup([submit(submission()), submit(submission())])
    await ingestPdf({ store, blobs, lectureId: 'lec-1', kind: 'exam', filename: 'exam.pdf', bytes: EXAM_PDF, extractExam })
    await ingestPdf({ store, blobs, lectureId: 'lec-1', kind: 'exam', filename: 'exam.pdf', bytes: EXAM_PDF, extractExam })
    // a seeded exam whose question already has the id a bare `exam.pdf` upload used to get
    await store.createDocument({ lectureId: 'lec-1', kind: 'exam', filename: 'seeded.pdf', storageKey: 'k', status: 'ready', meta: { questions: [{ id: 'exam-q1', statement: 'Seeded question' }] } } as never)
    const ids = (await loadExamBank(store, 'lec-1')).map((q) => q.id)
    expect(ids).toHaveLength(5) // 2 + 2 uploaded, 1 seeded: none dropped
    expect(new Set(ids).size).toBe(5)
    expect(ids).toContain('exam-q1') // the seeded id is unchanged
    expect(ids.filter((id) => id !== 'exam-q1').every((id) => /^exam-[0-9a-f]{6}-q[12]$/.test(id))).toBe(true)
  })

  it('rejects a statement that is not in the PDF, retries once, and stores nothing when the retry is bad too', async () => {
    const invented = submission({ questions: [{ page: 1, number: '1', statement: 'Prove that every continuous bounded sequence of matrices converges uniformly.', topics: ['x'] }] })
    const { store, extractExam, blobs, model, logs } = setup([submit(invented), submit(invented)])
    const { document } = await ingestPdf({ store, blobs, lectureId: 'lec-1', kind: 'exam', filename: 'e.pdf', bytes: EXAM_PDF, extractExam })
    expect(model.requests).toHaveLength(2)
    expect(document.meta).toMatchObject({ questions: [], extraction: { status: 'failed' } })
    expect(await loadExamBank(store, 'lec-1')).toEqual([])
    expect(logs.join('\n')).toMatch(/exam_extraction_failed/)
  })

  it('retries once with the reason when the first submission is bad, and keeps the good second one', async () => {
    const { store, extractExam, blobs, model } = setup([submit({ questions: [] }), submit(submission())])
    const { document } = await ingestPdf({ store, blobs, lectureId: 'lec-1', kind: 'exam', filename: 'e.pdf', bytes: EXAM_PDF, extractExam })
    expect(model.requests).toHaveLength(2)
    expect(JSON.stringify(model.requests[1])).toMatch(/rejected.*no questions/i)
    expect(document.meta, JSON.stringify(document.meta)).toMatchObject({ extraction: { status: 'ok' } })
    expect(await loadExamBank(store, 'lec-1')).toHaveLength(2)
  })

  it('treats a reply without the tool call as a bad result', async () => {
    const { store, extractExam, blobs, model } = setup([reply([textBlock('Here are the questions: ...')]), reply([textBlock('Sorry.')])])
    const { document } = await ingestPdf({ store, blobs, lectureId: 'lec-1', kind: 'exam', filename: 'e.pdf', bytes: EXAM_PDF, extractExam })
    expect(model.requests).toHaveLength(2)
    expect(document.meta).toMatchObject({ questions: [], extraction: { status: 'failed' } })
  })

  it('does not fail the upload when the model call fails: the document and its chunks are stored, questions empty', async () => {
    const { store, extractExam, blobs, logs } = setup([new Error('ThrottlingException'), new Error('ThrottlingException')])
    const ingest = createIngestDocument(store, blobs, extractExam)
    const res = await ingest({ lectureId: 'lec-1', kind: 'exam', filename: 'e.pdf', bytes: EXAM_PDF })
    expect(res.chunkCount).toBe(2)
    expect(res.document).toMatchObject({ status: 'ready', kind: 'exam', meta: { questions: [], extraction: { status: 'failed', reason: expect.stringContaining('ThrottlingException') } } })
    expect((await store.searchChunks('lec-1', 'secant', 5)).length).toBeGreaterThan(0)
    expect(await loadExamBank(store, 'lec-1')).toEqual([])
    expect(logs.join('\n')).toContain('exam_extraction_failed')
  })

  it('makes no model call for slides or textbooks', async () => {
    const { store, extractExam, blobs, model } = setup([])
    const { document } = await ingestPdf({ store, blobs, lectureId: 'lec-1', kind: 'slides', filename: 's.pdf', bytes: EXAM_PDF, extractExam })
    expect(model.requests).toHaveLength(0)
    expect(document.meta).toEqual({})
  })
})

describe('validateExamSubmission', () => {
  const pages = [
    { pageNum: 1, text: PAGE_1 },
    { pageNum: 2, text: PAGE_2 },
  ]
  const check = (raw: unknown) => validateExamSubmission(raw, pages, 'e.pdf', 'k1')

  it('accepts a faithful submission and rewrites nothing but the notation it was given', () => {
    expect(check(submission())).toMatchObject({ ok: true })
  })

  it('keeps the words between two currency dollar signs on different lines in the PDF text', () => {
    const prices = [{ pageNum: 1, text: 'Question 1. An apple costs $5 at the market.\nThe delivery of the heavy crate costs $10 extra. Compute the total price.' }]
    const raw = { questions: [{ page: 1, number: '1', statement: 'The delivery of the heavy crate costs $10 extra. Compute the total price.', topics: ['prices'] }] }
    expect(validateExamSubmission(raw, prices, 'e.pdf', 'k1')).toMatchObject({ ok: true })
  })

  it.each([
    ['no questions', { questions: [] }, /no questions/],
    ['a page outside the PDF', { questions: [{ page: 9, number: '1', statement: 'Compute the average rate of change', topics: ['a'] }] }, /page 9/],
    ['an empty statement', { questions: [{ page: 1, number: '1', statement: ' ', topics: ['a'] }] }, /statement/],
    ['a missing question number', { questions: [{ page: 1, statement: 'Compute the average rate of change', topics: ['a'] }] }, /number/],
    ['no topics', { questions: [{ page: 1, number: '1', statement: 'Compute the average rate of change', topics: [] }] }, /topics/],
  ])('rejects %s', (_label, raw, reason) => {
    const out = check(raw)
    expect(out.ok).toBe(false)
    expect(out.ok === false && out.reason).toMatch(reason)
  })

  describe('a teacherSolution is strict, and a failing one is dropped while the question stays', () => {
    const q = (statement: string, teacherSolution: string, page = 1) => ({ questions: [{ page, number: '1', statement, topics: ['a'], teacherSolution }] })
    const only = (raw: unknown) => {
      const out = check(raw)
      expect(out.ok).toBe(true)
      return out.ok ? out.questions[0]! : undefined
    }
    // a PDF whose text has a question and no solution at all
    const bare = [{ pageNum: 1, text: 'Question 1. Let f of x equals x cubed. Find the derivative of f at x equals 2.' }]
    const checkBare = (raw: unknown) => validateExamSubmission(raw, bare, 'e.pdf', 'k1')

    it('drops a mostly-math solution that is not in the PDF, keeps the question', () => {
      const out = checkBare(q('Let $f(x) = x^3$. Find the derivative of $f$ at $x = 2$.', "$f'(x) = 3x^2$, so $f'(2) = 12$"))
      expect(out.ok).toBe(true)
      expect(out.ok && out.questions).toHaveLength(1)
      expect(out.ok && out.questions[0]).not.toHaveProperty('teacherSolution')
    })

    it('drops a solution with plain words that are not in the PDF', () => {
      expect(only(q('Explain why the secant line approaches the tangent line', 'Use the mean value theorem on the compact interval.', 2))).not.toHaveProperty('teacherSolution')
    })

    it('drops a words-only solution whose numbers are not in the PDF', () => {
      expect(only(q('Explain why the secant line approaches the tangent line', 'let the second point approach the first and the slope settles at 42.', 2))).not.toHaveProperty('teacherSolution')
    })

    it('drops a solution with nothing in it that the PDF could confirm', () => {
      expect(only(q('Explain why the secant line approaches the tangent line', '$y = x$', 2))).not.toHaveProperty('teacherSolution')
    })

    it('keeps a real solution that is in the PDF text', () => {
      expect(only(q('Explain why the secant line approaches the tangent line', 'let the second point approach the first and the slope settles.', 2))).toHaveProperty('teacherSolution')
      const withMath = [{ pageNum: 1, text: 'Question 1. Find the derivative of x cubed at 2. Solution: the derivative is 3 x2 so the value at 2 is 12.' }]
      const out = validateExamSubmission(q('Find the derivative of $x^3$ at $2$.', 'the derivative is $3x^2$ so the value at $2$ is $12$.'), withMath, 'e.pdf', 'k1')
      expect(out.ok && out.questions[0]!.teacherSolution).toBe('the derivative is $3x^2$ so the value at $2$ is $12$.')
    })
  })

  it('keeps at most three topics', () => {
    const out = check({ questions: [{ page: 1, number: '1', statement: 'Compute the average rate of change', topics: ['a', 'b', 'c', 'd'] }] })
    expect(out.ok && out.questions[0]!.topics).toEqual(['a', 'b', 'c'])
  })
})

describe('teacher review routes and the student boundary', () => {
  async function upload(app: ReturnType<typeof createApp>, user: User, kind = 'exam') {
    const form = new FormData()
    form.set('file', new File([EXAM_PDF], 'precalc-exam.pdf', { type: 'application/pdf' }))
    form.set('kind', kind)
    const res = await app.request('/api/lectures/lec-1/documents', { method: 'POST', headers: { 'X-User-Id': user.id }, body: form })
    return { res, body: (await res.json()) as { document: { id: string; meta: Record<string, unknown> } } }
  }
  function build(turns: ScriptedTurn[]) {
    const s = setup(turns)
    const app = createApp({
      store: s.store,
      runTurn: () => Promise.resolve(),
      ingestDocument: createIngestDocument(s.store, s.blobs, s.extractExam),
      turnDeps: {} as never,
      info: { model: 'm', provider: 'p' },
    })
    const call = (user: User, method: string, path: string, body?: unknown) =>
      app.request(path, { method, headers: { 'X-User-Id': user.id, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
    return { ...s, app, call }
  }

  it('uploads an exam through the route, then the teacher reads the extracted questions', async () => {
    const { app, call } = build([submit(submission())])
    const { res, body } = await upload(app, teacher)
    expect(res.status).toBe(201)
    const got = await call(teacher, 'GET', `/api/lectures/lec-1/documents/${body.document.id}/questions`)
    expect(got.status).toBe(200)
    const json = (await got.json()) as { questions: Array<{ id: string }>; extraction: { status: string } }
    expect(json.questions.map((q) => q.id)).toEqual([expect.stringMatching(/^precalc-exam-[0-9a-f]{6}-q1$/), expect.stringMatching(/^precalc-exam-[0-9a-f]{6}-q2$/)])
    expect(json.extraction.status).toBe('ok')
  })

  it('replaces the questions with the teacher\'s corrected list and the practice bank follows', async () => {
    const { app, call, store } = build([submit(submission())])
    const { body } = await upload(app, teacher)
    const path = `/api/lectures/lec-1/documents/${body.document.id}/questions`
    const fixed = [{ id: 'precalc-exam-q2', statement: 'Explain why the secant line approaches the tangent line.', topics: ['limits'], points: 6, source: 'precalc-exam.pdf, page 2, question 2' }]
    const put = await call(teacher, 'PUT', path, { questions: fixed })
    expect(put.status).toBe(200)
    expect(await loadExamBank(store, 'lec-1')).toEqual(fixed)
    expect(((await (await call(teacher, 'GET', path)).json()) as { extraction: { status: string } }).extraction.status).toBe('reviewed')
  })

  it('rejects an invalid replacement and leaves the stored questions untouched', async () => {
    const { app, call, store } = build([submit(submission())])
    const { body } = await upload(app, teacher)
    const path = `/api/lectures/lec-1/documents/${body.document.id}/questions`
    for (const bad of [{ questions: [{ id: 'q', statement: '' }] }, { questions: [{ statement: 'no id' }] }, { questions: 'nope' }, {}, { questions: [{ id: 'a', statement: 's' }, { id: 'a', statement: 't' }] }]) {
      expect((await call(teacher, 'PUT', path, bad)).status, JSON.stringify(bad)).toBe(400)
    }
    expect(await loadExamBank(store, 'lec-1')).toHaveLength(2)
  })

  it('answers 404 for a document that is not an exam or not in the lecture, 403 for another teacher', async () => {
    const { app, call } = build([])
    const { body } = await upload(app, teacher, 'slides')
    expect((await call(teacher, 'GET', `/api/lectures/lec-1/documents/${body.document.id}/questions`)).status).toBe(404)
    expect((await call(teacher, 'GET', '/api/lectures/lec-1/documents/ghost/questions')).status).toBe(404)
    expect((await call(otherTeacher, 'GET', `/api/lectures/lec-1/documents/${body.document.id}/questions`)).status).toBe(403)
  })

  it('never shows a student the questions, the solutions or documents.meta, on any student-facing route', async () => {
    const { app, call, store } = build([submit(submission())])
    const { body } = await upload(app, teacher)
    const path = `/api/lectures/lec-1/documents/${body.document.id}/questions`
    const leaks = ['teacherSolution', 'the slope settles', 'precalc-exam-', 'storageKey']
    const routes: Array<[string, string, unknown?]> = [
      ['GET', path],
      ['PUT', path, { questions: [{ id: 'x', statement: 'y' }] }],
      ['GET', '/api/lectures/lec-1/documents'],
      ['GET', '/api/courses'],
      ['GET', '/api/lectures/lec-1'],
      ['GET', '/api/lectures/lec-1/roadmap'],
      ['GET', '/api/courses/c1/notes'],
    ]
    for (const [method, route, payload] of routes) {
      const res = await call(student, method, route, payload)
      const text = await res.text()
      for (const leak of leaks) expect(text, `${method} ${route}`).not.toContain(leak)
    }
    expect((await call(student, 'GET', path)).status).toBe(403)
    expect((await call(student, 'PUT', path, { questions: [{ id: 'x', statement: 'y' }] })).status).toBe(403)
    expect((await call(student, 'GET', '/api/lectures/lec-1/documents')).status).toBe(403)
    expect(await loadExamBank(store as DataStore, 'lec-1')).toHaveLength(2)
  })
})
