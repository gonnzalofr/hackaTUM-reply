/**
 * Behaviour of the core loop modules, the roadmap rules and the question tools that no other test pins down.
 * (The rest of their behaviour is covered by agent-loop.test.ts, modes.test.ts and review-fixes.test.ts.)
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import type { ContentBlockParam } from '@anthropic-ai/sdk/resources/messages'
import { buildEffectiveRoadmap } from '../shared/roadmap'
import { composeSystem } from '../server/agent/core/compose'
import { defineTool, TurnError, type ModeModule, type ToolDef, type TurnCtx } from '../server/agent/core/contracts'
import { notAllowedMessage } from '../server/agent/core/guards'
import { healEncodedArguments } from '../server/agent/core/heal'
import { acquireSessionLock } from '../server/agent/core/locks'
import { executeTool, invalidInputResult, ToolInputError } from '../server/agent/core/registry'
import { runTurn } from '../server/agent/core/run-turn'
import { CONTINUE_TEXT, INTERRUPTED_TEXT, NEXT_PROBLEM_TEXT, START_TEXT, toApiMessages, toPublicMessages } from '../server/agent/core/transcript'
import { foldPractice, learnerRepliedSincePose } from '../server/agent/modes/practice/gate'
import { createsCycle, createTree, validateOverlayExtension } from '../server/agent/shared/roadmap/plan-tree'
import { askCheckTool, coerceCorrectAnswer, nodeIdProblem, quizInputProblems } from '../server/agent/shared/tools/ask-check'
import { createMemoryStore } from '../server/db/memory-store'
import type { StoredMessage } from '../server/db/ports'
import { createScriptedModelFn, reply, textBlock } from '../server/llm/fake'

const tool = (over: Partial<ToolDef> = {}): ToolDef =>
  defineTool({ name: 't', description: 'd', input: z.object({}), endsTurn: false, persistResult: true, run: async () => ({ model: 'ok' }), ...over }) as ToolDef

const row = (seq: number, role: StoredMessage['role'], content: ContentBlockParam[], uiPayload: StoredMessage['uiPayload'] = null): StoredMessage => ({
  id: `m${seq}`, sessionId: 's', seq, role, mode: 'visual', modelId: null, content, uiPayload, status: 'ok', createdAt: 't',
})
const text = (t: string): ContentBlockParam => ({ type: 'text', text: t })
const use = (name: string, id: string, input: unknown = {}): ContentBlockParam => ({ type: 'tool_use', id, name, input })
const result = (id: string, content = 'r', is_error = false): ContentBlockParam => ({ type: 'tool_result', tool_use_id: id, content, ...(is_error ? { is_error: true } : {}) })

describe('heal: what it must leave alone', () => {
  const schema = z.object({ n: z.number().optional(), tags: z.array(z.string()).optional(), s: z.string().optional() })
  it('keeps text that does not decode to the field type, and anything that is not an object', () => {
    const args = { n: 'abc', tags: '[1,2]', s: '"quoted"' }
    expect(healEncodedArguments(args, schema)).toBe(args)
    expect(healEncodedArguments('["a"]', schema)).toBe('["a"]')
    expect(healEncodedArguments(null, schema)).toBeNull()
    const list = ['x']
    expect(healEncodedArguments(list, schema)).toBe(list)
    expect(healEncodedArguments({ n: '3' }, z.string())).toEqual({ n: '3' })
  })
  it('heals only the fields that need it and does not mutate the input', () => {
    const args = { n: '7', s: 'keep' }
    expect(healEncodedArguments(args, schema)).toEqual({ n: 7, s: 'keep' })
    expect(args).toEqual({ n: '7', s: 'keep' })
  })
})

describe('guards', () => {
  it('names the tools the model may use, or says there are none', () => {
    expect(notAllowedMessage('x', [tool({ name: 'a' }), tool({ name: 'b' })], 'visual')).toMatch(/a, b/)
    expect(notAllowedMessage('x', [], 'visual')).toMatch(/none/)
  })
})

describe('session lock', () => {
  it('refuses a second holder with a locked error and can be taken again after release', async () => {
    const store = createMemoryStore({
      users: [{ id: 'u', role: 'student', name: 'U', profile: {} }],
      lectures: [{ id: 'l', courseId: 'c', title: 'L', scheduledAt: null, orderIndex: 1, meta: {} }],
    })
    const s = await store.getOrCreateSession({ userId: 'u', lectureId: 'l', kind: 'student', mode: 'visual' })
    const release = await acquireSessionLock(store, s.id)
    await expect(acquireSessionLock(store, s.id)).rejects.toMatchObject({ code: 'locked' })
    await release()
    await expect((await acquireSessionLock(store, s.id))()).resolves.toBeUndefined()
  })
})

describe('registry', () => {
  const ctx = (signal = new AbortController().signal) => ({ signal }) as unknown as TurnCtx
  it('lists every problem of a rejected call', () => {
    const r = invalidInputResult('echo', ['text: required', 'count: too small'])
    expect(r.isError).toBe(true)
    expect(r.model).toContain('Invalid tool input for tool "echo"')
    expect(r.model).toContain('text: required')
    expect(r.model).toContain('count: too small')
  })
  it('turns a ToolInputError thrown by a tool into the same error result', async () => {
    const t = tool({ run: async () => { throw new ToolInputError(['nodeId: not in the roadmap']) } })
    const r = await executeTool(t, {}, ctx())
    expect(r.isError).toBe(true)
    expect(r.model).toContain('nodeId: not in the roadmap')
  })
  it('gives up on a tool when the turn is cancelled', async () => {
    const controller = new AbortController()
    const t = tool({ run: () => new Promise(() => {}) })
    const pending = executeTool(t, {}, ctx(controller.signal))
    controller.abort()
    expect(await pending).toMatchObject({ isError: true, model: expect.stringContaining('cancelled') })
  })
  it('hands the tool the parsed input, not the raw one', async () => {
    const t = defineTool({ name: 'p', description: 'd', input: z.object({ n: z.coerce.number() }), endsTurn: false, persistResult: true, run: async (i) => ({ model: String(typeof i.n) }) })
    expect((await executeTool(t, { n: '4' }, ctx())).model).toBe('number')
  })
})

describe('compose: caching', () => {
  it('reads a mode once: a later edit of the files is not picked up', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'own-compose-'))
    fs.writeFileSync(path.join(dir, '10-a.md'), 'first')
    const m = { id: 'visual', promptDir: dir, sharedPrompts: [], tools: () => [] } as ModeModule
    expect(composeSystem(m)[0]!.text).toBe('first')
    fs.writeFileSync(path.join(dir, '10-a.md'), 'second')
    expect(composeSystem(m)[0]!.text).toBe('first')
    fs.rmSync(dir, { recursive: true, force: true })
  })
})

describe('transcript projection', () => {
  it('puts every tool_result first in a user message and merges assistant rows that call no tool', () => {
    const out = toApiMessages([
      row(1, 'user', [text('hi')]),
      row(2, 'assistant', [text('a'), use('echo', 'e1')]),
      row(3, 'user', [text('typed'), result('e1')]),
      row(4, 'assistant', [text('b')]),
      row(5, 'assistant', [text('c')]),
    ])
    expect(out.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
    expect((out[2]!.content as ContentBlockParam[]).map((b) => b.type)).toEqual(['tool_result', 'text'])
    expect(out[3]!.content).toEqual([text('b'), text('c')])
  })
  it('closes an unanswered call when the student wrote something else, but waits while only results follow', () => {
    const waiting = toApiMessages([row(1, 'user', [text('go')]), row(2, 'assistant', [use('echo', 'e1'), use('ask_check', 'q1')]), row(3, 'user', [result('e1')])])
    expect((waiting.at(-1)!.content as ContentBlockParam[]).map((b) => (b as { tool_use_id?: string }).tool_use_id)).toEqual(['e1', 'q1'])
    const typed = toApiMessages([row(1, 'user', [text('go')]), row(2, 'assistant', [use('ask_check', 'q1')]), row(3, 'user', [text('never mind')])])
    expect(typed[2]!.content).toEqual([{ type: 'tool_result', tool_use_id: 'q1', content: INTERRUPTED_TEXT }, text('never mind')])
  })

  it('shows an unanswered question as pending only while nothing but results follow', () => {
    const card = (rows: StoredMessage[]) => toPublicMessages(rows).flatMap((m) => m.blocks).find((b) => b.kind === 'tool_card')
    const asked = [row(1, 'user', [text('go')]), row(2, 'assistant', [text('q'), use('ask_check', 'q1')], { q1: { question: 'Q' } })]
    expect(card(asked)).toMatchObject({ state: 'pending' })
    expect(card([...asked, row(3, 'user', [text('something else')])])).toMatchObject({ state: 'dismissed' })
  })
  it("shows a student's own text that starts like a system marker, and hides only the server's own rows", () => {
    const typed = ['[START] my own words', '[CONTINUE] please', '[NEXT PROBLEM] go']
    const pub = toPublicMessages([
      row(1, 'user', [text(START_TEXT)]), row(2, 'user', [text(CONTINUE_TEXT)]), row(3, 'user', [text(NEXT_PROBLEM_TEXT)]),
      ...typed.map((t, i) => row(4 + i, 'user', [text(t)])),
    ])
    expect(pub.map((m) => m.blocks)).toEqual(typed.map((t) => [{ kind: 'text', text: t }]))
  })
  it('hides the next-problem row and rows that carry only results', () => {
    const pub = toPublicMessages([row(1, 'user', [text(NEXT_PROBLEM_TEXT)]), row(2, 'user', [result('x')]), row(3, 'user', [text('hello')])])
    expect(pub.map((m) => m.id)).toEqual(['m3'])
  })
  it('strips the Socratic answer fields and the teacher solution from every card', () => {
    const ui = { question: 'Q', correctOption: 'LEAK-option', targetMisconceptionId: 'LEAK-target', teacherSolution: 'LEAK-teacher', options: [{ label: 'a', whyWrong: 'LEAK-why', misconceptionId: 'LEAK-misc' }] }
    const pub = toPublicMessages([row(1, 'assistant', [use('ask_socratic', 's')], { s: ui })])
    const body = JSON.stringify(pub)
    for (const secret of ['LEAK-option', 'LEAK-target', 'LEAK-teacher', 'LEAK-why', 'LEAK-misc']) expect(body, secret).not.toContain(secret)
    expect(body).toContain('"question":"Q"')
  })
  it('lets only the conclude card carry the model solution', () => {
    const ui = { outcome: 'solved', modelSolution: 'SOL', hints: ['h'] }
    const pub = toPublicMessages([row(1, 'assistant', [use('pose_exam_problem', 'p'), use('conclude_problem', 'c')], { p: ui, c: ui })])
    const [pose, conclude] = pub[0]!.blocks
    expect(JSON.stringify(pose)).not.toContain('SOL')
    expect(JSON.stringify(conclude)).toContain('SOL')
    expect(JSON.stringify(conclude)).not.toContain('hints')
  })
  it('keeps an answered question with its answer and grade', () => {
    const grade = { correct: true, selected: ['a'], correctAnswer: ['a'], explanation: 'why' }
    const answer = { dontKnow: false, values: ['a'], confidence: 70 }
    const pub = toPublicMessages([
      row(1, 'assistant', [use('ask_check', 'q1')], { q1: { question: 'Q' } }),
      row(2, 'user', [result('q1')], { q1: { answer, grade } }),
    ])
    expect(pub[0]!.blocks[0]).toMatchObject({ kind: 'tool_card', state: 'answered', answer, grade })
  })
})

describe('plan tree', () => {
  const edges = [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }]
  it('detects a loop through any path and allows a harmless edge', () => {
    expect(createsCycle(edges, 'c', 'a')).toBe(true)
    expect(createsCycle(edges, 'a', 'a')).toBe(true)
    expect(createsCycle(edges, 'a', 'c')).toBe(false)
    expect(createsCycle([], 'a', 'b')).toBe(false)
  })
  it('rejects blank ids and titles and repeated edges, and returns the accepted tree', () => {
    const nodes = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }]
    expect(() => createTree([{ id: ' ', title: 'x' }], [])).toThrow(/empty id/)
    expect(() => createTree([{ id: 'a', title: '' }], [])).toThrow(/empty title/)
    expect(() => createTree(nodes, [{ from: 'a', to: 'b' }, { from: 'a', to: 'b' }])).toThrow(/twice/)
    expect(createTree(nodes, [{ from: 'a', to: 'b' }])).toEqual({ nodes, edges: [{ from: 'a', to: 'b' }], version: 1 })
  })
  const base = { nodes: [{ id: 'limits', title: 'Limits' }, { id: 'rates', title: 'Rates' }], edges: [] }
  const add = (id: string, attachesTo: string) => ({ id, title: id, attachesTo, reason: 'gap' })
  it('stamps new nodes, keeps the old ones and lets a batch build on its own earlier nodes', () => {
    const old = { id: 'o', title: 'o', attachesTo: 'rates', reason: 'r', addedAt: 'then' }
    const out = validateOverlayExtension(base, { addedNodes: [old] }, [add('n1', 'limits'), add('n2', 'n1')], 'now')
    expect(out.map((n) => n.id)).toEqual(['o', 'n1', 'n2'])
    expect(out[0]).toBe(old)
    expect(out[2]).toMatchObject({ attachesTo: 'n1', addedAt: 'now', reason: 'gap' })
  })
  it('refuses an empty batch, a repeated id inside the batch, blank fields and a third node under one base node', () => {
    expect(() => validateOverlayExtension(base, { addedNodes: [] }, [], 'n')).toThrow(/empty/)
    expect(() => validateOverlayExtension(base, { addedNodes: [] }, [add('x', 'limits'), add('x', 'limits')], 'n')).toThrow(/already used/)
    expect(() => validateOverlayExtension(base, { addedNodes: [] }, [{ ...add('x', 'limits'), reason: ' ' }], 'n')).toThrow(/non-empty/)
    expect(() => validateOverlayExtension(base, { addedNodes: [] }, [add('x', 'limits'), add('y', 'x'), add('z', 'x')], 'n')).toThrow(/At most 2/)
    expect(validateOverlayExtension(base, { addedNodes: [] }, [add('x', 'limits'), add('y', 'rates')], 'n')).toHaveLength(2) // different base nodes
    expect(() => validateOverlayExtension(base, { addedNodes: [] }, [add('x', 'limits')], 'n', 0)).toThrow(/At most 0/)
  })
})

describe('ask_check authoring and grading', () => {
  const options = [{ label: 'Secant', value: 's' }, { label: 'Tangent' }]
  it('reads the correct answer however it was spelled', () => {
    expect(coerceCorrectAnswer('S', ['s', 't'])).toEqual(['s'])
    expect(coerceCorrectAnswer(' "s" ', ['s', 't'])).toEqual(['s'])
    expect(coerceCorrectAnswer(['s', 't'], ['s', 't'])).toEqual(['s', 't'])
    expect(coerceCorrectAnswer('["s","t"]', ['s', 't'])).toEqual(['s', 't'])
    expect(coerceCorrectAnswer('[not json', ['s'])).toEqual(['[not json'])
  })
  it('accepts the label of the right option and an option without a value', () => {
    expect(quizInputProblems({ options, correctAnswer: 'Secant' })).toEqual([])
    expect(quizInputProblems({ options, correctAnswer: 'tangent' })).toEqual([])
    expect(quizInputProblems({ options, correctAnswer: '' })[0]).toMatch(/empty/)
  })
  it('skips the node check when there is no roadmap, and lists the valid ids otherwise', () => {
    expect(nodeIdProblem(null, 'x', 'ask_check')).toBeNull()
    const roadmap = buildEffectiveRoadmap({ lectureId: 'l', version: 1, nodes: [{ id: 'a', title: 'A', summary: '', isKey: false }], edges: [] }, null, null)
    expect(nodeIdProblem(roadmap, 'a', 'ask_check')).toBeNull()
    expect(nodeIdProblem(roadmap, 'zz', 'ask_check')).toContain('Valid ids: a')
  })
  const ctx = {} as TurnCtx
  const input = askCheckTool.input.parse({ type: 'check', nodeId: 'n', question: 'Q', options, explanation: 'why', correctAnswer: 'Secant' })
  it('grades a label-spelled key, and refuses answers that name no option', () => {
    expect(askCheckTool.onAnswer!(input, { dontKnow: false, values: ['s'], confidence: 50 }, ctx)).toMatchObject({ correct: true, grade: { correctAnswer: ['s'] } })
    expect(() => askCheckTool.onAnswer!(input, { dontKnow: false, values: ['zzz'], confidence: 50 }, ctx)).toThrow(TurnError)
  })
  it('does not count extra selections as right, and ignores repeats', () => {
    const multi = askCheckTool.input.parse({ type: 'check', nodeId: 'n', question: 'Q', options, multiSelect: true, explanation: 'why', correctAnswer: ['s'] })
    expect(askCheckTool.onAnswer!(multi, { dontKnow: false, values: ['s', 'Tangent'], confidence: 50 }, ctx).correct).toBe(false)
    expect(askCheckTool.onAnswer!(multi, { dontKnow: false, values: ['s', 's'], confidence: 50 }, ctx).correct).toBe(true)
  })
})

describe('practice gate', () => {
  const pose = row(1, 'assistant', [use('pose_exam_problem', 'p1')])
  it('needs a student message after the latest pose, and ignores the go-ahead row', () => {
    expect(learnerRepliedSincePose([])).toBe(false)
    expect(learnerRepliedSincePose([row(0, 'user', [text('early')])])).toBe(false)
    expect(learnerRepliedSincePose([row(0, 'user', [text('early')]), pose])).toBe(false)
    expect(learnerRepliedSincePose([pose, row(2, 'user', [result('p1')]), row(3, 'user', [text(NEXT_PROBLEM_TEXT)])])).toBe(false)
    expect(learnerRepliedSincePose([pose, row(2, 'user', [result('p1')]), row(3, 'user', [text('x = 3')])])).toBe(true)
    expect(learnerRepliedSincePose([pose, row(2, 'user', [text('x = 3')]), row(3, 'assistant', [use('pose_exam_problem', 'p2')])])).toBe(false)
  })
})

describe('practice: a rejected pose or conclude never happened', () => {
  const poseInput = { examQuestionId: 'q1', mode: 'drill', modelSolution: 'S' }
  const pose = (id: string) => row(1, 'assistant', [{ type: 'tool_use', id, name: 'pose_exam_problem', input: poseInput }])
  const rejected = (id: string) => row(9, 'user', [result(id, 'rejected', true)])

  it('the gate does not open a problem on a rejected pose, nor close one on a rejected conclude', () => {
    expect(foldPractice([pose('p1'), rejected('p1')]).active).toBeNull()
    const open = [pose('p1'), row(2, 'user', [result('p1')])]
    const afterBadConclude = [...open, row(3, 'assistant', [use('conclude_problem', 'c1', { outcome: 'solved' })]), rejected('c1')]
    expect(foldPractice(afterBadConclude).active).toMatchObject({ examQuestionId: 'q1' })
    expect(foldPractice(afterBadConclude).history).toEqual([])
  })
  it('a rejected second pose is not the latest pose: the student reply to the first still counts', () => {
    const rows = [pose('p1'), row(2, 'user', [result('p1')]), row(3, 'user', [text('x = 3')]), row(4, 'assistant', [use('pose_exam_problem', 'p2')]), rejected('p2')]
    expect(learnerRepliedSincePose(rows)).toBe(true)
  })
  it('the problem card stays pending after a rejected conclude, and a rejected pose before a good conclude does not hide it', () => {
    const ui = { examQuestionId: 'q1' }
    const state = (rows: StoredMessage[]) => (toPublicMessages(rows).flatMap((m) => m.blocks).find((b) => b.kind === 'tool_card' && b.name === 'pose_exam_problem') as { state: string }).state
    const first = row(1, 'assistant', [use('pose_exam_problem', 'p1')], { p1: ui })
    expect(state([first, row(2, 'assistant', [use('conclude_problem', 'c1')]), rejected('c1')])).toBe('pending')
    expect(state([first, row(2, 'assistant', [use('pose_exam_problem', 'p2'), use('conclude_problem', 'c1')]), rejected('p2')])).toBe('answered')
  })
})

describe('runTurn edges', () => {
  async function boot() {
    const store = createMemoryStore({
      users: [{ id: 'u', role: 'student', name: 'U', profile: {} }],
      lectures: [{ id: 'l', courseId: 'c', title: 'L', scheduledAt: null, orderIndex: 1, meta: {} }],
    })
    const session = await store.getOrCreateSession({ userId: 'u', lectureId: 'l', kind: 'student', mode: 'visual' })
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'own-turn-'))
    fs.writeFileSync(path.join(dir, '00-x.md'), 'Tutor.')
    const mode = { id: 'visual', promptDir: dir, sharedPrompts: [], tools: () => [] } as ModeModule
    const modes = { visual: mode, socratic: mode, practice: mode, 'teacher-roadmap': mode, diagnose: mode }
    return { store, session, modes }
  }
  const go = (b: Awaited<ReturnType<typeof boot>>, model: ReturnType<typeof createScriptedModelFn>, input: Parameters<typeof runTurn>[1]['input']) =>
    runTurn({ store: b.store, model, modelId: 'm', modes: b.modes }, { sessionId: b.session.id, userId: 'u', input, emit: () => {} })

  it('has nothing to retry after a finished turn or on an empty session', async () => {
    const b = await boot()
    const model = createScriptedModelFn([reply([textBlock('hi')])])
    await expect(go(b, model, { type: 'retry' })).rejects.toMatchObject({ code: 'invalid_input' })
    await go(b, model, { type: 'text', text: 'hello' })
    await expect(go(b, model, { type: 'retry' })).rejects.toMatchObject({ code: 'invalid_input' })
    expect(model.requests).toHaveLength(1)
  })
  it('refuses an answer to a call that does not exist and writes nothing', async () => {
    const b = await boot()
    await expect(go(b, createScriptedModelFn([]), { type: 'answer', toolUseId: 'nope', answer: { dontKnow: true } })).rejects.toBeInstanceOf(TurnError)
    expect(await b.store.listMessages(b.session.id)).toEqual([])
  })
  it('logs a failed model call as an error turn and releases the lock', async () => {
    const b = await boot()
    await go(b, createScriptedModelFn([new Error('down')]), { type: 'text', text: 'hello' })
    const [log] = await b.store.listTurnLogs(b.session.id)
    expect(log).toMatchObject({ status: 'error', toolCalls: [] })
    expect(await b.store.tryLockSession(b.session.id, 1000)).toBe(true)
  })
})
