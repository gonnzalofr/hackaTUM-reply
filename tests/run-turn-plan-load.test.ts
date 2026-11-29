import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SSEEvent, TurnInput } from '../shared/core'
import type { Roadmap } from '../shared/roadmap'
import { runTurn } from '../server/agent/core/run-turn'
import { socraticMode } from '../server/agent/modes/socratic'
import { createMemoryStore } from '../server/db/memory-store'
import type { BlobStore } from '../server/ingestion/blob-store'
import { createScriptedModelFn, reply, textBlock, toolUseBlock } from '../server/llm/fake'
import { DEFAULT_PROFILE } from '../server/llm/profiles'
import { savePlan, setPlanBlobs } from '../server/socratic/authoring/store'
import { precalcDemoLessons } from '../server/socratic/examples/precalc-demo'
import { foundationalFor, registerFoundational } from '../server/socratic/foundational'

// A teacher-authored lecture: its approved plan lives only in the file store, never in the boot-time registry.
const LECTURE = 'lecture-authored-restart'
const roadmap: Roadmap = {
  lectureId: LECTURE,
  status: 'published',
  version: 1,
  updatedAt: '2026-11-29T00:00:00Z',
  nodes: precalcDemoLessons.map((l) => ({ id: l.conceptId, title: l.name, summary: '', isKey: true })),
  edges: [],
}

function memoryBlobs(): BlobStore {
  const files = new Map<string, Uint8Array>()
  return {
    async put(key, bytes) {
      files.set(key, bytes)
    },
    async get(key) {
      const f = files.get(key)
      if (!f) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
      return f
    },
  }
}

async function world() {
  const store = createMemoryStore({
    users: [{ id: 'u1', role: 'student', name: 'U1', profile: {} }],
    lectures: [{ id: LECTURE, courseId: 'c1', title: 'L', scheduledAt: null, orderIndex: 1, meta: {} }],
    roadmaps: [roadmap],
  })
  const session = await store.getOrCreateSession({ userId: 'u1', lectureId: LECTURE, kind: 'student', mode: 'socratic' })
  const modes = { socratic: socraticMode } as never
  const play = async (script: Parameters<typeof createScriptedModelFn>[0], input: TurnInput) => {
    const events: SSEEvent[] = []
    await runTurn(
      { store, model: createScriptedModelFn(script), modelId: DEFAULT_PROFILE.id, modes },
      { sessionId: session.id, userId: 'u1', input, emit: (e) => events.push(e) },
    )
    return { events }
  }
  return { play }
}

afterEach(() => setPlanBlobs(null))

describe('a server restart does not strand an open Socratic question', () => {
  it('loads the lecture plan before the answer is graded', async () => {
    const blobs = memoryBlobs()
    setPlanBlobs(blobs)
    await savePlan(LECTURE, { draft: {} as never, approved: precalcDemoLessons })
    const w = await world()
    await w.play(
      [reply([textBlock('First question.'), toolUseBlock('ask_socratic', { nodeId: 'functions-and-graphs', source: 'foundational', questionId: 'fg-1' }, 'q1')])],
      { type: 'start' },
    )

    // A new process: nothing loaded, nothing registered, the plan only in the file store.
    setPlanBlobs(blobs)
    registerFoundational(LECTURE, [])
    expect(foundationalFor(LECTURE, 'functions-and-graphs')).toBeNull()

    const answered = await w.play([reply([textBlock('Right, well done.')])], {
      type: 'answer',
      toolUseId: 'q1',
      answer: { dontKnow: false, values: ['C'], confidence: 70 },
    })
    expect(answered.events.find((e) => e.type === 'answer_graded')).toMatchObject({ grade: { correct: true } })
  })

  it('a plan file that never answers does not hold the session lock past a short timeout', async () => {
    setPlanBlobs({ put: async () => {}, get: () => new Promise<Uint8Array>(() => {}) })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const w = await world()
    const started = Date.now()
    const r = await w.play([reply([textBlock('Hello.')])], { type: 'start' })
    expect(r.events.at(-1)).toMatchObject({ type: 'turn_end' })
    expect(Date.now() - started).toBeLessThan(4000)
  })

  it('a failing plan file does not stop the turn', async () => {
    setPlanBlobs({ put: async () => {}, get: async () => Promise.reject(new Error('network down')) })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const w = await world()
    const r = await w.play([reply([textBlock('Hello.')])], { type: 'start' })
    expect(r.events.at(-1)).toMatchObject({ type: 'turn_end' })
  })
})
