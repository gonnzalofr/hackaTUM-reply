import { describe, expect, it } from 'vitest'
import { applyEvent, fromPublicMessages, dismissPending, dropLastUser, dropTrailingAssistant, hasActiveProblem, hasPendingCard, inputPersisted, markAnswered, type Item } from '../src/features/session/transcript'
import { focusStepOf, opensLab } from '../src/features/visual/scene-params'
import { badgeKey } from '../src/lib/badge-key'
import { publicMessages } from '../server/routes/sessions'
import { orderNodes } from '../src/features/student/roadmap-utils'
import { SSEEventSchema } from '../shared/core'
import { buildEffectiveRoadmap, EffectiveRoadmapSchema } from '../shared/roadmap'

const run = (events: Parameters<typeof applyEvent>[1][]): Item[] => events.reduce(applyEvent, [] as Item[])

describe('transcript reducer', () => {
  it('streams text deltas into one block and keeps cards after it', () => {
    const items = run([
      { type: 'turn_start', sessionId: 's', mode: 'visual' },
      { type: 'text_delta', text: 'Hel' },
      { type: 'text_delta', text: 'lo' },
      { type: 'tool_card', toolUseId: 't1', name: 'ask_check', ui: {} },
    ])
    expect(items).toHaveLength(1)
    expect(items[0]!.blocks).toMatchObject([{ kind: 'text', text: 'Hello' }, { kind: 'tool_card', toolUseId: 't1', state: 'pending' }])
  })

  it('shows non-question tools as already answered and grades a card by tool_use id', () => {
    let items = run([
      { type: 'tool_card', toolUseId: 'v', name: 'show_visual', ui: {} },
      { type: 'tool_card', toolUseId: 'q', name: 'ask_check', ui: {} },
    ])
    expect(items[0]!.blocks.map((b) => b.kind === 'tool_card' && b.state)).toEqual(['answered', 'pending'])
    expect(hasPendingCard(items)).toBe(true)
    items = markAnswered(items, 'q', { dontKnow: true })
    items = applyEvent(items, { type: 'answer_graded', toolUseId: 'q', grade: { correct: false, selected: [], correctAnswer: ['a'], explanation: 'because' } })
    expect(hasPendingCard(items)).toBe(false)
    expect(items[0]!.blocks[1]).toMatchObject({ state: 'answered', grade: { correct: false } })
  })

  it('dismisses pending cards on a mode switch and adds a marker', () => {
    let items = run([{ type: 'tool_card', toolUseId: 'q', name: 'ask_socratic', ui: {} }])
    items = dismissPending(items)
    expect(items[0]!.blocks[0]).toMatchObject({ state: 'dismissed' })
    items = applyEvent(items, { type: 'mode_changed', mode: 'socratic', nodeId: null })
    expect(items[items.length - 1]).toMatchObject({ role: 'marker' })
  })

  it('drops only a trailing assistant item for a retry', () => {
    const items = run([{ type: 'turn_start', sessionId: 's', mode: 'visual' }, { type: 'text_delta', text: 'half' }])
    expect(dropTrailingAssistant(items)).toEqual([])
    expect(dropTrailingAssistant([{ id: 'u', role: 'user', blocks: [] }])).toHaveLength(1)
  })
})

describe('reload from GET /api/sessions/:id', () => {
  it('keeps each card state, answer and grade from the public message', () => {
    const items = fromPublicMessages([
      {
        id: 'm1',
        seq: 2,
        role: 'assistant',
        mode: 'visual',
        createdAt: '',
        blocks: [
          { kind: 'tool_card', toolUseId: 'a', name: 'ask_check', ui: {}, state: 'answered', answer: { dontKnow: true }, grade: { correct: false, selected: [], correctAnswer: ['x'], explanation: 'e' } },
          { kind: 'tool_card', toolUseId: 'b', name: 'ask_socratic', ui: {}, state: 'dismissed' },
          { kind: 'tool_card', toolUseId: 'c', name: 'ask_check', ui: {}, state: 'pending' },
        ],
      },
    ])
    expect(items[0]!.blocks.map((b) => b.kind === 'tool_card' && b.state)).toEqual(['answered', 'dismissed', 'pending'])
    expect(items[0]!.blocks[0]).toMatchObject({ answer: { dontKnow: true }, grade: { correct: false } })
    expect(hasPendingCard(items)).toBe(true)
  })
})

describe('roadmap_updated payload', () => {
  it('parses an EffectiveRoadmap with a student node and its reason', () => {
    const ev = SSEEventSchema.parse({
      type: 'roadmap_updated',
      roadmap: { lectureId: 'l', version: 1, currentNodeId: null, edges: [{ from: 'a', to: 'g' }], nodes: [{ id: 'g', title: 'Gap', summary: '', isKey: false, sceneIds: [], origin: 'student', reason: 'why', state: 'upcoming' }] },
    })
    if (ev.type !== 'roadmap_updated') throw new Error('wrong event')
    expect(EffectiveRoadmapSchema.parse(ev.roadmap).nodes[0]).toMatchObject({ origin: 'student', reason: 'why' })
    expect(EffectiveRoadmapSchema.safeParse({ nodes: 'x' }).success).toBe(false)
  })
})

describe('roadmap ordering', () => {
  it('places a student-added node under the base node it attaches to, with its reason', () => {
    const rm = buildEffectiveRoadmap(
      {
        lectureId: 'l',
        version: 1,
        nodes: [
          { id: 'a', title: 'A', summary: '', isKey: true },
          { id: 'b', title: 'B', summary: '', isKey: false },
        ],
        edges: [{ from: 'a', to: 'b' }],
      },
      { addedNodes: [{ id: 'a-gap', title: 'Gap', attachesTo: 'a', reason: 'missed the basics', addedAt: 'now' }], nodeStates: { a: 'introduced' } },
      'a',
    )
    expect(orderNodes(rm).map((n) => n.id)).toEqual(['a', 'a-gap', 'b'])
    expect(rm.nodes.find((n) => n.id === 'a-gap')).toMatchObject({ origin: 'student', reason: 'missed the basics' })
  })
})

describe('practice composer state', () => {
  const pose = { type: 'tool_card', toolUseId: 'p1', name: 'pose_exam_problem', ui: {} } as const
  const conclude = { type: 'tool_card', toolUseId: 'c1', name: 'conclude_problem', ui: {} } as const

  it('keeps the composer enabled and Next problem disabled while a problem is active, live', () => {
    let items = run([{ type: 'turn_start', sessionId: 's', mode: 'practice' }, pose])
    expect(hasPendingCard(items)).toBe(false) // the composer is not locked: practice answers are typed
    expect(hasActiveProblem(items)).toBe(true) // Next problem stays disabled
    items = applyEvent(items, { type: 'turn_start', sessionId: 's', mode: 'practice' })
    items = applyEvent(items, conclude)
    expect(hasActiveProblem(items)).toBe(false)
    expect(hasPendingCard(items)).toBe(false)
  })

  it('gives the same answer after a reload as during the stream', () => {
    const card = (name: string, toolUseId: string, state: 'pending' | 'answered') => ({ kind: 'tool_card' as const, toolUseId, name, ui: {}, state })
    const message = (id: string, seq: number, blocks: ReturnType<typeof card>[]) => ({ id, seq, role: 'assistant' as const, mode: 'practice' as const, createdAt: '', blocks })
    // Reload while the problem is open: the server marks the pose card pending.
    const open = fromPublicMessages([message('m1', 2, [card('pose_exam_problem', 'p1', 'pending')])])
    expect(hasPendingCard(open)).toBe(false)
    expect(hasActiveProblem(open)).toBe(true)
    // Reload after the conclude: the server marks the pose answered; a trailing conclude card is not a question either.
    const done = fromPublicMessages([message('m1', 2, [card('pose_exam_problem', 'p1', 'answered')]), message('m2', 4, [card('conclude_problem', 'c1', 'pending')])])
    expect(hasPendingCard(done)).toBe(false)
    expect(hasActiveProblem(done)).toBe(false)
  })

  it('reproduces the reload soft-lock from the server projection of a real posed problem', () => {
    const items = fromPublicMessages(
      publicMessages([
        { id: 'a', sessionId: 's', seq: 2, role: 'assistant', mode: 'practice', modelId: 'm', status: 'ok', createdAt: '', uiPayload: { p1: { statement: 'q' } }, content: [{ type: 'tool_use', id: 'p1', name: 'pose_exam_problem', input: {} }] },
        { id: 'b', sessionId: 's', seq: 3, role: 'user', mode: 'practice', modelId: null, status: 'ok', createdAt: '', uiPayload: null, content: [{ type: 'tool_result', tool_use_id: 'p1', content: 'posed' }] },
      ]),
    )
    expect(items[0]!.blocks[0]).toMatchObject({ name: 'pose_exam_problem', state: 'pending' })
    expect(hasPendingCard(items)).toBe(false)
  })
})

describe('recovery after a failed request', () => {
  const user = (text: string): Item => ({ id: 'u', role: 'user', blocks: [{ kind: 'text', text }] })
  const assistantWith = (toolUseId: string, state: 'pending' | 'answered'): Item => ({ id: 'a', role: 'assistant', blocks: [{ kind: 'tool_card', toolUseId, name: 'ask_check', ui: {}, state }] })

  it('knows whether the server stored the input', () => {
    expect(inputPersisted({ type: 'text', text: 'hi' }, { mode: 'visual' }, [user('hi')])).toBe(true)
    expect(inputPersisted({ type: 'text', text: 'hi' }, { mode: 'visual' }, [user('earlier')])).toBe(false)
    expect(inputPersisted({ type: 'answer', toolUseId: 'q', answer: { dontKnow: true } }, { mode: 'visual' }, [assistantWith('q', 'answered')])).toBe(true)
    expect(inputPersisted({ type: 'answer', toolUseId: 'q', answer: { dontKnow: true } }, { mode: 'visual' }, [assistantWith('q', 'pending')])).toBe(false)
    expect(inputPersisted({ type: 'switch_mode', targetMode: 'socratic' }, { mode: 'socratic' }, [])).toBe(true)
    expect(inputPersisted({ type: 'switch_mode', targetMode: 'socratic' }, { mode: 'visual' }, [])).toBe(false)
    expect(inputPersisted({ type: 'retry' }, { mode: 'visual' }, [])).toBe(true)
  })

  it('takes back the optimistic bubble of an unsent text and nothing else', () => {
    expect(dropLastUser([user('a'), assistantWith('q', 'answered'), user('b')], 'b').map((i) => i.id)).toEqual(['u', 'a'])
    expect(dropLastUser([user('a')], 'b')).toHaveLength(1)
    expect(dropLastUser([], 'b')).toEqual([])
  })
})

describe('small UI fixes', () => {
  it('opens the interactive lab when params are given, even for a clip asset id', () => {
    expect(opensLab({ kind: 'asset', params: { x0: 2 } })).toBe(true)
    expect(opensLab({ kind: 'asset' })).toBe(false)
    expect(opensLab({ kind: 'asset', params: {} })).toBe(false)
    expect(opensLab({ kind: 'lab' })).toBe(true)
  })

  it('reads the debug chapter from ?step= as well as ?focusStep=', () => {
    expect(focusStepOf(new URLSearchParams('step=limit-to-tangent'))).toBe('limit-to-tangent')
    expect(focusStepOf(new URLSearchParams('focusStep=a&step=b'))).toBe('a')
    expect(focusStepOf(new URLSearchParams(''))).toBeUndefined()
  })

  it('keys the readiness badge by student and lecture', () => {
    expect(badgeKey('alex', 'l1')).not.toBe(badgeKey('sam', 'l1'))
    expect(badgeKey('alex', 'l1')).not.toBe(badgeKey('alex', 'l2'))
  })
})

describe('a Start that never reached the server', () => {
  it('is not counted as stored when the transcript is still empty, so the Start screen comes back', () => {
    expect(inputPersisted({ type: 'start' }, { mode: 'diagnose' }, [])).toBe(false)
    expect(inputPersisted({ type: 'start' }, { mode: 'diagnose' }, [{ id: 'a', role: 'assistant', blocks: [{ kind: 'text', text: 'Hi' }] } as never])).toBe(true)
  })
})

describe('a text message while a practice problem is open', () => {
  it('dismisses open questions only, never the open exam problem', async () => {
    const { dismissPendingQuestions } = await import('../src/features/session/transcript')
    const items = [
      { id: 'a', role: 'assistant', blocks: [
        { kind: 'tool_card', toolUseId: 'p1', name: 'pose_exam_problem', ui: {}, state: 'pending' },
        { kind: 'tool_card', toolUseId: 'q1', name: 'ask_check', ui: {}, state: 'pending' },
      ] },
    ] as never
    const out = dismissPendingQuestions(items) as unknown as { blocks: { name: string; state: string }[] }[]
    expect(out[0]!.blocks.find((b) => b.name === 'pose_exam_problem')!.state).toBe('pending')
    expect(out[0]!.blocks.find((b) => b.name === 'ask_check')!.state).toBe('dismissed')
  })
})
