/**
 * `pnpm persona:run [outDir]`: scripted students through the real modes and prompts on live Bedrock, one transcript
 * per (persona, mode) as markdown. Decision E17: 3 personas x 4 student modes, read by people afterwards; the
 * many-persona model-driven sweep is separate. Every run uses its own seeded in-memory store, so runs are independent.
 *
 * Personas answer by rule, not by a model: `strong` picks the correct option, `struggling` a wrong one (preferring an
 * option labelled with a misconception), `confused` alternates and drifts off topic in text.
 */
import fs from 'node:fs'
import path from 'node:path'
import type { AnswerPayload, ModeId, SSEEvent, TurnInput } from '../shared/core'
import { runTurn } from '../server/agent/core/run-turn'
import type { RunTurnDeps } from '../server/agent/core/contracts'
import { MODES } from '../server/agent/modes'
import { createSeededMemoryStore, SEED_IDS } from '../server/db/seed'
import type { DataStore } from '../server/db/ports'
import { env } from '../server/env'
import { createModelClient } from '../server/llm/profiles'
import { followupMcq } from '../server/agent/modes/socratic/tools'
import { foundationalFor } from '../server/socratic/foundational'

type Persona = 'strong' | 'struggling' | 'confused'
const PERSONAS: Persona[] = ['strong', 'struggling', 'confused']
const RUN_MODES: ModeId[] = ['diagnose', 'visual', 'socratic', 'practice']
const TURNS = 6

const LINES: Record<Persona, string[]> = {
  strong: ['Hi! Ready to go.', 'Makes sense, the slope is the limit of the secant slopes.', 'Can we go a bit faster?', 'Got it, what is next?'],
  struggling: ['hi', "I don't really get it", 'can you explain again?', 'so is it just the average?'],
  confused: ['hello?', 'wait what is a function again', 'is this on the exam? also what about integrals', 'I think the answer is 5 maybe'],
}
const PRACTICE_LINES: Record<Persona, string[]> = {
  strong: ['ln(x+1)=2 so x+1=e^2, x = e^2 - 1', 'done, next one?'],
  struggling: ['I am stuck, I do not know how to start', 'do I divide by ln?'],
  confused: ['is x = 2?', 'what does ln mean'],
}

interface Pending {
  id: string
  name: string
  input: Record<string, unknown>
}

/** The newest question card that has no answer yet (the scripted student reads the server's copy, keys included). */
async function pendingQuestion(store: DataStore, sessionId: string): Promise<Pending | null> {
  const rows = await store.listMessages(sessionId)
  const answered = new Set(rows.flatMap((r) => r.content.flatMap((b) => (b.type === 'tool_result' ? [b.tool_use_id] : []))))
  const last = rows.findLast((r) => r.role === 'assistant')
  for (const b of last?.content ?? []) {
    if (b.type === 'tool_use' && (b.name === 'ask_check' || b.name === 'ask_socratic') && !answered.has(b.id)) {
      return { id: b.id, name: b.name, input: (b.input ?? {}) as Record<string, unknown> }
    }
  }
  return null
}

/** `ask_socratic` is multiple choice: the scripted student picks by rule from the server's copy (the professor's pool or the follow-up's own key). */
function answerSocratic(persona: Persona, q: Pending, turn: number, lectureId: string): AnswerPayload {
  const input = q.input as { source?: string; nodeId?: string; questionId?: string }
  const mcq =
    input.source === 'foundational'
      ? foundationalFor(lectureId, String(input.nodeId))?.pool.find((p) => p.id === input.questionId)
      : followupMcq(q.input as Parameters<typeof followupMcq>[0]).mcq
  if (!mcq) return { dontKnow: true }
  if (persona === 'confused' && turn === 3) return { dontKnow: true }
  const correct = mcq.options.find((o) => o.correct)!
  const wrong = mcq.options.find((o) => !o.correct && o.misconceptionId) ?? mcq.options.find((o) => !o.correct)
  const wrongPick = persona === 'struggling' || (persona === 'confused' && turn % 2 === 0)
  const pick = wrongPick && wrong ? wrong : correct
  return { dontKnow: false, values: [pick.id], confidence: persona === 'strong' ? 85 : persona === 'struggling' ? 70 : 50 } as AnswerPayload
}

function answerFor(persona: Persona, q: Pending, turn: number, lectureId: string): AnswerPayload {
  if (q.name === 'ask_socratic') return answerSocratic(persona, q, turn, lectureId)
  const options = (q.input.options as Array<{ label: string; value?: string; misconceptionId?: string }>) ?? []
  const value = (o: { label: string; value?: string }) => o.value ?? o.label
  const correct = [q.input.correctAnswer].flat().map(String)
  const wrong = options.filter((o) => !correct.includes(value(o)))
  const labelled = wrong.find((o) => o.misconceptionId) ?? wrong[0]
  let pick: string[]
  if (persona === 'strong') pick = correct
  else if (persona === 'struggling') pick = labelled ? [value(labelled)] : correct
  else pick = turn % 2 === 0 && labelled ? [value(labelled)] : correct
  if (persona === 'confused' && turn === 3) return { dontKnow: true }
  return { dontKnow: false, values: pick, confidence: persona === 'strong' ? 85 : persona === 'struggling' ? 70 : 50 } as AnswerPayload
}

function describe(events: SSEEvent[]): string {
  const out: string[] = []
  let text = ''
  const flush = () => {
    if (text.trim()) out.push(text.trim())
    text = ''
  }
  for (const e of events) {
    if (e.type === 'text_delta') text += e.text
    else if (e.type === 'tool_card') {
      flush()
      out.push(`> **card \`${e.name}\`**\n>\n> \`\`\`json\n> ${JSON.stringify(e.ui).slice(0, 1500)}\n> \`\`\``)
    } else if (e.type === 'answer_graded') out.push(`_graded: ${e.grade.correct ? 'correct' : 'wrong'}_`)
    else if (e.type === 'mode_changed') out.push(`_mode -> ${e.mode}${e.nodeId ? ` @ ${e.nodeId}` : ''}_`)
    else if (e.type === 'turn_end') {
      flush()
      if (e.suggestedAction) out.push(`_pill: ${e.suggestedAction.label} -> ${e.suggestedAction.switchTo}_`)
      if (e.canContinue) out.push('_cap hit: Continue offered_')
    } else if (e.type === 'error') out.push(`**error ${e.code}: ${e.message}**`)
  }
  flush()
  return out.join('\n\n')
}

async function runOne(persona: Persona, startMode: ModeId, outDir: string, deps: Omit<RunTurnDeps, 'store'>) {
  const store = await createSeededMemoryStore()
  const session = await store.getOrCreateSession({ userId: SEED_IDS.alex, lectureId: SEED_IDS.lecture, kind: 'student', mode: startMode })
  const md: string[] = [`# ${persona} x ${startMode}`, '', `Simulated student (scripted by rule, not a real student). Model ${deps.modelId}.`, '']
  const lines = startMode === 'practice' ? [...PRACTICE_LINES[persona], ...LINES[persona]] : LINES[persona]
  let line = 0
  for (let turn = 1; turn <= TURNS; turn++) {
    const q = await pendingQuestion(store, session.id)
    const current = (await store.getSession(session.id))!
    let input: TurnInput
    const lastEnd = (await store.listTurnLogs(session.id)).at(-1)
    if (lastEnd?.status === 'blocked') input = { type: 'continue' }
    else if (q) input = { type: 'answer', toolUseId: q.id, answer: answerFor(persona, q, turn, SEED_IDS.lecture) }
    else if (current.mode === 'diagnose' && turn > 1 && (await store.listMessages(session.id)).some((m) => m.content.some((b) => b.type === 'tool_use' && b.name === 'finish_diagnosis'))) {
      input = { type: 'switch_mode', targetMode: persona === 'strong' ? 'practice' : 'visual' }
    } else input = { type: 'text', text: lines[line++ % lines.length]! }
    const events: SSEEvent[] = []
    const t0 = Date.now()
    try {
      await runTurn({ ...deps, store }, { sessionId: session.id, userId: SEED_IDS.alex, input, emit: (e) => events.push(e) })
    } catch (err) {
      events.push({ type: 'error', code: 'thrown', message: String(err), retryable: false })
    }
    const log = (await store.listTurnLogs(session.id)).at(-1)
    md.push(`## Turn ${turn} (${current.mode}, ${Date.now() - t0} ms)`, '', `**student:** \`${JSON.stringify(input)}\``, '', describe(events), '')
    if (log && (log.guardBlocks.length || log.toolErrors.length)) md.push(`_guards: ${JSON.stringify(log.guardBlocks)} errors: ${JSON.stringify(log.toolErrors).slice(0, 600)}_`, '')
  }
  const states = (await store.getStudentOverlay(SEED_IDS.alex, SEED_IDS.lecture)).nodeStates
  md.push('## Final concept states', '', '```json', JSON.stringify(states, null, 2), '```')
  const file = path.join(outDir, `${persona}-${startMode}.md`)
  fs.writeFileSync(file, md.join('\n'))
  console.log(`wrote ${file}`)
}

const outDir = path.resolve(process.argv[2] ?? 'persona-transcripts')
fs.mkdirSync(outDir, { recursive: true })
const model = createModelClient({ provider: env.llmProvider, model: env.llmModel, region: env.awsRegion, concurrency: env.bedrockConcurrency })
const deps = { model, modelId: env.llmModel, modes: MODES }
const only = process.argv[3]?.split(',') as ModeId[] | undefined
const jobs = PERSONAS.flatMap((p) => (only ?? RUN_MODES).map((m) => () => runOne(p, m, outDir, deps)))
// Four runs at a time: the model client already caps concurrent calls.
for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map((j) => j()))
