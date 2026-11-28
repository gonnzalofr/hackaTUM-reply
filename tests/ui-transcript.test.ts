import { describe, expect, it } from 'vitest'
import { applyEvent, fromPublicMessages, dismissPending, dropTrailingAssistant, hasPendingCard, markAnswered, type Item } from '../src/features/session/transcript'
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
