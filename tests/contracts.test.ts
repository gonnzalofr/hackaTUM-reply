import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { MODES } from '../server/agent/modes'
import { createMemoryStore } from '../server/db/memory-store'
import {
  AskCheckAnswerSchema,
  AskCheckInputSchema,
  MODE_IDS,
  SSEEventSchema,
  TurnInputSchema,
} from '../shared/core'
import { resolveSceneId } from '../shared/modes/visual'
import { buildEffectiveRoadmap } from '../shared/roadmap'

describe('frozen contracts', () => {
  it('keeps the ask_check field order: type, nodeId first; explanation before correctAnswer', () => {
    const keys = Object.keys(AskCheckInputSchema.shape)
    expect(keys.slice(0, 2)).toEqual(['type', 'nodeId'])
    expect(keys.indexOf('explanation')).toBeLessThan(keys.indexOf('correctAnswer'))
    const json = z.toJSONSchema(AskCheckInputSchema) as { properties: Record<string, unknown> }
    expect(Object.keys(json.properties).slice(0, 2)).toEqual(['type', 'nodeId'])
  })

  it('omits confidence on dontKnow and requires it on a real answer', () => {
    expect(AskCheckAnswerSchema.safeParse({ dontKnow: true }).success).toBe(true)
    expect(AskCheckAnswerSchema.safeParse({ dontKnow: false, values: ['a'] }).success).toBe(false)
    expect(AskCheckAnswerSchema.safeParse({ dontKnow: false, values: ['a'], confidence: 70 }).success).toBe(true)
    expect(AskCheckAnswerSchema.safeParse({ dontKnow: false, values: ['a'], confidence: 101 }).success).toBe(false)
  })

  it('parses every turn input and SSE event shape', () => {
    for (const t of [
      { type: 'text', text: 'hi' },
      { type: 'answer', toolUseId: 'tu_1', answer: { dontKnow: true } },
      { type: 'switch_mode', targetMode: 'socratic' },
      { type: 'next' },
      { type: 'retry' },
    ]) expect(TurnInputSchema.safeParse(t).success).toBe(true)
    expect(TurnInputSchema.safeParse({ type: 'text', text: '' }).success).toBe(false)
    expect(SSEEventSchema.safeParse({ type: 'turn_end', messageId: 'm1' }).success).toBe(true)
  })

  it('registers a module per mode with prompt fragments declared', () => {
    expect(Object.keys(MODES).sort()).toEqual([...MODE_IDS].sort())
    for (const id of MODE_IDS) expect(MODES[id].id).toBe(id)
  })

  it('validates show_visual scene ids against the manifest catalog', () => {
    const catalog = { assets: [{ id: 'unit-circle-euler', title: 'Unit circle', interactiveLab: 'unit-circle', chapters: [{ id: 'trig-waves' }] }] }
    expect(resolveSceneId(catalog, { sceneId: 'unit-circle-euler', focusStep: 'trig-waves' }).ok).toBe(true)
    expect(resolveSceneId(catalog, { sceneId: 'unit-circle' }).ok).toBe(true)
    const bad = resolveSceneId(catalog, { sceneId: 'nope' })
    expect(bad.ok).toBe(false)
  })

  it('builds the effective roadmap from base + overlay', () => {
    const eff = buildEffectiveRoadmap(
      { lectureId: 'l1', version: 1, nodes: [{ id: 'a', title: 'A', summary: '', isKey: true }], edges: [] },
      { addedNodes: [{ id: 'a-pre', title: 'Pre', attachesTo: 'a', reason: 'gap', addedAt: '' }], nodeStates: { a: 'introduced' } },
      'a',
    )
    expect(eff.nodes.map((n) => [n.id, n.origin, n.state])).toEqual([['a', 'base', 'introduced'], ['a-pre', 'student', 'upcoming']])
    expect(eff.edges).toEqual([{ from: 'a', to: 'a-pre' }])
  })
})

describe('memory store', () => {
  const seed = {
    users: [{ id: 'student-alex', role: 'student' as const, name: 'Alex', profile: {} }],
  }

  it('round-trips a session and its messages, and is idempotent on (user, lecture, kind)', async () => {
    const store = createMemoryStore(seed)
    const s = await store.getOrCreateSession({ userId: 'student-alex', lectureId: 'l1', kind: 'student', mode: 'visual' })
    const again = await store.getOrCreateSession({ userId: 'student-alex', lectureId: 'l1', kind: 'student', mode: 'socratic' })
    expect(again.id).toBe(s.id)
    expect(again.mode).toBe('visual')

    const m1 = await store.appendMessage(s.id, { sessionId: s.id, role: 'user', mode: 'visual', modelId: null, content: [{ type: 'text', text: 'hello' }], uiPayload: null, status: 'ok' })
    const m2 = await store.appendMessage(s.id, { sessionId: s.id, role: 'assistant', mode: 'visual', modelId: 'm', content: [{ type: 'text', text: 'hi' }], uiPayload: null, status: 'ok' })
    expect([m1.seq, m2.seq]).toEqual([1, 2])
    const listed = await store.listMessages(s.id)
    expect(listed.map((m) => m.id)).toEqual([m1.id, m2.id])
    expect(listed[0]!.content).toEqual([{ type: 'text', text: 'hello' }])
  })

  it('writes the session anchor once, even when two creates race', async () => {
    const store = createMemoryStore(seed)
    const anchor = { sessionId: '', role: 'marker' as const, mode: 'visual' as const, modelId: null, content: [{ type: 'text' as const, text: 'anchor' }], uiPayload: null, status: 'ok' as const }
    const input = { userId: 'student-alex', lectureId: 'l1', kind: 'student' as const, mode: 'visual' as const, initialMessage: anchor }
    const [a, b] = await Promise.all([store.getOrCreateSession(input), store.getOrCreateSession(input)])
    expect(a.id).toBe(b.id)
    expect((await store.listMessages(a.id)).length).toBe(1)
  })

  it('rejects a second answer to the same tool_use', async () => {
    const store = createMemoryStore(seed)
    const s = await store.getOrCreateSession({ userId: 'student-alex', lectureId: 'l1', kind: 'student', mode: 'visual' })
    const ans = { sessionId: s.id, studentId: 'student-alex', lectureId: 'l1', nodeId: 'a', toolUseId: 'tu_9', mode: 'visual' as const, questionKind: 'ask_check' as const, correct: true, confidence: 70, dontKnow: false, studentText: null, meta: {} }
    const msg = { sessionId: s.id, role: 'user' as const, mode: 'visual' as const, modelId: null, content: [{ type: 'tool_result' as const, tool_use_id: 'tu_9', content: 'ok' }], uiPayload: null, status: 'ok' as const }
    await store.saveAnswerWithResult(ans, msg)
    await expect(store.saveAnswerWithResult(ans, msg)).rejects.toThrow(/duplicate answer/)
  })

  it('saves an answer and its tool_result message together, and honours the turn lock TTL', async () => {
    const store = createMemoryStore(seed)
    const s = await store.getOrCreateSession({ userId: 'student-alex', lectureId: 'l1', kind: 'student', mode: 'visual' })
    const { answer, message } = await store.saveAnswerWithResult(
      { sessionId: s.id, studentId: 'student-alex', lectureId: 'l1', nodeId: 'a', toolUseId: 'tu_1', mode: 'visual', questionKind: 'ask_check', correct: true, confidence: 70, dontKnow: false, studentText: null, meta: {} },
      { sessionId: s.id, role: 'user', mode: 'visual', modelId: null, content: [{ type: 'tool_result', tool_use_id: 'tu_1', content: 'correct' }], uiPayload: null, status: 'ok' },
    )
    expect(message.seq).toBe(1)
    expect(await store.listAnswers({ studentId: 'student-alex', lectureId: 'l1', sessionId: s.id })).toEqual([answer])

    expect(await store.tryLockSession(s.id, 120_000)).toBe(true)
    expect(await store.tryLockSession(s.id, 120_000)).toBe(false)
    expect(await store.tryLockSession(s.id, 0)).toBe(true) // a lock older than the TTL is stale
    await store.unlockSession(s.id)
    expect(await store.tryLockSession(s.id, 120_000)).toBe(true)
  })
})

describe('mode groups (presentation of the stored modes)', () => {
  it('puts every stored mode in exactly one group, except the teacher roadmap mode', async () => {
    const { MODE_IDS, MODE_GROUPS, modeGroupOf } = await import('../shared/core')
    for (const mode of MODE_IDS) {
      const groups = Object.values(MODE_GROUPS).filter((modes) => (modes as readonly string[]).includes(mode))
      expect(groups.length, mode).toBe(mode === 'teacher-roadmap' ? 0 : 1)
    }
    expect(modeGroupOf('socratic')).toBe('prepare')
    expect(modeGroupOf('diagnose')).toBe('prepare')
    expect(modeGroupOf('practice')).toBe('practice')
    expect(modeGroupOf('teacher-roadmap')).toBeNull()
  })
})
