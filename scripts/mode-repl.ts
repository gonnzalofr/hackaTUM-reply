/**
 * `pnpm mode:repl <mode>`: a terminal REPL over `runTurn` against live Bedrock, on whatever
 * server/agent/modes/index.ts registers. The seeded demo course in memory unless DATABASE_URL is set (then the
 * seeded Postgres store); `teacher-roadmap` runs as the teacher. Extra arguments are sent as the first message
 * (`pnpm mode:repl practice "next please"`); the REPL ends at end of input, so it also runs without a terminal.
 *   plain line        -> text turn (or the answer, when a question card is pending)
 *   /switch <mode>    -> learner-driven mode switch (handoff marker + opening turn)
 *   /next             -> practice "next problem"      /retry -> retry the last failed turn
 *   idk               -> "I do not know" on a pending question      /quit
 * A pending ask_check takes comma-separated option values, an ask_socratic takes free text; confidence is fixed at 70.
 */
import readline from 'node:readline'
import { stdin, stdout } from 'node:process'
import { MODE_IDS, type AnswerPayload, type ModeId, type SSEEvent, type TurnInput } from '../shared/core'
import { runTurn } from '../server/agent/core/run-turn'
import { TurnError } from '../server/agent/core/contracts'
import { MODES } from '../server/agent/modes'
import { env } from '../server/env'
import { createModelClient } from '../server/llm/profiles'
import { setupRepl } from './repl-setup'

const startMode = (process.argv[2] ?? 'visual') as ModeId
if (!MODE_IDS.includes(startMode)) {
  console.error(`usage: pnpm mode:repl <${MODE_IDS.join('|')}>`)
  process.exit(1)
}

const { store, sessionId, userId } = await setupRepl(startMode, env.databaseUrl)
const model = createModelClient({ provider: env.llmProvider, model: env.llmModel, region: env.awsRegion, concurrency: env.bedrockConcurrency })
const rl = readline.createInterface({ input: stdin, output: stdout })
// Start listening now: lines piped in while the first message runs must not be lost.
const lines = rl[Symbol.asyncIterator]()
let pending: { toolUseId: string; name: string } | null = null

function show(e: SSEEvent) {
  switch (e.type) {
    case 'turn_start': return console.log(`\n--- turn (${e.mode}) ---`)
    case 'text_delta': return stdout.write(e.text)
    case 'tool_card':
      if (e.name === 'ask_check' || e.name === 'ask_socratic') pending = { toolUseId: e.toolUseId, name: e.name }
      return console.log(`\n[card ${e.name}] ${JSON.stringify(e.ui)}`)
    case 'answer_graded': return console.log(`[graded] ${e.grade.correct ? 'correct' : 'wrong'}: ${e.grade.explanation}`)
    case 'mode_changed': return console.log(`[mode -> ${e.mode}${e.nodeId ? ` @ ${e.nodeId}` : ''}]`)
    case 'node_states': return console.log(`\n[node ${e.currentNodeId ?? '-'}] ${JSON.stringify(e.nodeStates)}`)
    case 'roadmap_updated': return console.log('[roadmap updated]')
    case 'turn_end': return console.log(`[end${e.suggestedAction ? ` | suggest: ${e.suggestedAction.label}` : ''}]`)
    case 'error': return console.log(`\n[error ${e.code}] ${e.message}`)
  }
}

async function send(input: TurnInput) {
  try {
    await runTurn({ store, model, modelId: env.llmModel, modes: MODES }, { sessionId, userId, input, emit: show })
  } catch (err) {
    console.log(err instanceof TurnError ? `[${err.code}] ${err.message}` : err)
  }
}

console.log(`mode:repl in ${startMode} mode (${env.llmModel}). /switch <mode>, /next, /retry, idk, /quit`)
async function handle(line: string) {
  if (line === '/next') await send({ type: 'next' })
  else if (line === '/retry') await send({ type: 'retry' })
  else if (line.startsWith('/switch ')) await send({ type: 'switch_mode', targetMode: line.slice(8).trim() as ModeId })
  else if (pending) {
    const p: { toolUseId: string; name: string } = pending
    pending = null
    const answer: AnswerPayload =
      line === 'idk'
        ? { dontKnow: true }
        : p.name === 'ask_check'
          ? { dontKnow: false, values: line.split(',').map((v) => v.trim()), confidence: 70 }
          : { dontKnow: false, text: line, confidence: 70 }
    await send({ type: 'answer', toolUseId: p.toolUseId, answer })
  } else await send({ type: 'text', text: line })
}

const first = process.argv.slice(3).join(' ').trim()
if (first) await handle(first)
rl.setPrompt('\n> ')
rl.prompt()
for (let next = await lines.next(); !next.done; next = await lines.next()) {
  const line = next.value.trim()
  if (line === '/quit') break
  if (line) await handle(line)
  rl.prompt()
}
rl.close()
