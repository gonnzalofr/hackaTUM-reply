/**
 * Acceptance checks 1-4 from TASKS.md, run against the real HTTP app.
 * Check 5 (public URL, 390px, p95 latency) is manual - see TASKS.md.
 */
import { describe, expect, it, vi } from 'vitest'
import { createApp } from '../server/app'
import { leaksClaim, type Grader } from '../server/assess'
import { heuristicGrade } from '../server/heuristic'
import { getQuestion, QUESTIONS } from '../src/mocks/questions'
import { AssessmentSchema, type Assessment } from '../src/types/contracts'
import { PublicKnowledgeGraphSchema } from '../src/types/knowledgeGraph'

const demo = createApp({ demoMode: true, model: 'x', grade: () => Promise.reject(new Error('must not be called')) })

async function post(app: ReturnType<typeof createApp>, body: unknown) {
  const res = await app.request('/api/assess', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })
  return { status: res.status, json: (await res.json()) as Assessment & { code?: string } }
}
const example = (qid: string, label: 'weak' | 'strong') => getQuestion(qid)!.examples.find((e) => e.label === label)!.text

describe('check 1 - agreeing with Kai gets probed, never told', () => {
  it('flags the reinforced belief, keeps answers hidden and has Kai double down', async () => {
    const q = getQuestion('sp-dijkstra-pq')!
    const { status, json } = await post(demo, { questionId: q.id, answer: example(q.id, 'weak'), confidence: 4 })
    expect(status).toBe(200)
    expect(AssessmentSchema.parse(json)).toBeTruthy()
    expect(json.claims.some((c) => c.status === 'missing')).toBe(true)
    expect(json.belief).toMatchObject({ misconceptionId: 'mc-edge-weight-key', status: 'reinforced', correction: null })
    expect(json.misconceptions).toEqual([{ id: 'mc-edge-weight-key', text: q.misconceptions[0].text, correction: null }])
    // Kai doubles down on the belief first (authored misconception probe), before asking about missing claims.
    expect(json.followUp).toBe(q.misconceptions[0].probe)
    expect(json.final).toBe(false)
    for (const secret of [...q.keyClaims.map((kc) => kc.text), q.misconceptions[0].correction]) {
      expect(leaksClaim(json.followUp!, secret)).toBe(false)
    }
    // Uncovered claim texts are not sent to the client mid-round.
    expect(json.claims.filter((c) => c.status !== 'covered').every((c) => c.text === null)).toBe(true)
  })
})

describe('check 2 - demo journey', () => {
  it.each(QUESTIONS.map((q) => q.id))('%s strong reply: Kai gets everything, belief corrected, no follow-up', async (qid) => {
    const { json } = await post(demo, { questionId: qid, answer: example(qid, 'strong'), confidence: 4 })
    expect(json.claims.every((c) => c.status === 'covered')).toBe(true)
    expect(json.belief.status).toBe('corrected')
    expect(json.belief.correction).toBeTruthy()
    expect(json.misconceptions).toEqual([])
    expect(json.followUp).toBeNull()
    expect(json.final).toBe(true)
    expect(json.score).toBe(1)
  })
  it.each(QUESTIONS.map((q) => q.id))('%s weak reply agrees with Kai and gets a follow-up', async (qid) => {
    const { json } = await post(demo, { questionId: qid, answer: example(qid, 'weak'), confidence: 4 })
    expect(json.belief.status).toBe('reinforced')
    expect(json.followUp).toBeTruthy()
    expect(json.score).toBeLessThan(0.5)
  })
  it('correcting Kai in the follow-up raises the score and fixes the belief; round ends after MAX_FOLLOW_UPS', async () => {
    const q = getQuestion('sp-dijkstra-pq')!
    const weak = example(q.id, 'weak')
    const first = await post(demo, { questionId: q.id, answer: weak, confidence: 4 })
    const turn1 = { followUp: first.json.followUp!, answer: 'No, the queue is not ordered by single edges. The key is the tentative distance from the source, the whole path length, and it gets updated with decrease-key when we relax an edge.' }
    const second = await post(demo, { questionId: q.id, answer: weak, confidence: 4, turns: [turn1] })
    expect(second.json.score).toBeGreaterThan(first.json.score)
    expect(second.json.belief.status).toBe('corrected')
    expect(second.json.belief.correction).toBe(q.misconceptions[0].correction)
    expect(second.json.final).toBe(false)
    expect(second.json.followUp).not.toBe(turn1.followUp)
    const turn2 = { followUp: second.json.followUp!, answer: 'Not sure.' }
    const third = await post(demo, { questionId: q.id, answer: weak, confidence: 4, turns: [turn1, turn2] })
    expect(third.json.final).toBe(true)
    expect(third.json.claims.every((c) => c.text)).toBe(true) // everything revealed at the end
  })
  it('stays unfinished while the learner still agrees with a misconception, even with every claim covered', async () => {
    const q = getQuestion('sp-dijkstra-negative')!
    const answer = `${example(q.id, 'strong')} But honestly it can also loop forever sometimes.`
    const { json } = await post(demo, { questionId: q.id, answer, confidence: 3 })
    expect(json.claims.every((c) => c.status === 'covered')).toBe(true)
    expect(json.belief.status).toBe('reinforced')
    expect(json.final).toBe(false)
    expect(json.followUp).toBe(q.misconceptions.find((m) => m.id === 'mc-infinite-loop')!.probe)
  })
})

describe('offline grader reads negation', () => {
  const q = getQuestion('sp-dijkstra-negative')!
  it.each([
    ['No, it doesn’t loop forever.', false],
    ['It never loops forever, it just stops.', false],
    ['Yes, it loops forever.', true],
    ['It is not slow. It can loop forever though.', true],
  ])('%s → asserts misconception: %s', (answer, expected) => {
    expect(heuristicGrade(q, [answer]).misconceptionIds.includes('mc-infinite-loop')).toBe(expected)
  })
})

describe('dodged follow-ups', () => {
  it('keeps asking when the learner dodged', async () => {
    const q = getQuestion('sp-dijkstra-negative')!
    const first = await post(demo, { questionId: q.id, answer: example(q.id, 'weak'), confidence: 4 })
    const dodge = { followUp: first.json.followUp!, answer: 'I think it just gets confused.' }
    const second = await post(demo, { questionId: q.id, answer: example(q.id, 'weak'), confidence: 4, turns: [dodge] })
    expect(second.json.followUp).toBeTruthy()
    expect(second.json.followUp).not.toBe(dodge.followUp)
    expect(second.json.final).toBe(false)
  })
})

describe('check 3 - empty / error states', () => {
  it('rejects an empty answer with a readable message', async () => {
    const { status, json } = await post(demo, { questionId: 'sp-dijkstra-negative', answer: '   ', confidence: 3 })
    expect(status).toBe(400)
    expect(json.code).toBe('VALIDATION')
  })
  it('404s an unknown question and 400s garbage JSON', async () => {
    expect((await post(demo, { questionId: 'nope', answer: 'x', confidence: 3 })).status).toBe(404)
    const res = await demo.request('/api/assess', { method: 'POST', body: '{', headers: { 'content-type': 'application/json' } })
    expect(res.status).toBe(400)
  })
  it('invalid model output is retried once, then falls back to the offline grader', async () => {
    const grade = vi.fn<Grader>().mockRejectedValue(new Error('unparseable output'))
    const app = createApp({ demoMode: false, model: 'm', grade })
    const { status, json } = await post(app, { questionId: 'sp-dijkstra-negative', answer: example('sp-dijkstra-negative', 'weak'), confidence: 4 })
    expect(status).toBe(200)
    expect(grade).toHaveBeenCalledTimes(2)
    expect(json.source).toBe('fallback')
    expect(json.followUp).toBeTruthy()
  })
  it('a network error falls back immediately without retrying', async () => {
    const grade = vi.fn<Grader>().mockRejectedValue(new Error('ECONNRESET'))
    const { json } = await post(createApp({ demoMode: false, model: 'm', grade }), { questionId: 'hash-tombstone', answer: 'no idea', confidence: 1 })
    expect(grade).toHaveBeenCalledTimes(1)
    expect(json.source).toBe('fallback')
  })
})

describe('guardrails on live output', () => {
  const q = getQuestion('sp-dijkstra-negative')!
  const answer = 'Dijkstra picks the closest node and never updates it.'
  it('replaces a follow-up that leaks a misconception correction', async () => {
    const grade: Grader = async () => ({
      claims: q.keyClaims.map((c) => ({ claimId: c.id, status: 'missing', evidence: null })),
      misconceptionIds: [],
      followUp: `Hmm, so ${q.misconceptions[0].correction}`,
    })
    const { json } = await post(createApp({ demoMode: false, model: 'm', grade }), { questionId: q.id, answer, confidence: 3 })
    expect(json.followUp).toBe(q.keyClaims[0].probe)
  })
  it('replaces a leaking follow-up with the authored probe', async () => {
    const grade: Grader = async () => ({
      claims: q.keyClaims.map((c) => ({ claimId: c.id, status: c.id === 'greedy-final' ? 'covered' : 'missing', evidence: c.id === 'greedy-final' ? 'picks the closest node' : null })),
      misconceptionIds: [],
      followUp: `Did you consider that ${q.keyClaims[2].text}`,
    })
    const { json } = await post(createApp({ demoMode: false, model: 'm', grade }), { questionId: q.id, answer, confidence: 3 })
    expect(json.source).toBe('live')
    expect(json.followUp).toBe(q.keyClaims[1].probe)
  })
  it('downgrades "covered" without a verbatim quote to "partial"', async () => {
    const grade: Grader = async () => ({
      claims: q.keyClaims.map((c) => ({ claimId: c.id, status: 'covered', evidence: 'something the student never said' })),
      misconceptionIds: [],
      followUp: null,
    })
    const { json } = await post(createApp({ demoMode: false, model: 'm', grade }), { questionId: q.id, answer, confidence: 3 })
    expect(json.claims.every((c) => c.status === 'partial')).toBe(true)
    expect(json.score).toBe(0.5)
    expect(json.followUp).toBeTruthy() // code, not the model, decides there must be a follow-up
  })
})

describe('check 4 - demo mode needs no network', () => {
  it('health reports demo mode and questions/graph strip the answers', async () => {
    expect(await (await demo.request('/api/health')).json()).toMatchObject({ ok: true, demoMode: true })
    const qs = await (await demo.request('/api/questions')).json()
    expect(JSON.stringify(qs)).not.toContain(getQuestion('sp-dijkstra-negative')!.keyClaims[0].text)

    const graphRes = await demo.request('/api/graph')
    expect(graphRes.status).toBe(200)
    const graphJson = await graphRes.json()
    expect(PublicKnowledgeGraphSchema.parse(graphJson)).toBeTruthy()
    const serialized = JSON.stringify(graphJson)
    for (const q of QUESTIONS) {
      for (const kc of q.keyClaims) expect(serialized).not.toContain(kc.text)
      for (const m of q.misconceptions) {
        expect(serialized).not.toContain(m.text)
        expect(serialized).not.toContain(m.correction)
      }
    }
  })
})
