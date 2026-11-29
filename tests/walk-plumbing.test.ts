/**
 * Regression tests for the plumbing bugs of the 2026-11-29 demo walk: practice wording that leaks internals, and the
 * seeded exam text that reached the student as plain ASCII maths. Real mode modules, scripted model, no database, no AWS.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { runTurn } from '../server/agent/core/run-turn'
import { MODES } from '../server/agent/modes'
import { withoutRungNames } from '../server/agent/modes/practice/texts'
import { createSeededMemoryStore, EXAM_QUESTIONS, EXAM_QUESTIONS_2, SEED_IDS } from '../server/db/seed'
import { createScriptedModelFn, reply, textBlock, toolUseBlock } from '../server/llm/fake'
import type { SSEEvent } from '../shared/core'

const MODEL_ID = 'eu.anthropic.claude-haiku-5-5'

async function practiceSession() {
  const store = await createSeededMemoryStore()
  const session = await store.getOrCreateSession({
    userId: SEED_IDS.alex,
    lectureId: SEED_IDS.lecture,
    kind: 'student',
    mode: 'practice',
    initialMessage: { sessionId: '', role: 'user', mode: 'practice', modelId: null, content: [{ type: 'text', text: '<session_anchor>x</session_anchor>' }], uiPayload: null, status: 'ok' },
  })
  return { store, session }
}

describe('practice: the hint-ladder rung names stay internal', () => {
  it('removes a rung name the model wrote into the verdict the student reads', async () => {
    const { store, session } = await practiceSession()
    const model = createScriptedModelFn([
      reply([textBlock('Here is one.'), toolUseBlock('pose_exam_problem', { examQuestionId: 'exam-q1', mode: 'recall', modelSolution: 'SOL' }, 'p1')]),
      reply([
        textBlock('Concluding.'),
        toolUseBlock('conclude_problem', { outcome: 'solvedWithHints', verdict: 'One R0 nudge was needed to get started on the values; the rest was right.', rung: 'R0', missClass: null, retest: false }, 'c1'),
      ]),
      reply([textBlock('ok')]),
    ])
    const run = async (input: Parameters<typeof runTurn>[1]['input']) => {
      const events: SSEEvent[] = []
      await runTurn({ store, model, modelId: MODEL_ID, modes: MODES }, { sessionId: session.id, userId: SEED_IDS.alex, input, emit: (e) => events.push(e) })
      return events
    }
    await run({ type: 'next' })
    const events = await run({ type: 'text', text: 'the slope is 4' })
    const card = events.find((e) => e.type === 'tool_card' && e.name === 'conclude_problem')
    const verdict = JSON.stringify(card)
    expect(verdict).not.toMatch(/\bR[0-5]\b/)
    expect(verdict).toContain('One nudge was needed to get started on the values')
    // The stored call keeps the rung in its own field: the roadmap status and retest logic read it.
    expect(JSON.stringify(await store.listMessages(session.id))).toContain('"rung":"R0"')
  })

  it('strips only rung context: a nudge, a hint or a rung named with its id', () => {
    expect(withoutRungNames('Solved after one R0 nudge on the values.')).toBe('Solved after one nudge on the values.')
    expect(withoutRungNames('It needed a hint R2 and then the rest.')).toBe('It needed a hint and then the rest.')
    expect(withoutRungNames('Two R1 hints were enough, the rung R3 never came up.')).toBe('Two hints were enough, never came up.')
    expect(withoutRungNames('Done (rung R3), well done.')).toBe('Done, well done.')
  })

  it('keeps real text that happens to look like a rung id', () => {
    for (const real of ['The plane R2 is spanned by two vectors.', 'Here (R2) is the plane.', 'The matrices R0, then R1 act in turn.', 'Use $R_2$ and R3 as before.']) {
      expect(withoutRungNames(real)).toBe(real)
    }
  })

  it('leaves the verdict alone when no hint was given (rung is null)', async () => {
    const { store, session } = await practiceSession()
    const model = createScriptedModelFn([
      reply([textBlock('Here is one.'), toolUseBlock('pose_exam_problem', { examQuestionId: 'exam-q1', mode: 'recall', modelSolution: 'SOL' }, 'p1')]),
      reply([textBlock('Concluding.'), toolUseBlock('conclude_problem', { outcome: 'solved', verdict: 'Both parts right; the plane R2 was drawn correctly.', rung: null, missClass: null, retest: false }, 'c1')]),
      reply([textBlock('ok')]),
    ])
    for (const input of [{ type: 'next' }, { type: 'text', text: 'the slope is 4' }] as const) {
      const events: SSEEvent[] = []
      await runTurn({ store, model, modelId: MODEL_ID, modes: MODES }, { sessionId: session.id, userId: SEED_IDS.alex, input, emit: (e) => events.push(e) })
      if (input.type === 'text') expect(JSON.stringify(events.find((e) => e.type === 'tool_card' && e.name === 'conclude_problem'))).toContain('the plane R2 was drawn')
    }
  })

  it('the closing prompt forbids saying a rung and its worked verdict carries none', () => {
    const closing = readFileSync(new URL('../server/agent/modes/practice/prompts/50-concluding-and-pausing.md', import.meta.url), 'utf8')
    expect(closing).toMatch(/never (say|write|name|mention)[^.\n]*rung/i)
    const verdictExample = closing.match(/"verdict": "((?:[^"\\]|\\.)*)"/)![1]!
    expect(verdictExample).not.toMatch(/\bR[0-5]\b/)
    expect(closing).not.toMatch(/after one R1 nudge/)
  })
})

describe('seeded exam bank: maths is TeX, not plain ASCII', () => {
  const outsideMath = (text: string) => text.replace(/\$[^$\n]*\$/g, '')
  const texts = [...EXAM_QUESTIONS, ...EXAM_QUESTIONS_2].flatMap((q) => [
    { id: `${q.id} statement`, text: q.statement },
    { id: `${q.id} teacherSolution`, text: q.teacherSolution },
    ...q.hints.map((h, i) => ({ id: `${q.id} hint ${i + 1}`, text: h })),
  ])
  it.each(texts)('$id has no bare maths outside the dollar signs', ({ id, text }) => {
    if (!id.includes(' hint ')) expect(text).toContain('$') // a hint may be prose with no maths at all
    expect(outsideMath(text)).not.toMatch(/[\^=/]|->|\d\s*\*\s*\d|\d\s*\+\s*[a-z]|[a-z]'\(|[a-z]\([a-z0-9 +]*\)/i)
  })
})
