/**
 * Regression tests for the four tutor problems of the 2026-11-29 persona sweep: a reveal on "just tell me",
 * internal words in tutor text, Practice repeating a check-in question, Practice stating the correction. Real mode
 * modules and the seeded store; no model, no AWS. Prompt rules are pinned as text (the live runs are in the PR notes).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildEffectiveRoadmap } from '../shared/roadmap'
import type { ModeId } from '../shared/core'
import type { ToolDef, TurnCtx } from '../server/agent/core/contracts'
import { MODES } from '../server/agent/modes'
import { sameProblem } from '../server/agent/modes/practice/exam-bank'
import { NO_REVEAL_NOTE, STUDENT_WORDS_NOTE, socraticDirective } from '../server/agent/modes/socratic/context'
import { MAX_FOLLOWUPS, type SocraticNodeState } from '../server/agent/modes/socratic/state'
import type { StoredMessage } from '../server/db/ports'
import { createSeededMemoryStore, EXAM_QUESTIONS, SEED_IDS } from '../server/db/seed'

const prompt = (rel: string) => readFileSync(new URL(`../server/agent/${rel}`, import.meta.url), 'utf8')

describe('1. "just tell me" in Socratic is not a reveal exception', () => {
  const state = (over: Partial<SocraticNodeState>): SocraticNodeState =>
    ({
      history: [{}],
      nextFoundational: { id: 'q2' },
      lastWrong: true,
      followUpsSinceFoundational: 1,
      lastFoundational: { stem: 'S', options: [{ text: 'T', correct: true }], explanation: 'E' },
      engagement: { correct: 0, answered: 2, zone: 'frustration', level: 'high' },
      targetDifficulty: 3,
      ...over,
    }) as unknown as SocraticNodeState

  it('tells the model to reveal nothing and to end on a card while the follow-up budget is open', () => {
    const d = socraticDirective(state({}))
    expect(d).toContain(NO_REVEAL_NOTE)
    expect(d).toMatch(/Reveal nothing/)
    expect(d).toMatch(/ask_socratic/)
    expect(d).toMatch(/Never end the turn on a question written in text/)
    expect(d).toContain('Only a tool result that tells you to explain and move on overrides this.')
  })

  it('does not say it once the budget is spent, nor after a right answer', () => {
    const spent = socraticDirective(state({ followUpsSinceFoundational: MAX_FOLLOWUPS }))
    expect(spent).toContain('explain and move on')
    expect(spent).not.toContain('Reveal nothing')
    expect(spent).toMatch(/never end on a question written in text/)
    expect(socraticDirective(state({ lastWrong: false, nextFoundational: null }))).not.toContain('Reveal nothing')
  })

  it('the prompt no longer says "always honoured" or asks for a typed restatement', () => {
    const p = prompt('modes/socratic/prompts/40-support-and-pacing.md')
    expect(p).not.toMatch(/always honoured/)
    expect(p).not.toMatch(/ask for a restatement/)
    expect(p).toMatch(/never give the answer early/)
    expect(p).toMatch(/not one of the two reveal exceptions/)
  })
})

describe('2. internal words stay out of what the student reads', () => {
  it('the shared voice rule names them and every mode that speaks loads the voice', () => {
    const voice = prompt('shared/prompts/10-voice.md')
    for (const w of ['foundational question', 'follow-up', 'rung', 'R0 to R5', 'hint ladder', 'holds, shaky, unseen', 'tool names', '"recorded"', '"mastered"']) expect(voice).toContain(w)
    expect(prompt('modes/socratic/prompts/10-foundational-questions.md')).toMatch(/Words for the student/)
    for (const id of ['socratic', 'practice', 'visual', 'diagnose'] as const) expect(MODES[id].sharedPrompts).toContain('10-voice')
  })

  it('the node block the model reads last repeats the ban next to the "(2 of 3)" count that invites it', async () => {
    const store = await createSeededMemoryStore()
    const session = await store.getOrCreateSession({ userId: SEED_IDS.alex, lectureId: SEED_IDS.lecture, kind: 'student', mode: 'socratic' })
    const roadmap = await store.getRoadmap(SEED_IDS.lecture, 'published')
    const user = (await store.listUsers()).find((u) => u.id === SEED_IDS.alex)!
    const ctx: TurnCtx = { store, user, session, mode: 'socratic', roadmap: buildEffectiveRoadmap(roadmap!, null, null), signal: new AbortController().signal, now: () => new Date(), scratch: new Map() }
    const block = (await MODES.socratic.context!(ctx)).find((b) => b.id === 'socratic_node')
    expect(block?.text).toContain(STUDENT_WORDS_NOTE)
    expect(block?.text).toMatch(/\(1 of 3\)/)
  })

  it('no Socratic prompt teaches "recorded as told" or "mastered" as wording for the student', () => {
    for (const f of ['40-support-and-pacing', '50-verdicts-and-closing', '20-opening-measurement']) {
      const p = prompt(`modes/socratic/prompts/${f}.md`)
      expect(p, f).not.toMatch(/recorded as told/)
      expect(p, f).not.toMatch(/told and not mastered/)
    }
  })
})

describe('3. the check-in does not pose a past-exam problem, and Practice picks one the student has not met', () => {
  const exam1 = EXAM_QUESTIONS[0]!.statement
  const verbatim = 'For $f(x)=x^2$, what is the average rate of change of $f$ between $x=1$ and $x=3$?'

  it('sameProblem: exam wording with the exam numbers matches; other numbers, other function or a short stem do not', () => {
    expect(sameProblem(verbatim, exam1)).toBe(true)
    expect(sameProblem(EXAM_QUESTIONS[0]!.statement, exam1)).toBe(true)
    expect(sameProblem('For $f(x)=x^2$, what is the average rate of change of $f$ between $x=1$ and $x=4$?', exam1)).toBe(false)
    expect(sameProblem('For $f(x)=\\dfrac{1}{x}$, what is the average rate of change between $x=1$ and $x=4$?', exam1)).toBe(false)
    expect(sameProblem('What is $f(2)$?', exam1)).toBe(false)
  })

  it('sameProblem: ordinary variants of exam-q1 are not refused (same numbers required, not a subset)', () => {
    const variant = (fn: string, a: number, b: number) => `For $f(x)=${fn}$, what is the average rate of change of $f$ between $x=${a}$ and $x=${b}$?`
    expect(sameProblem(variant('x^2', 1, 2), exam1)).toBe(false)
    expect(sameProblem(variant('x^2', 2, 3), exam1)).toBe(false)
    expect(sameProblem(variant('x^3', 1, 3), exam1)).toBe(false)
    expect(sameProblem('For $f(x)=x^2$, what is the slope of the secant line through the points at $x=1$ and $x=3$?', exam1)).toBe(false)
    expect(sameProblem(variant('x^2', 1, 3), exam1)).toBe(true)
  })

  const userRow = (content: unknown[]) => ({ role: 'user' as const, mode: 'diagnose' as const, modelId: null, status: 'ok' as const, uiPayload: null, content: content as StoredMessage['content'] })
  async function appendCard(store: Awaited<ReturnType<typeof createSeededMemoryStore>>, sessionId: string, id: string, question: string, error: string | null) {
    await store.appendMessage(sessionId, {
      sessionId, role: 'assistant', mode: 'diagnose', modelId: null, status: 'ok', uiPayload: null,
      content: [{ type: 'tool_use', id, name: 'ask_check', input: checkCard(question) }],
    })
    if (error) await store.appendMessage(sessionId, { ...userRow([{ type: 'tool_result', tool_use_id: id, content: error, is_error: true }]), sessionId })
  }

  async function setup(mode: ModeId) {
    const store = await createSeededMemoryStore()
    const session = await store.getOrCreateSession({ userId: SEED_IDS.alex, lectureId: SEED_IDS.lecture, kind: 'student', mode })
    const roadmap = await store.getRoadmap(SEED_IDS.lecture, 'published')
    const user = (await store.listUsers()).find((u) => u.id === SEED_IDS.alex)!
    const ctx: TurnCtx = { store, user, session, mode, roadmap: buildEffectiveRoadmap(roadmap!, null, null), signal: new AbortController().signal, now: () => new Date(), scratch: new Map() }
    return { store, session, ctx }
  }
  const tool = (mode: ModeId, name: string, ctx: TurnCtx): ToolDef => MODES[mode].tools(ctx).find((t) => t.name === name)!
  const checkCard = (question: string, nodeId = 'average-rate-of-change') => ({
    type: 'predict', nodeId, question, explanation: 'x', correctAnswer: 'A',
    options: [{ label: 'a', value: 'A' }, { label: 'b', value: 'B' }],
  })

  it('the check-in refuses a question that repeats an exam problem, and takes one of its own', async () => {
    const { ctx } = await setup('diagnose')
    const ask = tool('diagnose', 'ask_check', ctx)
    const repeat = await ask.run(ask.input.parse(checkCard(verbatim)), ctx)
    expect(repeat.isError).toBe(true)
    expect(repeat.model).toMatch(/repeats a past-exam problem/)
    const own = await ask.run(ask.input.parse(checkCard('For $f(x)=x^2$, what is the average rate of change of $f$ between $x=1$ and $x=4$?')), ctx)
    expect(own.isError).toBeUndefined()
  })

  it('Practice refuses a bank question the student already met as a card while another is left, and allows it when none is', async () => {
    const { store, session, ctx } = await setup('practice')
    await store.appendMessage(session.id, {
      sessionId: session.id, role: 'assistant', mode: 'diagnose', modelId: null, status: 'ok', uiPayload: null,
      content: [{ type: 'tool_use', id: 'c1', name: 'ask_check', input: checkCard(verbatim) }],
    })
    const pose = tool('practice', 'pose_exam_problem', ctx)
    const args = (id: string) => pose.input.parse({ examQuestionId: id, mode: 'recall', modelSolution: 'SOL' })
    const refused = await pose.run(args('exam-q1'), ctx)
    expect(refused.isError).toBe(true)
    expect(refused.model).toContain('exam-q2')
    const fresh = await pose.run(args('exam-q2'), ctx)
    expect(fresh.isError).toBeUndefined()
  })

  it('Practice poses a seen question when the bank has nothing else, and the context lists what was seen', async () => {
    const { store, session, ctx } = await setup('practice')
    for (const [i, q] of EXAM_QUESTIONS.entries()) {
      await store.appendMessage(session.id, {
        sessionId: session.id, role: 'assistant', mode: 'diagnose', modelId: null, status: 'ok', uiPayload: null,
        content: [{ type: 'tool_use', id: `c${i}`, name: 'ask_check', input: checkCard(q.statement) }],
      })
    }
    const pose = tool('practice', 'pose_exam_problem', ctx)
    const out = await pose.run(pose.input.parse({ examQuestionId: 'exam-q1', mode: 'recall', modelSolution: 'SOL' }), ctx)
    expect(out.isError).toBeUndefined()
    const blocks = await MODES.practice.context!(ctx)
    expect(blocks.find((b) => b.id === 'already_seen')?.text).toContain('exam-q1, exam-q2')
  })

  it('the check-in refusal lapses after two refusals: the third attempt passes', async () => {
    const { store, session, ctx } = await setup('diagnose')
    const refusal = 'Invalid tool input for tool "ask_check":\n- This question repeats a past-exam problem. Write your own question.'
    await appendCard(store, session.id, 'r1', verbatim, refusal)
    const ask = tool('diagnose', 'ask_check', ctx)
    expect((await ask.run(ask.input.parse(checkCard(verbatim)), ctx)).isError).toBe(true)
    await appendCard(store, session.id, 'r2', verbatim, refusal)
    const third = await ask.run(ask.input.parse(checkCard(verbatim)), ctx)
    expect(third.isError).toBeUndefined()
  })

  it('a refused question does not count as seen: Practice may still pose it', async () => {
    const { store, session, ctx } = await setup('practice')
    await appendCard(store, session.id, 'r1', verbatim, 'Invalid tool input for tool "ask_check":\n- This question repeats a past-exam problem.')
    const pose = tool('practice', 'pose_exam_problem', ctx)
    const out = await pose.run(pose.input.parse({ examQuestionId: 'exam-q1', mode: 'recall', modelSolution: 'SOL' }), ctx)
    expect(out.isError).toBeUndefined()
  })

  it('Practice does not redirect to a problem the student already practised, and lists it as practised', async () => {
    const { store, session, ctx } = await setup('practice')
    await appendCard(store, session.id, 'c1', verbatim, null)
    await store.appendMessage(session.id, {
      sessionId: session.id, role: 'assistant', mode: 'practice', modelId: null, status: 'ok', uiPayload: null,
      content: [{ type: 'tool_use', id: 'p1', name: 'pose_exam_problem', input: { examQuestionId: 'exam-q2', mode: 'recall', modelSolution: 'S' } }],
    })
    await store.appendMessage(session.id, { ...userRow([{ type: 'tool_result', tool_use_id: 'p1', content: 'ok' }]), sessionId: session.id })
    await store.appendMessage(session.id, {
      sessionId: session.id, role: 'assistant', mode: 'practice', modelId: null, status: 'ok', uiPayload: null,
      content: [{ type: 'tool_use', id: 'k1', name: 'conclude_problem', input: { outcome: 'solved', verdict: 'v', rung: null, missClass: null, retest: false } }],
    })
    await store.appendMessage(session.id, { ...userRow([{ type: 'tool_result', tool_use_id: 'k1', content: 'ok' }]), sessionId: session.id })
    const pose = tool('practice', 'pose_exam_problem', ctx)
    // q1 was met as a card and q2 practised: q1 is refused for a fresh question, and the practised q2 is not offered.
    const out = await pose.run(pose.input.parse({ examQuestionId: 'exam-q1', mode: 'recall', modelSolution: 'SOL' }), ctx)
    expect(out.isError).toBe(true)
    expect(out.model).toContain('exam-q3')
    expect(out.model).not.toContain('exam-q2')
    const text = (await MODES.practice.context!(ctx)).find((b) => b.id === 'already_seen')?.text
    expect(text).toContain('Already practised in this session: exam-q2')
    expect(text).toContain('exam-q1')
  })

  it('the prompts no longer teach exam-q1 as the example, and the check-in prompt bans exam problems', () => {
    expect(prompt('modes/practice/prompts/30-posing-a-problem.md')).not.toContain('exam-q1')
    expect(prompt('modes/diagnose/prompts/20-running-the-round.md')).toMatch(/Never ask a past-exam problem/)
    expect(prompt('modes/practice/prompts/20-choosing-a-problem.md')).toMatch(/Not one they just met/)
  })
})

describe('4. Practice withholds the correction while the student can still find it', () => {
  it('the working prompt forbids stating the wrong fact, the operation and the values, one break per reply', () => {
    const p = prompt('modes/practice/prompts/40-working-on-a-problem.md')
    expect(p).toMatch(/Never state the fact the student has wrong/)
    expect(p).toMatch(/Never name the operation, the formula, the values/)
    expect(p).toMatch(/Never say where the student's wrong numbers came from/)
    expect(p).toMatch(/One break per reply/)
    expect(p).toMatch(/delete it and ask a question instead/)
  })
})
