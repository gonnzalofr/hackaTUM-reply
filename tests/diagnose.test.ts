import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { ModeId } from '../shared/core'
import { buildEffectiveRoadmap, type Roadmap } from '../shared/roadmap'
import type { ToolDef, TurnCtx } from '../server/agent/core/contracts'
import { createMemoryStore } from '../server/db/memory-store'
import type { AnswerRow, StoredMessage } from '../server/db/ports'
import { deriveNodeStates } from '../server/agent/shared/roadmap/status'
import { MODES } from '../server/agent/modes'
import { DIAGNOSE_QUESTION_CAP } from '../server/agent/modes/diagnose/tools'
import { suggestModeTool } from '../server/agent/shared/tools/suggest-mode'

const BASE: Roadmap = {
  lectureId: 'l1', status: 'published', version: 1, updatedAt: '',
  nodes: [
    { id: 'functions', title: 'Functions', summary: 'f(x)', isKey: false },
    { id: 'limits', title: 'Limits', summary: 'approach', isKey: true },
    { id: 'secant-to-tangent', title: 'Secant to tangent', summary: 'limit of secants', isKey: true },
  ],
  edges: [{ from: 'functions', to: 'limits' }, { from: 'limits', to: 'secant-to-tangent' }],
}
const USERS = [{ id: 'alex', role: 'student' as const, name: 'Alex', profile: {} }]

async function setup(mode: ModeId) {
  const store = createMemoryStore({ users: USERS, roadmaps: [BASE] })
  const session = await store.getOrCreateSession({ userId: 'alex', lectureId: 'l1', kind: 'student', mode })
  const ctx: TurnCtx = {
    store, user: USERS[0]!, session, mode, roadmap: buildEffectiveRoadmap(BASE, null, null),
    signal: new AbortController().signal, now: () => new Date(), scratch: new Map(),
  }
  return { store, ctx, session }
}
const tool = (mode: ModeId, name: string, ctx: TurnCtx): ToolDef => MODES[mode].tools(ctx).find((t) => t.name === name)!
const run = (t: ToolDef, raw: unknown, ctx: TurnCtx) => t.run(t.input.parse(raw), ctx)
const verdicts = (over: Record<string, string> = {}) =>
  BASE.nodes.map((n) => ({ nodeId: n.id, verdict: over[n.id] ?? 'holds', evidence: 'answered well', inferred: false }))

describe('diagnose mode', () => {
  it('has ask_check, read_material, read_concept_note and finish_diagnosis, and no suggest_mode', async () => {
    const { ctx } = await setup('diagnose')
    expect(MODES.diagnose.tools(ctx).map((t) => t.name).sort()).toEqual(['ask_check', 'finish_diagnosis', 'read_concept_note', 'read_material'])
  })

  it('finish_diagnosis needs every roadmap concept exactly once with known ids; a valid call shows the verdicts and the suggestion', async () => {
    const { ctx } = await setup('diagnose')
    const finish = tool('diagnose', 'finish_diagnosis', ctx)
    const missing = await run(finish, { verdicts: verdicts().slice(1) }, ctx)
    expect(missing.isError).toBe(true)
    expect(missing.model).toContain('functions')
    const unknown = await run(finish, { verdicts: [...verdicts(), { nodeId: 'nope', verdict: 'unseen', evidence: 'x', inferred: true }] }, ctx)
    expect(unknown.isError).toBe(true)
    const dup = await run(finish, { verdicts: [...verdicts(), verdicts()[0]] }, ctx)
    expect(dup.isError).toBe(true)
    const ok = await run(finish, { verdicts: verdicts({ limits: 'shaky', 'secant-to-tangent': 'unseen' }), suggestedMode: 'visual', suggestedNodeId: 'secant-to-tangent', reason: 'Secant to tangent is new: see it first' }, ctx)
    expect(ok.isError).toBeUndefined()
    expect(ok.ui).toMatchObject({
      verdicts: [{ nodeId: 'functions', title: 'Functions', verdict: 'holds' }, { nodeId: 'limits', verdict: 'shaky' }, { nodeId: 'secant-to-tangent', verdict: 'unseen' }],
      suggestion: { switchTo: 'visual', nodeId: 'secant-to-tangent', label: 'Secant to tangent is new: see it first' },
    })
    expect(finish.endsTurn).toBe(true)
  })

  describe('the check-in only routes (the owner, 2026-11-29)', () => {
    const finishWith = async (over: Record<string, string>, extra: Record<string, unknown>) => {
      const { ctx } = await setup('diagnose')
      return run(tool('diagnose', 'finish_diagnosis', ctx), { verdicts: verdicts(over), ...extra }, ctx)
    }

    it('an all-holds check-in suggests socratic, never practice, whatever the model asked for', async () => {
      const r = await finishWith({}, { suggestedMode: 'practice', reason: 'Ready: try past exams' })
      expect(r.isError).toBeUndefined()
      expect(r.ui).toMatchObject({ suggestion: { switchTo: 'socratic' } })
      expect((r.ui as { suggestion: { label: string } }).suggestion.label).not.toMatch(/exam|practice/i)
    })

    it('an all-holds check-in suggests socratic even when the model suggested nothing', async () => {
      const r = await finishWith({}, {})
      expect(r.ui).toMatchObject({ suggestion: { switchTo: 'socratic' } })
    })

    it('unseen or shaky concepts suggest visual from the first such concept, whatever the model asked for', async () => {
      const unseen = await finishWith({ limits: 'unseen', 'secant-to-tangent': 'shaky' }, { suggestedMode: 'socratic' })
      expect(unseen.ui).toMatchObject({ suggestion: { switchTo: 'visual', nodeId: 'limits' } })
      const shaky = await finishWith({ 'secant-to-tangent': 'shaky' }, { suggestedMode: 'practice', suggestedNodeId: 'functions' })
      expect(shaky.ui).toMatchObject({ suggestion: { switchTo: 'visual', nodeId: 'secant-to-tangent' } })
    })
  })

  describe('evidence lines are typeset: maths between dollar signs, never plain ASCII (demo walk S3)', () => {
    const finishEvidence = async (evidence: string) => {
      const { ctx } = await setup('diagnose')
      return run(tool('diagnose', 'finish_diagnosis', ctx), { verdicts: verdicts().map((v, i) => (i === 0 ? { ...v, evidence } : v)) }, ctx)
    }
    it.each(["read f'(2) = -1 as a slope", '1/2 x^(-1/2) kept the exponent', '4x^3 - 6x term by term to 12x^2 - 6'])('refuses plain-text maths and says how to write it: %s', async (evidence) => {
      const r = await finishEvidence(evidence)
      expect(r.isError).toBe(true)
      expect(r.model).toContain('$')
      expect(r.model).toContain('LaTeX')
    })
    it('accepts plain-text maths on the third attempt: two refusals earlier in the session, then the round must be able to finish', async () => {
      const { ctx, store, session } = await setup('diagnose')
      const refuse = async (n: number) => {
        await store.appendMessage(session.id, { sessionId: session.id, role: 'assistant', mode: 'diagnose', modelId: null, content: [{ type: 'tool_use', id: `f${n}`, name: 'finish_diagnosis', input: {} }], uiPayload: null, status: 'ok' })
        await store.appendMessage(session.id, { sessionId: session.id, role: 'user', mode: 'diagnose', modelId: null, content: [{ type: 'tool_result', tool_use_id: `f${n}`, content: 'refused', is_error: true }], uiPayload: null, status: 'ok' })
      }
      const bare = { verdicts: verdicts().map((v, i) => (i === 0 ? { ...v, evidence: "read f'(2) = -1 as a slope" } : v)) }
      const finish = tool('diagnose', 'finish_diagnosis', ctx)
      await refuse(1)
      expect((await run(finish, bare, ctx)).isError).toBe(true) // one refusal so far: still refused
      await refuse(2)
      expect((await run(finish, bare, ctx)).isError).toBeUndefined() // two: accepted
      // Every other check still holds on the third attempt.
      expect((await run(finish, { verdicts: bare.verdicts.slice(1) }, ctx)).isError).toBe(true)
    })
    it('accepts the same maths in dollar signs, and prose with none', async () => {
      expect((await finishEvidence("read $f'(2) = -1$ as a slope")).isError).toBeUndefined()
      expect((await finishEvidence('$4x^3 - 6x$ term by term to $12x^2 - 6$')).isError).toBeUndefined()
      expect((await finishEvidence("answered 'I don't know'")).isError).toBeUndefined()
    })
  })

  it(`caps the round at ${DIAGNOSE_QUESTION_CAP} clean questions`, async () => {
    const { ctx, store, session } = await setup('diagnose')
    const ask = tool('diagnose', 'ask_check', ctx)
    const q = (i: number) => ({ type: 'predict', nodeId: 'limits', question: `Q${i}?`, options: [{ label: 'A' }, { label: 'B' }], explanation: 'e', correctAnswer: 'A' })
    for (let i = 0; i < DIAGNOSE_QUESTION_CAP; i++) {
      await store.appendMessage(session.id, { sessionId: session.id, role: 'assistant', mode: 'diagnose', modelId: null, content: [{ type: 'tool_use', id: `q${i}`, name: 'ask_check', input: q(i) }], uiPayload: null, status: 'ok' })
      await store.appendMessage(session.id, { sessionId: session.id, role: 'user', mode: 'diagnose', modelId: null, content: [{ type: 'tool_result', tool_use_id: `q${i}`, content: 'answered' }], uiPayload: null, status: 'ok' })
    }
    const over = await run(ask, q(99), ctx)
    expect(over.isError).toBe(true)
    expect(over.model).toContain('finish_diagnosis')
  })
})

describe('node states seeded from the diagnosis', () => {
  const session = { id: 's', userId: 'alex', lectureId: 'l1', kind: 'student' as const, mode: 'visual' as const, currentNodeId: null, createdAt: '', updatedAt: '' }
  const roadmap = buildEffectiveRoadmap(BASE, null, null)
  let seq = 0
  const row = (role: StoredMessage['role'], mode: ModeId, content: StoredMessage['content']): StoredMessage =>
    ({ id: `m${++seq}`, sessionId: 's', seq, role, mode, modelId: null, uiPayload: null, status: 'ok', createdAt: `2026-11-28T12:00:${String(seq).padStart(2, '0')}Z`, content })
  const answer = (nodeId: string, o: Partial<AnswerRow>, at: string): AnswerRow => ({
    id: at, sessionId: 's', studentId: 'alex', lectureId: 'l1', nodeId, toolUseId: `t${at}`, mode: 'diagnose', questionKind: 'ask_check',
    correct: true, confidence: 90, dontKnow: false, studentText: null, meta: {}, createdAt: at,
  ...o })
  const finishRows = (isError = false) => {
    const input = { verdicts: verdicts({ limits: 'shaky', 'secant-to-tangent': 'unseen' }), suggestedMode: 'visual', suggestedNodeId: 'limits' }
    return [
      row('assistant', 'diagnose', [{ type: 'tool_use', id: 'fin', name: 'finish_diagnosis', input }]),
      row('user', 'diagnose', [{ type: 'tool_result', tool_use_id: 'fin', content: 'recorded', ...(isError ? { is_error: true } : {}) }]),
    ]
  }

  it('holds -> introduced (never consolidated), shaky -> introduced, unseen -> upcoming; diagnose answers no longer count; position is the suggested concept', () => {
    seq = 0
    const diagQ = row('assistant', 'diagnose', [{ type: 'tool_use', id: 'd1', name: 'ask_check', input: { nodeId: 'secant-to-tangent' } }])
    const messages = [diagQ, ...finishRows()]
    const answers = [
      answer('functions', { correct: true }, '2026-11-28T12:00:01Z'), // the right answer that backs 'holds'
      answer('secant-to-tangent', { correct: false }, '2026-11-28T12:00:02Z'), // a diagnose miss does not make it struggling
    ]
    const d = deriveNodeStates({ session, roadmap, messages, answers })
    expect(d.nodeStates).toEqual({ functions: 'introduced', limits: 'introduced', 'secant-to-tangent': 'upcoming' })
    expect(d.currentNodeId).toBe('limits')
  })

  it('a holds verdict does not outlive the check-in: later answers in the mode decide, and a miss still drops it', () => {
    seq = 0
    const messages = finishRows()
    const backing = answer('functions', { correct: true }, '2026-11-28T12:00:01Z')
    const later = (o: Partial<AnswerRow>) => answer('functions', { mode: 'visual', ...o }, '2026-11-28T13:00:00Z')
    expect(deriveNodeStates({ session, roadmap, messages, answers: [backing, later({ confidence: 40 })] }).nodeStates.functions).toBe('introduced')
    expect(deriveNodeStates({ session, roadmap, messages, answers: [backing, later({ confidence: 90 })] }).nodeStates.functions).toBe('consolidated') // the existing early-close rule, from a check in the mode
    expect(deriveNodeStates({ session, roadmap, messages, answers: [backing, later({ correct: false })] }).nodeStates.functions).toBe('struggling')
  })

  it('no holds verdict, asked and right or inferred, seeds consolidated', () => {
    seq = 0
    const input = { verdicts: [
      { nodeId: 'functions', verdict: 'holds', evidence: 'answered', inferred: false },
      { nodeId: 'limits', verdict: 'holds', evidence: 'inferred from secant', inferred: true },
      { nodeId: 'secant-to-tangent', verdict: 'holds', evidence: 'answered', inferred: false },
    ] }
    const rows = [
      row('assistant', 'diagnose', [{ type: 'tool_use', id: 'fin', name: 'finish_diagnosis', input }]),
      row('user', 'diagnose', [{ type: 'tool_result', tool_use_id: 'fin', content: 'recorded' }]),
    ]
    const answers = [
      answer('functions', { correct: true }, '2026-11-28T12:00:00Z'),
      answer('secant-to-tangent', { correct: false }, '2026-11-28T12:00:00Z'), // judged held, but the answer was wrong
    ]
    const d = deriveNodeStates({ session, roadmap, messages: rows, answers })
    expect(d.nodeStates).toEqual({ functions: 'introduced', limits: 'introduced', 'secant-to-tangent': 'introduced' })
  })

  it('a rejected finish_diagnosis seeds nothing', () => {
    seq = 0
    const d = deriveNodeStates({ session, roadmap, messages: finishRows(true), answers: [] })
    expect(d.nodeStates.functions).toBe('upcoming')
  })
})

describe('suggest_mode', () => {
  it('is offered in visual, socratic and practice', async () => {
    for (const m of ['visual', 'socratic', 'practice'] as const) {
      const { ctx } = await setup(m)
      expect(MODES[m].tools(ctx).map((t) => t.name)).toContain('suggest_mode')
    }
  })

  it('shows a one-click card for another mode; refuses the current mode, an unknown concept and a second card in one turn', async () => {
    const { ctx } = await setup('visual')
    expect((await run(suggestModeTool, { mode: 'visual', reason: 'x' }, ctx)).isError).toBe(true)
    expect((await run(suggestModeTool, { mode: 'socratic', nodeId: 'nope', reason: 'x' }, ctx)).isError).toBe(true)
    const ok = await run(suggestModeTool, { mode: 'socratic', nodeId: 'limits', reason: 'Connect limits to slopes' }, ctx)
    expect(ok.isError).toBeUndefined()
    expect(ok.ui).toEqual({ label: 'Connect limits to slopes', switchTo: 'socratic', nodeId: 'limits' })
    expect((await run(suggestModeTool, { mode: 'practice', reason: 'y' }, ctx)).isError).toBe(true)
    expect(suggestModeTool.endsTurn && suggestModeTool.persistResult).toBe(true)
  })

  it('refuses while a practice problem is open', async () => {
    const { ctx, store, session } = await setup('practice')
    await store.appendMessage(session.id, { sessionId: session.id, role: 'assistant', mode: 'practice', modelId: null, content: [{ type: 'tool_use', id: 'p', name: 'pose_exam_problem', input: { examQuestionId: 'q1', mode: 'recall', modelSolution: 's' } }], uiPayload: null, status: 'ok' })
    await store.appendMessage(session.id, { sessionId: session.id, role: 'user', mode: 'practice', modelId: null, content: [{ type: 'tool_result', tool_use_id: 'p', content: 'posed' }], uiPayload: null, status: 'ok' })
    const r = await run(suggestModeTool, { mode: 'visual', reason: 'see it' }, ctx)
    expect(r.isError).toBe(true)
  })
})

describe('gate review: diagnosis and state', () => {
  const session = { id: 's', userId: 'alex', lectureId: 'l1', kind: 'student' as const, mode: 'visual' as const, currentNodeId: null, createdAt: '', updatedAt: '' }
  const roadmap = buildEffectiveRoadmap(BASE, null, null)
  let seq = 100
  const row = (role: StoredMessage['role'], mode: ModeId, content: StoredMessage['content']): StoredMessage =>
    ({ id: `r${++seq}`, sessionId: 's', seq, role, mode, modelId: null, uiPayload: null, status: 'ok', createdAt: `2026-11-28T14:00:${String(seq % 60).padStart(2, '0')}Z`, content })
  const finished = () => [
    row('assistant', 'diagnose', [{ type: 'tool_use', id: 'fin', name: 'finish_diagnosis', input: { verdicts: verdicts(), suggestedNodeId: 'limits' } }]),
    row('user', 'diagnose', [{ type: 'tool_result', tool_use_id: 'fin', content: 'recorded' }]),
  ]

  it('a rejected tool call neither moves the position nor tags a concept', () => {
    const msgs = [
      row('assistant', 'visual', [{ type: 'tool_use', id: 'bad', name: 'ask_check', input: { nodeId: 'secant-to-tangent' } }]),
      row('user', 'visual', [{ type: 'tool_result', tool_use_id: 'bad', content: 'invalid', is_error: true }]),
    ]
    const d = deriveNodeStates({ session, roadmap, messages: msgs, answers: [] })
    expect(d.nodeStates['secant-to-tangent']).toBe('upcoming')
    expect(d.currentNodeId).toBeNull()
  })

  it('after the diagnosis, a switch onto a chosen concept wins over the suggested start', () => {
    const msgs = [...finished(), row('marker', 'visual', [{ type: 'text', text: '[MODE SWITCH: diagnose -> visual | node: secant-to-tangent]' }])]
    expect(deriveNodeStates({ session, roadmap, messages: msgs, answers: [] }).currentNodeId).toBe('secant-to-tangent')
  })

  it('diagnose offers read_concept_note; after the round ends, ask_check is refused', async () => {
    const { ctx, store, session: s } = await setup('diagnose')
    expect(MODES.diagnose.tools(ctx).map((t) => t.name)).toContain('read_concept_note')
    for (const r of finished()) await store.appendMessage(s.id, { ...r, sessionId: s.id })
    const ask = tool('diagnose', 'ask_check', ctx)
    const q = { type: 'predict', nodeId: 'limits', question: 'Q?', options: [{ label: 'A' }, { label: 'B' }], explanation: 'e', correctAnswer: 'A' }
    const r = await run(ask, q, ctx)
    expect(r.isError).toBe(true)
    expect(r.model).toMatch(/finished/i)
  })
})

describe('gate review: ready next and misconceptions', () => {
  it('a concept added for the student is ready even while the concept it supports is a struggle', async () => {
    const { roadmapContext } = await import('../server/agent/shared/roadmap/context')
    const { ctx } = await setup('visual')
    ctx.roadmap = buildEffectiveRoadmap(
      BASE,
      { addedNodes: [{ id: 'factoring', title: 'Factoring', attachesTo: 'limits', reason: 'needed for limits', addedAt: '' }], nodeStates: { functions: 'consolidated', limits: 'struggling' } } as never,
      null,
    )
    expect((await roadmapContext(ctx))[0]!.text).toMatch(/Ready next[^\n]*factoring/)
  })

  it('a misconception id on the correct option is not recorded as a misconception', async () => {
    const { ctx } = await setup('visual')
    const ask = tool('visual', 'ask_check', ctx)
    const input = ask.input.parse({ type: 'check', nodeId: 'limits', question: 'Q?', options: [{ label: 'A', value: 'a', misconceptionId: 'oops' }, { label: 'B', value: 'b', misconceptionId: 'real' }], explanation: 'e', correctAnswer: 'a' })
    const right = ask.onAnswer!(input, { dontKnow: false, values: ['a'], confidence: 80 }, ctx)
    expect(right.meta).not.toHaveProperty('misconceptionIds')
  })
})

describe('the check-in prompts only route', () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(process.cwd(), 'server/agent', ...p), 'utf8')
  const diagnosePrompts = fs.readdirSync(path.join(process.cwd(), 'server/agent/modes/diagnose/prompts')).map((f) => read('modes/diagnose/prompts', f)).join('\n')

  it('the diagnose prompts never offer practice, nor say a concept is skipped or settled by the round', () => {
    expect(diagnosePrompts).not.toMatch(/"practice"|suggest practice|practice when everything holds/i)
    expect(diagnosePrompts).not.toMatch(/answered correctly in the round is skipped|confirming question|nothing they know is taught again|they are ready for the lecture/i)
  })

  it('visual does not skip a concept on a check-in verdict alone', () => {
    expect(read('shared/prompts/22-concept-opening.md')).not.toMatch(/marks as holding is not opened at all/)
    expect(read('modes/visual/prompts/10-visual-mode.md')).not.toMatch(/unless the student's evidence says they hold it/)
  })
})
