/**
 * `pnpm test:live`: one real Haiku 5.5 conversation through `runTurn` on Bedrock (loads .env itself, never prints keys):
 *   1. visual turn: a tool round trip (`show_visual`, whose schema has a `z.record`, plus a terminal `ask_check`),
 *      with adaptive thinking requested so thinking blocks really land in the stored history;
 *   2. the learner answers the check (server-graded);
 *   3. switch visual -> socratic: a DIFFERENT tool set (no `show_visual`) with `show_visual` and thinking blocks in
 *      history, which is a 400 on Bedrock unless transcript.ts strips them; plus a tail note (`context`).
 * Test-only modes live in this file (real modes belong to E5); prints tokens, latency and cache reads per call.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { AnthropicBedrock } from '@anthropic-ai/bedrock-sdk'
import { z } from 'zod'
import { AskCheckInputSchema, type AskCheckPublic, type SSEEvent } from '../shared/core'
import { ShowVisualInputSchema } from '../shared/modes/visual'
import { defineTool, type ModeModule } from '../server/agent/core/contracts'
import { runTurn } from '../server/agent/core/run-turn'
import { createMemoryStore } from '../server/db/memory-store'
import { env } from '../server/env'
import { bedrockModelFn, type CallLog } from '../server/llm/client'
import { profileFor } from '../server/llm/profiles'

const promptDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitruvian-live-'))
fs.writeFileSync(path.join(promptDir, '00-test.md'), 'You are a short, friendly pre-calculus tutor. Keep replies under 80 words. Use the tools you are given; one question per turn.')

const showVisual = defineTool({
  name: 'show_visual',
  description: 'Show a visual scene to the learner for a roadmap node.',
  input: ShowVisualInputSchema,
  endsTurn: false,
  persistResult: true,
  run: async (input) => ({ model: `Scene "${input.sceneId}" shown.`, ui: { ...input, kind: 'lab', title: 'Test scene' }, log: { visualIds: [input.sceneId] } }),
})
const askCheck = defineTool({
  name: 'ask_check',
  description: 'Ask one graded multiple-choice question and end the turn. Write a short explanation first as plain text.',
  input: AskCheckInputSchema,
  endsTurn: true,
  persistResult: false,
  run: async (input) => {
    const ui: AskCheckPublic = {
      type: input.type,
      nodeId: input.nodeId,
      question: input.question,
      options: input.options.map((o) => ({ label: o.label, value: o.value ?? o.label })),
      multiSelect: input.multiSelect ?? false,
    }
    return { model: 'Question posed.', ui }
  },
  onAnswer: (input, answer) => {
    const correct = (Array.isArray(input.correctAnswer) ? input.correctAnswer : [input.correctAnswer]).map(String)
    const values = 'values' in answer ? answer.values : []
    const ok = correct.length === values.length && correct.every((c) => values.includes(c))
    return {
      questionKind: 'ask_check',
      nodeId: input.nodeId,
      correct: ok,
      grade: { correct: ok, selected: values, correctAnswer: correct, explanation: input.explanation },
      resultText: `The learner answered ${JSON.stringify(values)}: ${ok ? 'correct' : 'wrong'}.`,
    }
  },
})
const askSocratic = defineTool({
  name: 'ask_socratic',
  description: 'Ask one open question and end the turn.',
  input: z.object({ type: z.enum(['predict', 'check']), nodeId: z.string(), question: z.string() }),
  endsTurn: true,
  persistResult: false,
  run: async (input) => ({ model: 'Question posed.', ui: input }),
  onAnswer: (input, answer) => ({
    questionKind: 'ask_socratic',
    nodeId: input.nodeId,
    correct: null,
    resultText: `The learner answered: ${'text' in answer ? answer.text : 'I do not know'}`,
  }),
})
const base = { promptDir, sharedPrompts: [] as string[] }
const modes = {
  visual: { ...base, id: 'visual', tools: () => [showVisual, askCheck] },
  socratic: {
    ...base,
    id: 'socratic',
    tools: () => [askSocratic],
    context: () => [{ id: 'node_context', text: 'The learner is working on the node secant-to-tangent.' }],
  },
  practice: { ...base, id: 'practice', tools: () => [] },
  'teacher-roadmap': { ...base, id: 'teacher-roadmap', tools: () => [] },
  diagnose: { ...base, id: 'diagnose', tools: () => [] },
} satisfies Record<string, ModeModule>

const profile = { ...profileFor(env.llmModel), thinking: { type: 'adaptive' as const } }
const calls: CallLog[] = []
const model = bedrockModelFn(new AnthropicBedrock({ awsRegion: env.awsRegion }), { profile, concurrency: env.bedrockConcurrency, log: (c) => calls.push(c) })
const store = createMemoryStore({
  users: [{ id: 'u1', role: 'student', name: 'Live', profile: {} }],
  lectures: [{ id: 'l1', courseId: 'c1', title: 'L1', scheduledAt: null, orderIndex: 1, meta: {} }],
})
const session = await store.getOrCreateSession({ userId: 'u1', lectureId: 'l1', kind: 'student', mode: 'visual' })
const deps = { store, model, modelId: profile.id, modes }

async function turn(label: string, input: Parameters<typeof runTurn>[1]['input']): Promise<SSEEvent[]> {
  const events: SSEEvent[] = []
  const t0 = Date.now()
  await runTurn(deps, { sessionId: session.id, userId: 'u1', input, emit: (e) => events.push(e) })
  const text = events.flatMap((e) => (e.type === 'text_delta' ? [e.text] : [])).join('')
  const cards = events.flatMap((e) => (e.type === 'tool_card' ? [e.name] : []))
  const err = events.find((e) => e.type === 'error')
  console.log(`\n== ${label} (${Date.now() - t0} ms) cards=[${cards.join(', ')}]${err ? ` ERROR ${JSON.stringify(err)}` : ''}\n${text.slice(0, 400)}`)
  if (err) throw new Error(`${label} failed: ${JSON.stringify(err)}`)
  return events
}

let failed = false
try {
  const e1 = await turn('visual: show a scene then ask a check', {
    type: 'text',
    text: 'Call show_visual with nodeId "secant-to-tangent" and sceneId "secant-lab" (params {"h": 1}), then ask me one multiple-choice check question about what happens to the secant slope as h shrinks.',
  })
  const card = e1.find((e) => e.type === 'tool_card' && e.name === 'ask_check')
  if (!card || card.type !== 'tool_card') throw new Error('expected an ask_check card')
  const options = (card.ui as AskCheckPublic).options
  const e2 = await turn('answer the check', { type: 'answer', toolUseId: card.toolUseId, answer: { dontKnow: false, values: [options[0]!.value], confidence: 70, thinking: 'a guess' } })
  if (!e2.some((e) => e.type === 'answer_graded')) throw new Error('expected answer_graded')
  const stored = await store.listMessages(session.id)
  const thinkingBlocks = stored.flatMap((m) => m.content).filter((b) => b.type === 'thinking' || b.type === 'redacted_thinking').length
  console.log(`\n[history before switch: ${stored.length} messages, ${thinkingBlocks} thinking blocks stored, show_visual in history: ${stored.some((m) => m.content.some((b) => b.type === 'tool_use' && b.name === 'show_visual'))}]`)
  const e3 = await turn('switch visual -> socratic (different tools, thinking stripped)', { type: 'switch_mode', targetMode: 'socratic', nodeId: 'secant-to-tangent' })
  if (!e3.some((e) => e.type === 'mode_changed')) throw new Error('expected mode_changed')
  if (!e3.some((e) => e.type === 'tool_card' && e.name === 'ask_socratic') && !e3.some((e) => e.type === 'text_delta')) throw new Error('socratic turn produced nothing')
} catch (err) {
  failed = true
  console.error('\nFAILED:', err instanceof Error ? err.message : err)
} finally {
  fs.rmSync(promptDir, { recursive: true, force: true })
}

console.log('\ncall  ms     in   out  cacheRead cacheWrite  usd')
calls.forEach((c, i) => console.log(`${String(i + 1).padEnd(5)} ${String(c.latencyMs).padEnd(6)} ${String(c.usage.inputTokens).padEnd(4)} ${String(c.usage.outputTokens).padEnd(4)} ${String(c.usage.cacheReadTokens).padEnd(9)} ${String(c.usage.cacheWriteTokens).padEnd(10)} ${c.costUsd.toFixed(5)}`))
console.log(failed ? '\nLIVE TEST FAILED' : '\nLIVE TEST PASSED')
process.exitCode = failed ? 1 : 0
