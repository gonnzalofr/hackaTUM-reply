/**
 * `pnpm mode:repl <mode>`: a terminal REPL over `runTurn` against live Bedrock, on whatever
 * server/agent/modes/index.ts registers. Memory store unless DATABASE_URL is set (then the seeded Postgres store).
 *   plain line        -> text turn (or the answer, when a question card is pending)
 *   /switch <mode>    -> learner-driven mode switch (handoff marker + opening turn)
 *   /next             -> practice "next problem"      /retry -> retry the last failed turn
 *   idk               -> "I do not know" on a pending question      /quit
 * A pending ask_check takes comma-separated option values, an ask_socratic takes free text; confidence is fixed at 70.
 */
import readline from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { MODE_IDS, type AnswerPayload, type ModeId, type SSEEvent, type TurnInput } from '../shared/core'
import type { Roadmap } from '../shared/roadmap'
import { runTurn } from '../server/agent/core/run-turn'
import { TurnError } from '../server/agent/core/contracts'
import { MODES } from '../server/agent/modes'
import { getStore } from '../server/db'
import { createMemoryStore } from '../server/db/memory-store'
import type { DataStore } from '../server/db/ports'
import { env } from '../server/env'
import { createModelClient } from '../server/llm/profiles'

const startMode = (process.argv[2] ?? 'visual') as ModeId
if (!MODE_IDS.includes(startMode)) {
  console.error(`usage: pnpm mode:repl <${MODE_IDS.join('|')}>`)
  process.exit(1)
}

const demoRoadmap: Roadmap = {
  lectureId: 'lec-repl',
  status: 'published',
  version: 1,
  updatedAt: new Date().toISOString(),
  nodes: [
    { id: 'functions-and-graphs', title: 'Functions and graphs', summary: 'Reading a function as a picture.', isKey: false },
    { id: 'secant-to-tangent', title: 'From secant to tangent', summary: 'The slope between two points becomes the slope at one point.', isKey: true },
  ],
  edges: [{ from: 'functions-and-graphs', to: 'secant-to-tangent' }],
}

async function setup(): Promise<{ store: DataStore; sessionId: string; userId: string }> {
  if (env.databaseUrl) {
    const store = getStore()
    const user = (await store.listUsers()).find((u) => u.role === 'student')
    const course = user ? (await store.listCourses(user.id))[0] : undefined
    const lecture = course ? (await store.listLectures(course.id))[0] : undefined
    if (!user || !lecture) throw new Error('DATABASE_URL set but no seeded student/lecture: run pnpm db:seed')
    const session = await store.getOrCreateSession({ userId: user.id, lectureId: lecture.id, kind: startMode === 'teacher-roadmap' ? 'teacher_roadmap' : 'student', mode: startMode })
    return { store, sessionId: session.id, userId: user.id }
  }
  const store = createMemoryStore({
    users: [{ id: 'student-repl', role: 'student', name: 'REPL student', profile: {} }],
    courses: [{ id: 'course-repl', teacherId: 'teacher-repl', title: 'Pre-calculus', subjectType: 'math', createdAt: new Date().toISOString() }],
    lectures: [{ id: 'lec-repl', courseId: 'course-repl', title: 'Lecture 1', scheduledAt: null, orderIndex: 1, meta: {} }],
    roadmaps: [demoRoadmap],
  })
  const session = await store.getOrCreateSession({ userId: 'student-repl', lectureId: 'lec-repl', kind: startMode === 'teacher-roadmap' ? 'teacher_roadmap' : 'student', mode: startMode })
  return { store, sessionId: session.id, userId: 'student-repl' }
}

const { store, sessionId, userId } = await setup()
const model = createModelClient({ provider: env.llmProvider, model: env.llmModel, region: env.awsRegion, concurrency: env.bedrockConcurrency })
const rl = readline.createInterface({ input: stdin, output: stdout })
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
while (true) {
  const line = (await rl.question('\n> ')).trim()
  if (!line) continue
  if (line === '/quit') break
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
rl.close()
