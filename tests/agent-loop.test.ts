import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { z } from 'zod'
import type { ContentBlockParam, MessageParam } from '@anthropic-ai/sdk/resources/messages'
import { AskCheckInputSchema, type ModeId, type SSEEvent, type TurnInput } from '../shared/core'
import type { Roadmap } from '../shared/roadmap'
import { composeSystem } from '../server/agent/core/compose'
import { defineTool, TurnError, type ModeModule, type QuestionPressurePolicy, type RunTurnDeps, type ToolDef } from '../server/agent/core/contracts'
import { healEncodedArguments } from '../server/agent/core/heal'
import { executeTool, toApiTools, toolTimeoutMs } from '../server/agent/core/registry'
import { runTurn } from '../server/agent/core/run-turn'
import { INTERRUPTED_TEXT, toApiMessages, toPublicMessages } from '../server/agent/core/transcript'
import { suggestModeTool } from '../server/agent/shared/tools/suggest-mode'
import { createMemoryStore } from '../server/db/memory-store'
import type { StoredMessage } from '../server/db/ports'
import { buildParams, bedrockModelFn, createSemaphore, ModelQueueFullError, type StreamingClient } from '../server/llm/client'
import { createScriptedModelFn, reply, textBlock, thinkingBlock, toolUseBlock, type ScriptedTurn } from '../server/llm/fake'
import { DEFAULT_PROFILE } from '../server/llm/profiles'

// --- fixtures --------------------------------------------------------------------------------
let promptDir = ''
beforeAll(() => {
  promptDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitruvian-test-'))
  fs.writeFileSync(path.join(promptDir, '00-base.md'), 'Test tutor.')
})
afterAll(() => fs.rmSync(promptDir, { recursive: true, force: true }))

const SECRET = 'SECRET-EXPLANATION-TEXT'
const calls: string[] = []

const echo = defineTool({
  name: 'echo',
  description: 'Echo the text back.',
  input: z.object({ text: z.string(), count: z.number().int().optional(), flavour: z.enum(['plain', 'fancy']).optional() }),
  endsTurn: false,
  persistResult: true,
  run: async (input) => {
    calls.push(`echo:${input.text}`)
    return { model: `echoed ${input.text}`, ui: { text: input.text }, log: { visualIds: ['scene-a'] } }
  },
})
const check = defineTool({
  name: 'ask_check',
  description: 'Graded question.',
  input: AskCheckInputSchema,
  endsTurn: true,
  persistResult: false,
  run: async (input) => ({ model: 'posed', ui: { question: input.question, nodeId: input.nodeId, options: input.options } }),
  onAnswer: (input, answer) => {
    const values = 'values' in answer ? answer.values : []
    const ok = values.join() === [input.correctAnswer].flat().join()
    return {
      questionKind: 'ask_check',
      nodeId: input.nodeId,
      correct: ok,
      grade: { correct: ok, selected: values, correctAnswer: [input.correctAnswer].flat(), explanation: input.explanation },
      resultText: `answered ${values.join()}: ${ok ? 'correct' : 'wrong'}`,
      meta: { extra: 1 },
    }
  },
})
const pose = defineTool({
  name: 'pose_exam_problem',
  description: 'Pose a problem.',
  input: z.object({ examQuestionId: z.string() }),
  endsTurn: true,
  persistResult: true,
  run: async (i) => ({ model: 'Problem posed.', ui: { id: i.examQuestionId } }),
})
const extend = defineTool({
  name: 'roadmap_extend',
  description: 'Extend.',
  input: z.object({ id: z.string() }),
  endsTurn: false,
  persistResult: true,
  run: async () => ({ model: 'extended', roadmapChanged: true }),
})
const slow = defineTool({ name: 'slow', description: 's', input: z.object({}), endsTurn: false, persistResult: true, run: () => new Promise(() => {}) })
const boom = defineTool({
  name: 'boom',
  description: 'b',
  input: z.object({}),
  endsTurn: false,
  persistResult: true,
  run: async () => {
    throw new Error('kaboom')
  },
})

const chk = (over: Record<string, unknown> = {}) => ({
  type: 'check',
  nodeId: 'node-a',
  question: 'Q?',
  options: [{ label: 'A' }, { label: 'B' }],
  explanation: SECRET,
  correctAnswer: 'A',
  ...over,
})

const roadmap: Roadmap = {
  lectureId: 'l1',
  status: 'published',
  version: 1,
  updatedAt: '2026-11-28T10:00:00Z',
  nodes: [
    { id: 'node-a', title: 'A', summary: 's', isKey: true },
    { id: 'node-b', title: 'B', summary: 's', isKey: false },
  ],
  edges: [{ from: 'node-a', to: 'node-b' }],
}

function mode(id: ModeId, tools: ToolDef[], extra: Partial<ModeModule> = {}): ModeModule {
  return { id, promptDir, sharedPrompts: [], tools: () => tools, ...extra }
}

function setup(opts: { modes?: Partial<Record<ModeId, ModeModule>>; kind?: 'student' | 'teacher_roadmap'; mode?: ModeId; withRoadmap?: boolean } = {}) {
  const store = createMemoryStore({
    users: [
      { id: 'u1', role: 'student', name: 'U1', profile: {} },
      { id: 'u2', role: 'student', name: 'U2', profile: {} },
    ],
    lectures: [{ id: 'l1', courseId: 'c1', title: 'L1', scheduledAt: null, orderIndex: 1, meta: {} }],
    roadmaps: opts.withRoadmap ? [roadmap] : [],
  })
  const modes: Record<ModeId, ModeModule> = {
    visual: mode('visual', [echo, check, extend, slow, boom]),
    socratic: mode('socratic', [echo]),
    practice: mode('practice', [pose]),
    'teacher-roadmap': mode('teacher-roadmap', [echo]),
    diagnose: mode('diagnose', [check]),
    ...opts.modes,
  }
  const sessionP = store.getOrCreateSession({ userId: 'u1', lectureId: 'l1', kind: opts.kind ?? 'student', mode: opts.mode ?? 'visual' })
  return { store, modes, sessionP }
}

async function play(
  s: ReturnType<typeof setup>,
  script: ScriptedTurn[],
  input: TurnInput,
  more: { userId?: string; model?: ReturnType<typeof createScriptedModelFn>; priority?: boolean } = {},
) {
  const session = await s.sessionP
  const model = more.model ?? createScriptedModelFn(script)
  const events: SSEEvent[] = []
  const deps: RunTurnDeps = { store: s.store, model, modelId: DEFAULT_PROFILE.id, modes: s.modes }
  await runTurn(deps, { sessionId: session.id, userId: more.userId ?? 'u1', input, emit: (e) => events.push(e), priority: more.priority })
  return { events, model, session, messages: await s.store.listMessages(session.id) }
}

const text = (t: string): TurnInput => ({ type: 'text', text: t })
const types = (events: SSEEvent[]) => events.map((e) => e.type)
const roles = (m: readonly { role: string }[]) => m.map((x) => x.role)

function expectStrictAlternation(messages: MessageParam[]) {
  expect(messages[0]?.role).toBe('user')
  messages.forEach((m, i) => i > 0 && expect(m.role).not.toBe(messages[i - 1]!.role))
}
const blocksOf = (m: MessageParam): ContentBlockParam[] => (typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : (m.content as ContentBlockParam[]))
/** The text of the turn's note (the last system message of a request), or '' when the turn sent none. */
const noteText = (req: { messages: Array<{ role: string; content: unknown }> }): string => {
  const last = req.messages.at(-1)
  return last?.role === 'system' ? (last.content as Array<{ text: string }>).map((b) => b.text).join('\n') : ''
}
const hasType = (messages: MessageParam[], type: string) => messages.some((m) => blocksOf(m).some((b) => b.type === type))

// --- the loop --------------------------------------------------------------------------------
describe('tool loop', () => {
  it('runs a normal tool round trip and persists user, assistant+tool_use, tool_result, assistant', async () => {
    const s = setup()
    const { events, model, messages } = await play(s, [reply([textBlock('Calling.'), toolUseBlock('echo', { text: 'hi' }, 'tu1')]), reply([textBlock('Done.')])], text('go'))
    expect(roles(messages)).toEqual(['user', 'assistant', 'user', 'assistant'])
    expect(messages[2]!.content).toEqual([{ type: 'tool_result', tool_use_id: 'tu1', content: 'echoed hi' }])
    expect(messages[1]!.uiPayload).toEqual({ tu1: { text: 'hi' } })
    expect(types(events)).toEqual(['turn_start', 'text_delta', 'tool_card', 'text_delta', 'node_states', 'turn_end'])
    // the second model call saw the tool_result
    expect(blocksOf(model.requests[1]!.messages.at(-1)!)[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'tu1' })
  })

  it('ask_check: the record ends at a dangling tool_use; the answer becomes the real tool_result and is graded on the server', async () => {
    const s = setup()
    const first = await play(s, [reply([textBlock('Think.'), toolUseBlock('ask_check', chk(), 'q1')])], text('quiz me'))
    expect(roles(first.messages)).toEqual(['user', 'assistant']) // no placeholder row
    const card = first.events.find((e) => e.type === 'tool_card')!
    expect(JSON.stringify(first.events)).not.toContain(SECRET)
    expect(JSON.stringify(first.events)).not.toContain('correctAnswer')
    expect(toPublicMessages(first.messages).at(-1)!.blocks.at(-1)).toMatchObject({ kind: 'tool_card', state: 'pending' })
    expect(card.type).toBe('tool_card')

    const second = await play(s, [reply([textBlock('Right!')])], { type: 'answer', toolUseId: 'q1', answer: { dontKnow: false, values: ['A'], confidence: 60, thinking: 'because' } })
    expect(roles(second.messages)).toEqual(['user', 'assistant', 'user', 'assistant'])
    expect(second.messages[2]!.content).toEqual([{ type: 'tool_result', tool_use_id: 'q1', content: 'answered A: correct' }])
    const graded = second.events.find((e) => e.type === 'answer_graded')
    expect(graded).toMatchObject({ grade: { correct: true, explanation: SECRET } }) // revealed only now
    expect(types(second.events).indexOf('answer_graded')).toBeLessThan(types(second.events).indexOf('text_delta'))
    const answers = await s.store.listAnswers({ studentId: 'u1', lectureId: 'l1' })
    expect(answers).toHaveLength(1)
    expect(answers[0]).toMatchObject({ toolUseId: 'q1', nodeId: 'node-a', correct: true, confidence: 60, dontKnow: false, meta: { extra: 1, thinking: 'because', selected: ['A'] } })
    expect(second.model.requests[0]!.messages.at(-1)).toMatchObject({ role: 'user' })
    const pub = toPublicMessages(second.messages)
    expect(pub[1]!.blocks.at(-1)).toMatchObject({ kind: 'tool_card', state: 'answered', answer: { values: ['A'] }, grade: { correct: true } })
  })

  it('rejects an answer for an unknown tool_use id (invalid_input, before any emit)', async () => {
    const s = setup()
    await play(s, [reply([toolUseBlock('ask_check', chk(), 'q1')])], text('quiz'))
    const events: SSEEvent[] = []
    const session = await s.sessionP
    await expect(
      runTurn({ store: s.store, model: createScriptedModelFn([]), modelId: 'm', modes: s.modes }, { sessionId: session.id, userId: 'u1', input: { type: 'answer', toolUseId: 'nope', answer: { dontKnow: true } }, emit: (e) => events.push(e) }),
    ).rejects.toMatchObject({ code: 'invalid_input' })
    expect(events).toEqual([])
  })

  it('pose_exam_problem persists its ack; the learner reply merges into one user message', async () => {
    const s = setup({ mode: 'practice' })
    const first = await play(s, [reply([textBlock('Here.'), toolUseBlock('pose_exam_problem', { examQuestionId: 'x1' }, 'p1')])], text('start'))
    expect(roles(first.messages)).toEqual(['user', 'assistant', 'user'])
    expect(first.messages[2]!.content).toEqual([{ type: 'tool_result', tool_use_id: 'p1', content: 'Problem posed.' }])
    expect(first.model.requests).toHaveLength(1) // the turn stopped at the pose
    expect(toPublicMessages(first.messages)[1]!.blocks.at(-1)).toMatchObject({ kind: 'tool_card', state: 'pending' })
    const second = await play(s, [reply([textBlock('Looks fine.')])], text('my answer is 3'))
    const sent = second.model.requests[0]!.messages
    expectStrictAlternation(sent)
    expect(blocksOf(sent.at(-1)!).map((b) => b.type)).toEqual(['tool_result', 'text'])
  })

  it('error-back: invalid input comes back as an error result and the model repairs it', async () => {
    const s = setup()
    calls.length = 0
    const { model, messages } = await play(
      s,
      [reply([toolUseBlock('echo', { count: 'x' }, 'a')]), reply([toolUseBlock('echo', { text: 'ok' }, 'b')]), reply([textBlock('done')])],
      text('go'),
    )
    const result = blocksOf(model.requests[1]!.messages.at(-1)!)[0] as { content: string; is_error?: boolean }
    expect(result.is_error).toBe(true)
    expect(result.content).toContain('Invalid tool input for tool "echo"')
    expect(result.content).toContain('text:')
    expect(calls).toEqual(['echo:ok'])
    expect(roles(messages)).toEqual(['user', 'assistant', 'user', 'assistant', 'user', 'assistant'])
  })

  it('a tool outside the mode allowlist is refused, not run, and logged', async () => {
    const s = setup({ mode: 'socratic' })
    const { model, store } = { model: createScriptedModelFn([reply([toolUseBlock('ask_check', chk(), 'x')]), reply([textBlock('ok')])]), store: s.store }
    const { session } = await play(s, [], text('go'), { model })
    const err = blocksOf(model.requests[1]!.messages.at(-1)!)[0] as { content: string; is_error?: boolean }
    expect(err.is_error).toBe(true)
    expect(err.content).toContain('not available in socratic mode')
    expect(err.content).toContain('echo')
    const [log] = await store.listTurnLogs(session.id)
    expect(log!.guardBlocks).toEqual([{ kind: 'not_allowed', tool: 'ask_check' }])
  })

  it('mixed batch: a resolved terminal tool stops the turn after the sibling tool ran; the question dangles', async () => {
    const s = setup()
    calls.length = 0
    const { model, messages } = await play(s, [reply([textBlock('x'), toolUseBlock('echo', { text: 'e' }, 'e1'), toolUseBlock('ask_check', chk(), 'q1')])], text('go'))
    expect(model.requests).toHaveLength(1)
    expect(calls).toEqual(['echo:e'])
    expect(roles(messages)).toEqual(['user', 'assistant', 'user'])
    expect(messages[2]!.content).toEqual([{ type: 'tool_result', tool_use_id: 'e1', content: 'echoed e' }])
    // the next request must still be valid for the API: both tool_uses answered, results first
    const answered = await play(s, [reply([textBlock('ok')])], { type: 'answer', toolUseId: 'q1', answer: { dontKnow: false, values: ['A'], confidence: 50 } })
    const sent = answered.model.requests[0]!.messages
    expectStrictAlternation(sent)
    expect(blocksOf(sent[2]!).map((b) => (b as { tool_use_id?: string }).tool_use_id)).toEqual(['e1', 'q1'])
  })

  it('a terminal tool that FAILED validation does not stop the turn', async () => {
    const s = setup()
    const { model } = await play(s, [reply([textBlock('x'), toolUseBlock('ask_check', chk({ options: [{ label: 'only' }] }), 'bad')]), reply([toolUseBlock('ask_check', chk(), 'good')])], text('go'))
    expect(model.requests).toHaveLength(2)
    expect((blocksOf(model.requests[1]!.messages.at(-1)!)[0] as { is_error?: boolean }).is_error).toBe(true)
  })

  it('refuses a second terminal tool in the same message', async () => {
    const s = setup()
    const { model, store, session } = await (async () => {
      const r = await play(s, [reply([textBlock('x'), toolUseBlock('ask_check', chk(), 'q1'), toolUseBlock('ask_check', chk(), 'q2')])], text('go'))
      return { ...r, store: s.store }
    })()
    expect(model.requests).toHaveLength(1)
    const [log] = await store.listTurnLogs(session.id)
    expect(log!.guardBlocks).toEqual([{ kind: 'second_terminal', tool: 'ask_check' }])
  })

  it('suggest_mode ends the turn: no further model call after the card (no restarted greeting)', async () => {
    const s = setup({ modes: { visual: mode('visual', [echo, check, suggestModeTool]) } })
    const { model, events, messages } = await play(
      s,
      [reply([textBlock('That is the idea.'), toolUseBlock('suggest_mode', { mode: 'socratic', reason: 'Connect limits to slopes' }, 'sm1')]), reply([textBlock('Hello. We will start with functions and graphs...')])],
      text('go'),
    )
    expect(model.requests).toHaveLength(1)
    expect(events.some((e) => e.type === 'tool_card' && e.name === 'suggest_mode')).toBe(true)
    // the card's result is stored, so the next turn continues from it (like a posed problem)
    expect(messages.at(-1)!.content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'sm1' })
  })

  it('a question posed first blocks a later suggest_mode, and a mode card blocks a later question', async () => {
    const s = setup({ modes: { visual: mode('visual', [echo, check, suggestModeTool]) } })
    const a = await play(s, [reply([textBlock('x'), toolUseBlock('ask_check', chk(), 'q1'), toolUseBlock('suggest_mode', { mode: 'socratic', reason: 'r' }, 's1')])], text('go'))
    expect((await s.store.listTurnLogs(a.session.id))[0]!.guardBlocks).toEqual([{ kind: 'second_terminal', tool: 'suggest_mode' }])
    const s2 = setup({ modes: { visual: mode('visual', [echo, check, suggestModeTool]) } })
    const b = await play(s2, [reply([textBlock('x'), toolUseBlock('suggest_mode', { mode: 'socratic', reason: 'r' }, 's1'), toolUseBlock('ask_check', chk(), 'q1')])], text('go'))
    expect((await s2.store.listTurnLogs(b.session.id))[0]!.guardBlocks).toEqual([{ kind: 'second_terminal', tool: 'ask_check' }])
  })

  it('refuses every call after a terminal tool, not only a second terminal one', async () => {
    const s = setup()
    calls.length = 0
    const r = await play(s, [reply([textBlock('x'), toolUseBlock('ask_check', chk(), 'q1'), toolUseBlock('echo', { text: 'late' }, 'e1')])], text('go'))
    expect(calls).toEqual([]) // the echo after the question never ran
    const [log] = await s.store.listTurnLogs(r.session.id)
    expect(log!.guardBlocks).toEqual([{ kind: 'second_terminal', tool: 'echo' }])
  })

  it('no prose guard (D14): a question with no text around it is posed on the first call', async () => {
    const s = setup()
    const { model, messages } = await play(s, [reply([toolUseBlock('ask_check', chk(), 'q1')])], text('go'))
    expect(model.requests).toHaveLength(1)
    expect(messages.at(-1)!.content.some((b) => b.type === 'tool_use' && b.id === 'q1')).toBe(true)
    const [log] = await s.store.listTurnLogs(messages[0]!.sessionId)
    expect(log!.guardBlocks).toEqual([])
  })

  it('max_tokens: a truncated tool_use is not run (all its calls fail), a truncated text is stored partial', async () => {
    const s = setup()
    calls.length = 0
    const r = await play(s, [reply([toolUseBlock('echo', { text: 'cut' }, 't1')], 'max_tokens'), reply([textBlock('trunc')], 'max_tokens')], text('go'))
    expect(calls).toEqual([])
    expect((blocksOf(r.model.requests[1]!.messages.at(-1)!)[0] as { content: string; is_error?: boolean })).toMatchObject({ is_error: true })
    expect(r.messages.at(-1)).toMatchObject({ role: 'assistant', status: 'partial' })
    expect(types(r.events).at(-1)).toBe('turn_end')
  })

  it('stops at the iteration cap and logs the turn as blocked', async () => {
    const s = setup()
    const turns = Array.from({ length: 6 }, (_, i) => reply([toolUseBlock('echo', { text: `n${i}` }, `t${i}`)]))
    const r = await play(s, turns, text('loop'))
    expect(r.model.requests).toHaveLength(6)
    const [log] = await s.store.listTurnLogs(r.session.id)
    expect(log!.status).toBe('blocked')
  })

  it('a model queue overflow mid-turn is the distinct `busy` error code, with the busy message', async () => {
    const s = setup()
    const r = await play(s, [new ModelQueueFullError()], text('go'))
    expect(r.events.at(-1)).toMatchObject({ type: 'error', code: 'busy', retryable: true, message: expect.stringMatching(/tutor is busy/i) })
    expect(await s.store.tryLockSession(r.session.id, 1000)).toBe(true)
  })

  it('turn priority reaches every model call of the turn', async () => {
    const s = setup()
    const r = await play(s, [reply([textBlock('Calling.'), toolUseBlock('echo', { text: 'hi' }, 'tu1')]), reply([textBlock('Done.')])], text('go'), { priority: true })
    expect(r.model.requests.map((q) => q.priority)).toEqual([true, true])
    const plain = await play(setup(), [reply([textBlock('Hi.')])], text('go'))
    expect(plain.model.requests.map((q) => q.priority)).toEqual([undefined])
  })

  it('a thrown tool error and a timeout come back as error results (the turn survives)', async () => {
    const s = setup()
    toolTimeoutMs.current = 20
    try {
      const r = await play(s, [reply([toolUseBlock('boom', {}, 'b1'), toolUseBlock('slow', {}, 's1')]), reply([textBlock('ok')])], text('go'))
      const results = blocksOf(r.model.requests[1]!.messages.at(-1)!) as Array<{ content: string; is_error?: boolean }>
      expect(results[0]!.content).toContain('kaboom')
      expect(results[1]!.content).toContain('timed out')
      expect(results.every((x) => x.is_error)).toBe(true)
    } finally {
      toolTimeoutMs.current = 30_000
    }
  })

  it('a tool call on an already-cancelled turn settles as cancelled at once, not at the timeout', async () => {
    const hang = defineTool({ name: 'hang', description: 'never settles', input: z.object({}), endsTurn: false, persistResult: false, run: () => new Promise<never>(() => {}) })
    const ac = new AbortController()
    ac.abort()
    toolTimeoutMs.current = 5_000
    try {
      const started = Date.now()
      const result = await executeTool(hang as unknown as ToolDef, {}, { signal: ac.signal } as unknown as Parameters<typeof executeTool>[2])
      expect(result).toMatchObject({ isError: true, model: expect.stringContaining('was cancelled') })
      expect(Date.now() - started).toBeLessThan(1_000)
    } finally {
      toolTimeoutMs.current = 30_000
    }
  })

  it('a model failure after streaming started is an error SSE event, the input stays persisted, the lock is released', async () => {
    const s = setup()
    const r = await play(s, [new Error('boom')], text('go'))
    expect(r.events.at(-1)).toMatchObject({ type: 'error', code: 'model_error', retryable: true })
    expect(roles(r.messages)).toEqual(['user'])
    expect(await s.store.tryLockSession(r.session.id, 1000)).toBe(true) // free again
    await s.store.unlockSession(r.session.id)
    // retry re-runs from the stored input
    const again = await play(s, [reply([textBlock('back')])], { type: 'retry' })
    expect(roles(again.messages)).toEqual(['user', 'assistant'])
    expect(types(again.events).at(-1)).toBe('turn_end')
  })
})

// --- lock, ownership -------------------------------------------------------------------------
describe('turn lock and ownership', () => {
  it('409 lock: a second turn on a locked session throws TurnError(locked) before any emit', async () => {
    const s = setup()
    const session = await s.sessionP
    expect(await s.store.tryLockSession(session.id, 120_000)).toBe(true)
    const events: SSEEvent[] = []
    const p = runTurn({ store: s.store, model: createScriptedModelFn([]), modelId: 'm', modes: s.modes }, { sessionId: session.id, userId: 'u1', input: text('x'), emit: (e) => events.push(e) })
    await expect(p).rejects.toBeInstanceOf(TurnError)
    await expect(p).rejects.toMatchObject({ code: 'locked' })
    expect(events).toEqual([])
    expect(await s.store.listMessages(session.id)).toEqual([]) // nothing was written
  })

  it('unknown session -> not_found, another user -> forbidden, bad input -> invalid_input', async () => {
    const s = setup()
    const session = await s.sessionP
    const deps = { store: s.store, model: createScriptedModelFn([]), modelId: 'm', modes: s.modes }
    const base = { emit: () => {} }
    await expect(runTurn(deps, { ...base, sessionId: 'nope', userId: 'u1', input: text('x') })).rejects.toMatchObject({ code: 'not_found' })
    await expect(runTurn(deps, { ...base, sessionId: session.id, userId: 'u2', input: text('x') })).rejects.toMatchObject({ code: 'forbidden' })
    await expect(runTurn(deps, { ...base, sessionId: session.id, userId: 'u1', input: { type: 'text', text: '' } })).rejects.toMatchObject({ code: 'invalid_input' })
  })
})

// --- switch_mode -----------------------------------------------------------------------------
describe('switch_mode transaction', () => {
  it('dismisses the pending question, persists the mode, writes a deterministic handoff marker and runs the opening turn', async () => {
    const s = setup({ modes: { socratic: mode('socratic', [echo]) } })
    await play(s, [reply([textBlock('see'), toolUseBlock('echo', { text: 'x' }, 'e1')]), reply([textBlock('check'), toolUseBlock('ask_check', chk(), 'q1')])], text('go'))
    const r = await play(s, [reply([textBlock('Socratic opening.')])], { type: 'switch_mode', targetMode: 'socratic', nodeId: 'node-a' })
    const session = await s.store.getSession(r.session.id)
    expect(session).toMatchObject({ mode: 'socratic', currentNodeId: 'node-a' })
    const dismissal = r.messages.find((m) => m.content.some((b) => b.type === 'tool_result' && b.tool_use_id === 'q1'))!
    expect(JSON.stringify(dismissal.content)).toContain('mode_switch')
    expect(dismissal.uiPayload).toEqual({ q1: { dismissed: true, reason: 'mode_switch' } })
    const marker = r.messages.find((m) => m.role === 'marker')!
    expect(marker.mode).toBe('socratic')
    expect(marker.content[0]).toMatchObject({ type: 'text' })
    const markerText = (marker.content[0] as { text: string }).text
    expect(markerText).toContain('[MODE SWITCH: visual -> socratic | node: node-a]')
    expect(markerText).toContain('Instruction:')
    expect(types(r.events).slice(0, 2)).toEqual(['mode_changed', 'turn_start']) // the divider first, then the assistant item
    expect(r.events.find((e) => e.type === 'turn_start')).toMatchObject({ mode: 'socratic' })
    expect(r.model.requests[0]!.tools.map((t) => t.name)).toEqual(['echo']) // the NEW mode's tools
    expectStrictAlternation(r.model.requests[0]!.messages)
    const pub = toPublicMessages(r.messages)
    expect(pub.some((m) => m.role === 'marker' && m.blocks[0]!.kind === 'marker')).toBe(true)
    expect(pub.flatMap((m) => m.blocks).find((b) => b.kind === 'tool_card' && b.toolUseId === 'q1')).toMatchObject({ state: 'dismissed' })
  })

  it('forbids a student session going to teacher-roadmap and a teacher session leaving it; same mode is invalid', async () => {
    const s = setup()
    await expect(play(s, [], { type: 'switch_mode', targetMode: 'teacher-roadmap' })).rejects.toMatchObject({ code: 'forbidden' })
    await expect(play(s, [], { type: 'switch_mode', targetMode: 'visual' })).rejects.toMatchObject({ code: 'invalid_input' })
    const t = setup({ kind: 'teacher_roadmap', mode: 'teacher-roadmap' })
    await expect(play(t, [], { type: 'switch_mode', targetMode: 'visual' })).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('a visual check answered correctly offers the Socratic pill on turn_end', async () => {
    const s = setup()
    await play(s, [reply([textBlock('x'), toolUseBlock('ask_check', chk(), 'q1')])], text('go'))
    const r = await play(s, [reply([textBlock('yes')])], { type: 'answer', toolUseId: 'q1', answer: { dontKnow: false, values: ['A'], confidence: 90 } })
    expect(r.events.at(-1)).toMatchObject({ type: 'turn_end', suggestedAction: { switchTo: 'socratic', nodeId: 'node-a' } })
  })
})

// --- thinking blocks and transcript hygiene --------------------------------------------------
describe('transcript projection', () => {
  it('strips thinking blocks from every stored message but keeps them inside the live tool loop', async () => {
    const s = setup({ modes: { socratic: mode('socratic', [echo]) } })
    const first = await play(
      s,
      [reply([thinkingBlock('hmm'), textBlock('a'), toolUseBlock('echo', { text: 'x' }, 'e1')]), reply([thinkingBlock('more'), textBlock('b')])],
      text('go'),
    )
    // live: iteration 2 still carries iteration 1's thinking (a tool loop in progress needs it)
    expect(blocksOf(first.model.requests[1]!.messages[1]!).map((b) => b.type)).toEqual(['thinking', 'text', 'tool_use'])
    // stored verbatim, stripped on projection
    expect(first.messages.some((m) => m.content.some((b) => b.type === 'thinking'))).toBe(true)
    const sw = await play(s, [reply([textBlock('socratic')])], { type: 'switch_mode', targetMode: 'socratic', nodeId: 'node-a' })
    const sent = sw.model.requests[0]!.messages
    expect(hasType(sent, 'thinking')).toBe(false)
    expect(hasType(sent, 'redacted_thinking')).toBe(false)
    expectStrictAlternation(sent)
  })

  const row = (seq: number, role: StoredMessage['role'], content: ContentBlockParam[], uiPayload: StoredMessage['uiPayload'] = null): StoredMessage => ({
    id: `m${seq}`, sessionId: 's', seq, role, mode: 'visual', modelId: null, content, uiPayload, status: 'ok', createdAt: 't',
  })

  it('repairs a dangling tool_use with INTERRUPTED_TEXT, merges adjacent users, drops orphan results and emptied turns', () => {
    const msgs = toApiMessages([
      row(1, 'user', [{ type: 'text', text: 'hi' }]),
      row(2, 'assistant', [toolUseBlock('ask_check', {}, 'q1')]),
      row(3, 'user', [{ type: 'text', text: 'never mind' }]),
      row(4, 'marker', [{ type: 'text', text: '[MODE SWITCH]' }]),
      row(5, 'assistant', [textBlock('   ')]), // emptied by the blank-text rule
      row(6, 'user', [{ type: 'tool_result', tool_use_id: 'ghost', content: 'orphan' }, { type: 'text', text: 'again' }]),
      row(7, 'assistant', [textBlock('ok'), toolUseBlock('echo', {}, 'e1')]),
    ])
    expectStrictAlternation(msgs)
    expect(blocksOf(msgs[2]!)).toEqual([
      { type: 'tool_result', tool_use_id: 'q1', content: INTERRUPTED_TEXT },
      { type: 'text', text: 'never mind' },
      { type: 'text', text: '[MODE SWITCH]' },
      { type: 'text', text: 'again' },
    ])
    expect(hasType(msgs, 'thinking')).toBe(false)
    // the trailing unanswered tool_use is repaired at the tail
    expect(blocksOf(msgs.at(-1)!)[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'e1', content: INTERRUPTED_TEXT })
  })

  it('two assistant messages in a row around an unanswered tool_use get a repair message between them', () => {
    const msgs = toApiMessages([row(1, 'user', [textBlock('hi')]), row(2, 'assistant', [toolUseBlock('echo', {}, 'e1')]), row(3, 'assistant', [textBlock('again')])])
    expectStrictAlternation(msgs)
    expect(blocksOf(msgs[2]!)[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'e1' })
  })

  it('toPublicMessages scrubs answer keys from a pending card even if a tool leaked them into ui', () => {
    const leak = { question: 'Q', correctAnswer: 'A', explanation: SECRET, nested: { modelSolution: 'x', keyIdeas: ['k'], ok: 1 } }
    const pub = toPublicMessages([row(1, 'user', [textBlock('hi')]), row(2, 'assistant', [textBlock('q'), toolUseBlock('ask_check', chk(), 'q1')], { q1: leak })])
    const json = JSON.stringify(pub)
    for (const k of ['correctAnswer', 'explanation', 'modelSolution', 'keyIdeas', SECRET]) expect(json).not.toContain(k)
    expect(json).toContain('"ok":1')
  })

  it('a pose_exam_problem card stays pending until a later conclude_problem call exists', () => {
    const base = [row(1, 'user', [textBlock('go')]), row(2, 'assistant', [toolUseBlock('pose_exam_problem', {}, 'p1')], { p1: { id: 'x' } }), row(3, 'user', [{ type: 'tool_result', tool_use_id: 'p1', content: 'ack' }])]
    const card = (m: StoredMessage[]) => toPublicMessages(m).flatMap((x) => x.blocks).find((b) => b.kind === 'tool_card')
    expect(card(base)).toMatchObject({ state: 'pending' })
    const concluded = [...base, row(4, 'user', [textBlock('answer')]), row(5, 'assistant', [toolUseBlock('conclude_problem', {}, 'c1')])]
    expect(card(concluded)).toMatchObject({ state: 'answered' })
  })
})

// --- derived state, pressure, roadmap ----------------------------------------------------------
describe('state, pressure and roadmap hooks', () => {
  it('tail carries state_update (only when state changed), mode context and the pressure directive; directive is logged, never stored', async () => {
    const pressure: QuestionPressurePolicy = (i) => ({ level: 'push_harder', instruction: 'Ask something harder.', suggestModeSwitch: 'socratic', meta: { turns: i.turnsOnCurrentNode } })
    const s = setup({
      withRoadmap: true,
      modes: {
        visual: mode('visual', [echo, check], {
          derive: ({ messages }) => ({ currentNodeId: 'node-a', nodeStates: { 'node-a': messages.length > 0 ? 'introduced' : 'upcoming' } }),
          context: () => [{ id: 'node_context', text: 'node-a is current' }],
          evaluatePressure: pressure,
        }),
      },
    })
    const r = await play(s, [reply([textBlock('hello')])], text('start'))
    const note = noteText(r.model.requests[0]!)
    expect(note).toMatch(/<state_update>[^<]*node-a: upcoming -> introduced/)
    expect(note).toContain('<node_context>\nnode-a is current\n</node_context>')
    expect(note).toContain('<tutor_directive level="push_harder">')
    // stored only in the hidden note row, never shown
    expect(r.messages.filter((m) => JSON.stringify(m.content).includes('tutor_directive')).map((m) => m.role)).toEqual(['note'])
    expect(JSON.stringify(toPublicMessages(r.messages))).not.toContain('state_update')
    const [log] = await s.store.listTurnLogs(r.session.id)
    expect(log!.pressure).toMatchObject({ level: 'push_harder', instruction: 'Ask something harder.', suggestModeSwitch: 'socratic' })
    expect(r.events.at(-1)).toMatchObject({ type: 'turn_end', suggestedAction: { switchTo: 'socratic' } })
    expect(r.events.find((e) => e.type === 'node_states')).toMatchObject({ currentNodeId: 'node-a', nodeStates: { 'node-a': 'introduced' } })
    // cached on the student's overlay + session at turn end
    expect((await s.store.getStudentOverlay('u1', 'l1')).nodeStates).toEqual({ 'node-a': 'introduced' })
    expect((await s.store.getSession(r.session.id))!.currentNodeId).toBe('node-a')
    // second turn: state unchanged -> no state_update
    const again = await play(s, [reply([textBlock('again')])], text('more'))
    expect(noteText(again.model.requests[0]!)).not.toContain('<state_update>')
  })

  it('roadmapChanged reloads ctx.roadmap and emits roadmap_updated before the next call', async () => {
    const seen: Array<number | undefined> = []
    const probe = defineTool({ name: 'probe', description: 'p', input: z.object({}), endsTurn: false, persistResult: true, run: async (_i, ctx) => (seen.push(ctx.roadmap?.nodes.length), { model: 'seen' }) })
    const s = setup({ withRoadmap: true, modes: { visual: mode('visual', [extend, probe]) } })
    const session = await s.sessionP
    await s.store.saveStudentOverlay('u1', 'l1', { addedNodes: [], nodeStates: {} })
    const r = await (async () => {
      const model = createScriptedModelFn([reply([toolUseBlock('probe', {}, 'p0')]), reply([toolUseBlock('roadmap_extend', { id: 'n' }, 'e1')]), reply([toolUseBlock('probe', {}, 'p1')]), reply([textBlock('done')])])
      const events: SSEEvent[] = []
      await runTurn({ store: s.store, model, modelId: 'm', modes: s.modes }, { sessionId: session.id, userId: 'u1', input: text('go'), emit: (e) => events.push(e) })
      return events
    })()
    expect(seen).toEqual([2, 2])
    const updated = r.find((e) => e.type === 'roadmap_updated')
    expect(updated).toMatchObject({ roadmap: { lectureId: 'l1' } })
    expect(types(r).indexOf('roadmap_updated')).toBeGreaterThan(types(r).indexOf('tool_card') - 1)
  })

  it('writes turn_logs with tool calls, errors, visual ids and token counts', async () => {
    const s = setup()
    const r = await play(s, [reply([textBlock('a'), toolUseBlock('echo', { text: 'x' }, 'e1'), toolUseBlock('echo', { count: 'bad' }, 'e2')], 'tool_use', { inputTokens: 10, outputTokens: 5, cacheReadTokens: 100, cacheWriteTokens: 7 }), reply([textBlock('b')], 'end_turn', { inputTokens: 3, outputTokens: 2 })], text('go'))
    const [log] = await s.store.listTurnLogs(r.session.id)
    expect(log).toMatchObject({ status: 'ok', mode: 'visual', modelId: DEFAULT_PROFILE.id, inputTokens: 20, cachedTokens: 100, outputTokens: 7, visualIds: ['scene-a'] })
    expect(log!.toolCalls).toEqual([{ name: 'echo', id: 'e1', ok: true }, { name: 'echo', id: 'e2', ok: false }])
    expect(log!.toolErrors).toHaveLength(1)
    expect(log!.latencyMs).toBeGreaterThanOrEqual(0)
  })
})

// --- registry, heal, compose -------------------------------------------------------------------
describe('registry, heal and compose', () => {
  it('heals JSON-encoded stand-ins and leaves well-formed or ambiguous args untouched', () => {
    const schema = z.object({ mode: z.enum(['recall', 'apply']), flag: z.boolean().optional(), n: z.number().optional(), options: z.array(z.string()).optional(), note: z.string().optional(), either: z.union([z.string(), z.array(z.string())]).optional() })
    expect(healEncodedArguments({ mode: '"recall"', flag: 'true', n: '3', options: '["a","b"]' }, schema)).toEqual({ mode: 'recall', flag: true, n: 3, options: ['a', 'b'] })
    const ok = { mode: 'apply', note: '"quoted"', either: '["x"]' }
    expect(healEncodedArguments(ok, schema)).toBe(ok) // same reference: nothing to heal
    expect(healEncodedArguments({ mode: 'bogus' }, schema)).toEqual({ mode: 'bogus' })
  })

  it('executeTool heals before validating (a stringified enum passes)', async () => {
    const s = setup()
    const session = await s.sessionP
    const tool = defineTool({ name: 'pick', description: 'p', input: z.object({ mode: z.enum(['recall', 'apply']) }), endsTurn: false, persistResult: true, run: async (i) => ({ model: i.mode }) })
    const ctx = { store: s.store, user: (await s.store.getUser('u1'))!, session, mode: 'visual' as const, roadmap: null, signal: new AbortController().signal, now: () => new Date(), scratch: new Map() }
    expect(await executeTool(tool, { mode: '"recall"' }, ctx)).toEqual({ model: 'recall' })
    const bad = await executeTool(tool, { mode: 'nope' }, ctx)
    expect(bad.isError).toBe(true)
    expect(bad.model).toContain('mode:')
  })

  it('toApiTools emits an object input_schema without $schema, including z.record', () => {
    const t = defineTool({ name: 'r', description: 'd', input: z.object({ params: z.record(z.string(), z.unknown()).optional() }), endsTurn: false, persistResult: true, run: async () => ({ model: '' }) })
    const [api] = toApiTools([t])
    expect(api!.input_schema).toMatchObject({ type: 'object', properties: { params: expect.anything() } })
    expect(JSON.stringify(api)).not.toContain('$schema')
  })

  it('composeSystem: numeric-prefix files only, sorted, shared appended, joined with ---, README ignored', () => {
    const dir = fs.mkdtempSync(path.join(promptDir, 'c-'))
    fs.writeFileSync(path.join(dir, '20-b.md'), 'B')
    fs.writeFileSync(path.join(dir, '10-a.md'), 'A')
    fs.writeFileSync(path.join(dir, 'README.md'), 'NOPE')
    const m = mode('visual', [], { promptDir: dir, sharedPrompts: [] })
    expect(composeSystem(m)).toEqual([{ type: 'text', text: 'A\n\n---\n\nB' }])
    expect(() => composeSystem({ ...m, promptDir: path.join(dir, 'missing') })).toThrow(/prompt directory not found/)
    expect(() => composeSystem({ ...m, sharedPrompts: ['99-does-not-exist'] })).toThrow(/shared prompt fragment not found/)
  })
})

// --- the Bedrock client wrapper ------------------------------------------------------------------
describe('bedrock client wrapper', () => {
  const req = (over = {}) => ({
    modelId: 'm',
    system: [{ type: 'text' as const, text: 's1' }, { type: 'text' as const, text: 's2' }],
    messages: [
      { role: 'user' as const, content: [{ type: 'text' as const, text: 'u1' }] },
      { role: 'assistant' as const, content: [{ type: 'text' as const, text: 'a1' }] },
      { role: 'user' as const, content: [{ type: 'text' as const, text: 'u2' }] },
    ],
    tools: toApiTools([echo, check]),
    maxTokens: 4096,
    ...over,
  })

  it('puts cache breakpoints on the last system block, the last tool and the last two messages; a trailing system note carries none', () => {
    const base = req()
    const withNote = { ...base, messages: [...base.messages, { role: 'system' as const, content: [{ type: 'text' as const, text: '<state_update>x</state_update>' }] }] }
    const p = buildParams(withNote, DEFAULT_PROFILE) as { system: Array<{ cache_control?: unknown }>; tools: Array<{ cache_control?: unknown }>; messages: Array<{ role: string; content: Array<{ cache_control?: unknown; text?: string }> }> }
    expect(p.system.map((b) => !!b.cache_control)).toEqual([false, true])
    expect(p.tools.map((t) => !!t.cache_control)).toEqual([false, true])
    expect(p.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'system'])
    expect(p.messages.map((m) => !!m.content[0]!.cache_control)).toEqual([false, false, true, false])
  })

  it('replays thinking blocks as given (the transcript is append-only)', () => {
    const withThinking = req({
      messages: [
        { role: 'user' as const, content: [{ type: 'text' as const, text: 'u1' }] },
        { role: 'assistant' as const, content: [{ type: 'thinking' as const, thinking: '', signature: 'sig' }, { type: 'text' as const, text: 'a1' }] },
        { role: 'user' as const, content: [{ type: 'text' as const, text: 'u2' }] },
      ],
    })
    const p = buildParams(withThinking, DEFAULT_PROFILE) as { messages: Array<{ role: string; content: Array<{ type: string }> }> }
    expect(p.messages[1]!.content.map((b) => b.type)).toEqual(['thinking', 'text'])
  })

  it('every call requests adaptive thinking at effort high (A1, A4)', () => {
    const p = buildParams(req(), DEFAULT_PROFILE) as { thinking?: unknown; output_config?: unknown }
    expect(p.thinking).toEqual({ type: 'adaptive' })
    expect(p.output_config).toEqual({ effort: 'high' })
  })

  function fakeClient(failures: number, status = 429) {
    let n = 0
    const client: StreamingClient = {
      messages: {
        stream: () => ({
          on: (_e, cb) => void cb('hi'),
          finalMessage: async () => {
            if (n++ < failures) throw Object.assign(new Error('throttled'), { status })
            return { content: [{ type: 'text', text: 'hi', citations: null }], stop_reason: 'end_turn', usage: { input_tokens: 5, output_tokens: 2, cache_read_input_tokens: 40, cache_creation_input_tokens: null } }
          },
        }),
      },
    }
    return { client, attempts: () => n }
  }

  it('a 400 about replayed thinking is retried once with every thinking block stripped; empty-signature thinking is never stored', async () => {
    const seen: Array<Record<string, unknown>> = []
    const client: StreamingClient = {
      messages: {
        stream: (params) => {
          seen.push(params)
          return {
            on: () => undefined,
            finalMessage: async () => {
              const sent = JSON.stringify(params.messages)
              if (sent.includes('"thinking"')) throw Object.assign(new Error('messages.1.content.0: thinking blocks in the latest assistant message cannot be modified'), { status: 400 })
              return { content: [{ type: 'thinking', thinking: '', signature: '' }, { type: 'text', text: 'ok', citations: null }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } } as never
            },
          }
        },
      },
    }
    const fn = bedrockModelFn(client, { backoffMs: 0, log: () => {} })
    const withThinking = req({
      messages: [
        { role: 'user' as const, content: [{ type: 'text' as const, text: 'u1' }] },
        { role: 'assistant' as const, content: [{ type: 'thinking' as const, thinking: '', signature: 'sig' }, { type: 'text' as const, text: 'a1' }] },
        { role: 'user' as const, content: [{ type: 'text' as const, text: 'u2' }] },
      ],
    })
    const res = await fn(withThinking)
    expect(seen).toHaveLength(2)
    expect(JSON.stringify(seen[1]!.messages)).not.toContain('"thinking"')
    expect(res.content).toEqual([{ type: 'text', text: 'ok' }])
  })

  it('retries 429 with backoff (only before any text was streamed), logs tokens/cache/cost', async () => {
    const logs: unknown[] = []
    const c = fakeClient(0)
    const fn = bedrockModelFn(c.client, { backoffMs: 0, log: (l) => logs.push(l) })
    const deltas: string[] = []
    const res = await fn({ ...req(), onTextDelta: (d) => deltas.push(d) })
    expect(res).toMatchObject({ stopReason: 'end_turn', usage: { inputTokens: 5, outputTokens: 2, cacheReadTokens: 40, cacheWriteTokens: 0 }, content: [{ type: 'text', text: 'hi' }] })
    expect(logs[0]).toMatchObject({ attempts: 1, usage: { cacheReadTokens: 40 } })

    // A throttle raised by finalMessage() after text deltas was already streamed must NOT retry (it would duplicate text).
    const streamed = fakeClient(1)
    await expect(bedrockModelFn(streamed.client, { backoffMs: 0, log: () => {} })(req())).rejects.toThrow('throttled')
    expect(streamed.attempts()).toBe(1)

    let k = 0
    const quiet: StreamingClient = {
      messages: {
        stream: () => ({
          on: () => {},
          finalMessage: async () => {
            if (k++ < 2) throw Object.assign(new Error('t'), { status: 429 })
            return { content: [], stop_reason: 'end_turn' as const, usage: { input_tokens: 1, output_tokens: 1 } }
          },
        }),
      },
    }
    const q = await bedrockModelFn(quiet, { backoffMs: 0, log: (l) => logs.push(l) })(req())
    expect(q.stopReason).toBe('end_turn')
    expect(logs.at(-1)).toMatchObject({ attempts: 3 })
    const hard = fakeClient(1, 400)
    await expect(bedrockModelFn(hard.client, { backoffMs: 0, log: () => {} })(req())).rejects.toThrow()
  })

  it('the semaphore never lets more than N calls run at once', async () => {
    const sem = createSemaphore(2)
    let active = 0
    let peak = 0
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        const release = await sem.acquire()
        active++
        peak = Math.max(peak, active)
        await new Promise((r) => setTimeout(r, 5))
        active--
        release()
      }),
    )
    expect(peak).toBe(2)
  })
})

// --- append-only transcript (decision A2) --------------------------------------------------------
describe('append-only transcript: notes are stored where first sent, reasoning is replayed', () => {
  const ctxMode = (id: ModeId, tools: ToolDef[]) => mode(id, tools, { context: async () => [{ id: 'state_update', text: 'STATE-NOTE' }] })
  const sys = (m: { role: string }) => m.role === 'system'

  it('the second call of a turn and the next turn extend the earlier request exactly, thinking included; the note is a hidden row', async () => {
    const s = setup({ modes: { visual: ctxMode('visual', [echo, check]) } })
    const first = await play(s, [reply([thinkingBlock('plan', 's1'), toolUseBlock('echo', { text: 'hi' }, 'tu1')]), reply([thinkingBlock('then', 's2'), textBlock('Done.')])], text('go'))
    const [r0, r1] = first.model.requests
    expect(r0!.messages.at(-1)).toMatchObject({ role: 'system' })
    expect(JSON.stringify(r0!.messages.at(-1))).toContain('STATE-NOTE')
    expect(r1!.messages.slice(0, r0!.messages.length)).toEqual(r0!.messages)
    expect(hasType(r1!.messages, 'thinking')).toBe(true)
    expect(roles(first.messages)).toEqual(['user', 'note', 'assistant', 'user', 'assistant'])
    expect(toPublicMessages(first.messages).some((m) => (m.role as string) === 'note')).toBe(false)

    const second = await play(s, [reply([textBlock('Again.')])], text('more'))
    const r2 = second.model.requests[0]!
    const before = [...r1!.messages, { role: 'assistant', content: [thinkingBlock('then', 's2'), textBlock('Done.')] }]
    expect(r2.messages.slice(0, before.length)).toEqual(before)
    expect(r2.messages.filter(sys)).toHaveLength(2) // one note per turn, each where it was first sent
  })

  it('projection: thinking before the latest mode switch is dropped, a note not followed by the model is dropped, whitespace text is dropped', () => {
    const row = (seq: number, role: StoredMessage['role'], content: ContentBlockParam[]): StoredMessage =>
      ({ id: `m${seq}`, sessionId: 's', seq, role, mode: 'visual', modelId: null, content, uiPayload: null, status: 'ok', createdAt: `2026-11-28T10:00:0${seq}Z` }) as StoredMessage
    const api = toApiMessages([
      row(1, 'user', [textBlock('hi')]),
      row(2, 'note' as StoredMessage['role'], [textBlock('stale note: the turn failed')]),
      row(3, 'user', [textBlock('retry text')]),
      row(4, 'note' as StoredMessage['role'], [textBlock('note A')]),
      row(5, 'assistant', [thinkingBlock('old', 'sA'), textBlock('a1'), textBlock('  ')]),
      row(6, 'marker', [textBlock('[MODE SWITCH: visual -> socratic | node: node-a]')]),
      row(7, 'note' as StoredMessage['role'], [textBlock('note B')]),
      row(8, 'assistant', [thinkingBlock('new', 'sB'), textBlock('a2')]),
    ]) as Array<{ role: string; content: ContentBlockParam[] }>
    expect(api.map((m) => m.role)).toEqual(['user', 'system', 'assistant', 'user', 'system', 'assistant'])
    expect(JSON.stringify(api)).not.toContain('stale note')
    expect(api[2]!.content).toEqual([textBlock('a1')]) // before the switch: no thinking, no whitespace block
    expect(api[5]!.content).toEqual([thinkingBlock('new', 'sB'), textBlock('a2')])
  })

  it('a hidden note stored after a pending question does not supersede it', async () => {
    const s = setup({ modes: { visual: ctxMode('visual', [echo, check]) } })
    const first = await play(s, [reply([textBlock('Q'), toolUseBlock('ask_check', chk(), 'q1')])], text('go'))
    await s.store.appendMessage(first.session.id, { sessionId: first.session.id, role: 'note', mode: 'visual', modelId: null, content: [textBlock('a later note')], uiPayload: null, status: 'ok' })
    const card = toPublicMessages(await s.store.listMessages(first.session.id)).flatMap((m) => m.blocks).find((b) => b.kind === 'tool_card')
    expect(card).toMatchObject({ toolUseId: 'q1', state: 'pending' })
    const r = await play(s, [reply([textBlock('ok')])], { type: 'answer', toolUseId: 'q1', answer: { dontKnow: false, values: ['A'], confidence: 80 } })
    expect(r.events.some((e) => e.type === 'answer_graded')).toBe(true)
  })

  it('without mid-conversation system support a history system message becomes text in the user message before it', () => {
    const p = buildParams(
      { modelId: 'm', system: [{ type: 'text', text: 's' }], tools: [], maxTokens: 10, messages: [{ role: 'user', content: [textBlock('u')] }, { role: 'system', content: [textBlock('note')] }] as never },
      { ...DEFAULT_PROFILE, supportsMidConvoSystem: false },
    ) as { messages: Array<{ role: string; content: Array<{ text?: string }> }> }
    expect(p.messages.map((m) => m.role)).toEqual(['user'])
    expect(p.messages[0]!.content.map((b) => b.text)).toEqual(['u', 'note'])
  })
})

// --- comeback recap (decision B6) ---------------------------------------------------------------
describe('comeback recap after a gap', () => {
  async function turnAt(s: ReturnType<typeof setup>, script: ScriptedTurn[], input: TurnInput, hoursLater: number) {
    const session = await s.sessionP
    const model = createScriptedModelFn(script)
    const later = new Date(Date.now() + hoursLater * 3_600_000)
    await runTurn({ store: s.store, model, modelId: DEFAULT_PROFILE.id, modes: s.modes, now: () => later }, { sessionId: session.id, userId: 'u1', input, emit: () => {} })
    return model
  }

  it('a turn more than 2 hours after the last activity carries a code-built recap; a sooner turn and a first turn do not', async () => {
    const s = setup({ withRoadmap: true })
    const first = await turnAt(s, [reply([textBlock('Q'), toolUseBlock('ask_check', chk(), 'q1')])], text('go'), 0)
    expect(noteText(first.requests[0]!)).not.toContain('<comeback_recap>')
    await turnAt(s, [reply([textBlock('Not quite.')])], { type: 'answer', toolUseId: 'q1', answer: { dontKnow: false, values: ['B'], confidence: 60 } }, 0)
    const soon = await turnAt(s, [reply([textBlock('ok')])], text('still here'), 1)
    expect(noteText(soon.requests[0]!)).not.toContain('<comeback_recap>')
    const back = await turnAt(s, [reply([textBlock('Welcome back.')])], text('hi again'), 26)
    const note = noteText(back.requests[0]!)
    expect(note).toContain('<comeback_recap>')
    expect(note).toMatch(/26 hours|1 day/)
    expect(note).toContain('node-a') // where they stopped, and its state
    expect(note).toContain('Q?') // the missed question
    expect(note).toContain('B') // what they picked
  })
})

// --- continue after the call cap (decision A3) ---------------------------------------------------
describe('continue after the call cap', () => {
  it('a turn that hits the cap ends with canContinue; continue runs one more turn; continue is refused otherwise', async () => {
    const s = setup()
    const loopForever = Array.from({ length: 6 }, (_, i) => reply([toolUseBlock('echo', { text: `step ${i}` }, `e${i}`)]))
    const capped = await play(s, loopForever, text('go'))
    expect(capped.events.at(-1)).toMatchObject({ type: 'turn_end', canContinue: true })
    const more = await play(s, [reply([textBlock('Picking up where I stopped.')])], { type: 'continue' } as TurnInput)
    expect(more.events.at(-1)).toMatchObject({ type: 'turn_end' })
    expect(more.events.at(-1)).not.toHaveProperty('canContinue')
    expect(JSON.stringify(more.model.requests[0]!.messages)).toContain('ran out of steps')
    expect(toPublicMessages(more.messages).some((m) => m.blocks.some((b) => b.kind === 'text' && b.text.includes('ran out of steps')))).toBe(false)
    await expect(play(s, [], { type: 'continue' } as TurnInput)).rejects.toThrow(/nothing to continue/i)
  })
})

describe('diagnose is never a switch target', () => {
  it('runTurn refuses switch_mode to diagnose', async () => {
    const s = setup()
    await expect(play(s, [], { type: 'switch_mode', targetMode: 'diagnose' })).rejects.toThrow(/roadmap mode|cannot/i)
  })
})

describe('one suggestion at a time', () => {
  it("the tutor's own mode card replaces the built-in Socratic pill after a correct visual check", async () => {
    const { suggestModeTool } = await import('../server/agent/shared/tools/suggest-mode')
    const base = setup({ withRoadmap: true, modes: { visual: mode('visual', [check, suggestModeTool]) } })
    await play(base, [reply([textBlock('Q'), toolUseBlock('ask_check', chk(), 'q1')])], text('go'))
    const withCard = await play(
      base,
      [reply([textBlock('Right.'), toolUseBlock('suggest_mode', { mode: 'practice', reason: 'Try an exam problem' }, 's1')]), reply([textBlock('Your call.')])],
      { type: 'answer', toolUseId: 'q1', answer: { dontKnow: false, values: ['A'], confidence: 90 } },
    )
    expect(withCard.events.some((e) => e.type === 'tool_card' && e.name === 'suggest_mode')).toBe(true)
    expect(withCard.events.at(-1)).not.toHaveProperty('suggestedAction')
  })
})

describe('LaTeX repair on both sides of a question', () => {
  it('an option whose LaTeX lost its backslash is graded against the repaired value the card showed', async () => {
    const s = setup()
    const broken = chk({ options: [{ label: '$dfrac12$' }, { label: '$2$' }], correctAnswer: '$dfrac12$' })
    const posed = await play(s, [reply([textBlock('Q'), toolUseBlock('ask_check', broken, 'q1')])], text('go'))
    const card = posed.events.find((e) => e.type === 'tool_card') as { ui: { options: Array<{ label: string }> } }
    expect(card.ui.options[0]!.label).toBe('$\\dfrac12$')
    const r = await play(s, [reply([textBlock('ok')])], { type: 'answer', toolUseId: 'q1', answer: { dontKnow: false, values: ['$\\dfrac12$'], confidence: 80 } })
    expect(r.events.find((e) => e.type === 'answer_graded')).toMatchObject({ grade: { correct: true } })
  })
})

describe('turn inputs after the gate review', () => {
  it('retry is refused after a turn that finished cleanly, even when its last stored row is a tool result', async () => {
    const s = setup()
    await play(s, [reply([textBlock('Look.'), toolUseBlock('echo', { text: 'x' }, 'e1'), toolUseBlock('ask_check', chk(), 'q1')])], text('go'))
    await expect(play(s, [], { type: 'retry' })).rejects.toThrow(/nothing to retry/i)
  })

  it('blank text is refused before anything is stored', async () => {
    const s = setup()
    await expect(play(s, [], { type: 'text', text: '   ' })).rejects.toThrow()
    expect(await s.store.listMessages((await s.sessionP).id)).toHaveLength(0)
  })

  it('start opens the session with a hidden row, only before the tutor has replied', async () => {
    const s = setup()
    const r = await play(s, [reply([textBlock('Welcome.')])], { type: 'start' } as TurnInput)
    expect(JSON.stringify(r.model.requests[0]!.messages)).toContain('[START]')
    expect(toPublicMessages(r.messages).some((m) => m.role === 'user')).toBe(false)
    await expect(play(s, [], { type: 'start' } as TurnInput)).rejects.toThrow(/already started/i)
  })

  it('a message about a chosen concept makes it current and tells the tutor', async () => {
    const s = setup({ withRoadmap: true })
    const r = await play(s, [reply([textBlock('About B.')])], { type: 'text', text: 'explain this one', nodeId: 'node-b' } as TurnInput)
    expect(noteText(r.model.requests[0]!)).toContain('node-b')
    expect((await s.store.getSession(r.session.id))!.currentNodeId).toBe('node-b')
  })
})

describe('gate review: recap, suggestion and continue survive failures and reloads', () => {
  it('the gap for the comeback recap is measured from the tutor\'s last reply, not from a failed turn\'s input', async () => {
    const { lastActivityAt } = await import('../server/agent/core/recap')
    const row = (seq: number, role: StoredMessage['role'], at: string): StoredMessage =>
      ({ id: `m${seq}`, sessionId: 's', seq, role, mode: 'visual', modelId: null, content: [textBlock('x')], uiPayload: null, status: 'ok', createdAt: at }) as StoredMessage
    const rows = [row(1, 'user', '2026-11-27T10:00:00Z'), row(2, 'user', '2026-11-27T10:00:01Z'), row(3, 'assistant', '2026-11-27T10:00:05Z'), row(4, 'user', '2026-11-28T12:00:00Z'), row(5, 'note', '2026-11-28T12:00:00Z')]
    expect(lastActivityAt(rows)?.toISOString()).toBe('2026-11-27T10:00:05.000Z')
    expect(lastActivityAt(rows.slice(0, 2))).toBeNull() // no tutor reply yet: no recap
  })

  it('a message in diagnose after the round ended gets the suggested start again', async () => {
    const s = setup({ withRoadmap: true, mode: 'diagnose' })
    const session = await s.sessionP
    const add = (role: StoredMessage['role'], content: ContentBlockParam[]) => s.store.appendMessage(session.id, { sessionId: session.id, role, mode: 'diagnose', modelId: null, content, uiPayload: null, status: 'ok' })
    await add('assistant', [toolUseBlock('finish_diagnosis', { verdicts: [], suggestedMode: 'visual', suggestedNodeId: 'node-a', reason: 'Start with A' }, 'fin')])
    await add('user', [{ type: 'tool_result', tool_use_id: 'fin', content: 'recorded' }])
    const r = await play(s, [reply([textBlock('Pick a mode when ready.')])], text('what now?'))
    expect(r.events.at(-1)).toMatchObject({ type: 'turn_end', suggestedAction: { switchTo: 'visual', nodeId: 'node-a', label: 'Start with A' } })
  })

  it('after an all-holds check-in the repeated suggestion is socratic, never practice, even if the stored call asked for practice', async () => {
    const s = setup({ withRoadmap: true, mode: 'diagnose' })
    const session = await s.sessionP
    const add = (role: StoredMessage['role'], content: ContentBlockParam[]) => s.store.appendMessage(session.id, { sessionId: session.id, role, mode: 'diagnose', modelId: null, content, uiPayload: null, status: 'ok' })
    const holds = ['node-a', 'node-b'].map((nodeId) => ({ nodeId, verdict: 'holds', evidence: 'answered well', inferred: false }))
    await add('assistant', [toolUseBlock('finish_diagnosis', { verdicts: holds, suggestedMode: 'practice', suggestedNodeId: 'node-a', reason: 'Try past exams' }, 'fin')])
    await add('user', [{ type: 'tool_result', tool_use_id: 'fin', content: 'recorded' }])
    const r = await play(s, [reply([textBlock('Pick a mode when ready.')])], text('what now?'))
    const end = r.events.at(-1) as { suggestedAction?: { switchTo: string } }
    expect(end.suggestedAction?.switchTo).toBe('socratic')
  })
})
