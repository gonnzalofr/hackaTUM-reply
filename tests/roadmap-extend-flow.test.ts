import { describe, expect, it } from 'vitest'
import { SSEEventSchema, type SSEEvent } from '../shared/core'
import { EffectiveRoadmapSchema } from '../shared/roadmap'
import { runTurn } from '../server/agent/core/run-turn'
import { MODES } from '../server/agent/modes'
import { createSeededMemoryStore, SEED_IDS } from '../server/db/seed'
import { createScriptedModelFn, reply, textBlock, toolUseBlock } from '../server/llm/fake'
import { DEFAULT_PROFILE } from '../server/llm/profiles'

// The client (`useSession`) drops a `roadmap_updated` whose payload fails `EffectiveRoadmapSchema`, silently: the real
// tool through the real visual mode must therefore emit a payload that schema accepts, with the student's node in it.
describe('roadmap_extend reaches the client', () => {
  it('emits roadmap_updated, after the tool card and before the turn ends, with the added node and its reason', async () => {
    const store = await createSeededMemoryStore()
    const course = (await store.listCourses(SEED_IDS.alex))[0]!
    const lecture = (await store.listLectures(course.id))[0]!
    const session = await store.getOrCreateSession({ userId: SEED_IDS.alex, lectureId: lecture.id, kind: 'student', mode: 'visual' })
    const base = (await store.getRoadmap(lecture.id, 'published'))!
    const attachesTo = base.nodes[0]!.id
    const events: SSEEvent[] = []
    const model = createScriptedModelFn([
      reply([toolUseBlock('roadmap_extend', { nodes: [{ id: 'sign-rule', title: 'Signs of products', attachesTo, reason: 'Two answers point at the sign of a product.' }] }, 'e1')], 'tool_use'),
      reply([textBlock('Let us start with signs.')]),
    ])
    await runTurn(
      { store, model, modelId: DEFAULT_PROFILE.id, modes: MODES },
      { sessionId: session.id, userId: SEED_IDS.alex, input: { type: 'text', text: 'I do not get it' }, emit: (e) => events.push(e) },
    )
    const types = events.map((e) => e.type)
    expect(types).toContain('roadmap_updated')
    expect(types.indexOf('roadmap_updated')).toBeGreaterThan(types.indexOf('tool_card'))
    expect(types.indexOf('roadmap_updated')).toBeLessThan(types.indexOf('turn_end'))
    const wire = SSEEventSchema.parse(JSON.parse(JSON.stringify(events.find((e) => e.type === 'roadmap_updated'))))
    if (wire.type !== 'roadmap_updated') throw new Error('wrong event')
    const roadmap = EffectiveRoadmapSchema.parse(wire.roadmap)
    expect(roadmap.nodes.find((n) => n.id === 'sign-rule')).toMatchObject({ origin: 'student', reason: 'Two answers point at the sign of a product.' })
    expect(roadmap.edges).toContainEqual({ from: attachesTo, to: 'sign-rule' })
  })
})
