import type { ContentBlockParam, ToolResultBlockParam } from '@anthropic-ai/sdk/resources/messages'
import type { AnswerPayload, ModeId, NodeId, NodeState, Session, SSEEvent, SuggestedAction, User } from '../../../shared/core'
import { comebackRecap, lastActivityAt } from './recap'
import { TurnInputSchema } from '../../../shared/core'
import { buildEffectiveRoadmap, type EffectiveRoadmap } from '../../../shared/roadmap'
import type { AnswerRow, NewAnswer, StoredMessage } from '../../db/ports'
import { planNoteJobs } from '../../knowledge/jobs'
import { ModelQueueFullError } from '../../llm/client'
import { loadPlan } from '../../socratic/authoring/store'
import { conceptNotesForTurn } from '../../knowledge/notes'
import { profileFor } from '../../llm/profiles'
import { routeFromCheckIn } from '../modes/diagnose/routing'
import { deriveNodeStates } from '../shared/roadmap/status'
import { composeSystem } from './compose'
import {
  TurnError,
  type AnswerOutcome,
  type DeriveInput,
  type DerivedState,
  type ModeModule,
  type QuestionPressureDirective,
  type RunTurn,
  type RunTurnArgs,
  type RunTurnDeps,
  type TurnCtx,
} from './contracts'
import { healEncodedArguments } from './heal'
import { repairLatexDeep } from './latex'
import { buildHandoffMarker, switchLabel } from './handoff'
import { acquireSessionLock } from './locks'
import { LoopError, runLoop, type LoopResult } from './loop'
import { CONTINUE_TEXT, NEXT_PROBLEM_TEXT, START_TEXT, toApiMessages } from './transcript'

export { CONTINUE_TEXT, NEXT_PROBLEM_TEXT, START_TEXT }

const RECENT_ANSWERS = 10

const SUGGESTION_LABELS: Partial<Record<ModeId, string>> = {
  socratic: 'Test my understanding with questions',
  visual: 'Show me a visual explanation',
  practice: 'Practise with exam problems',
}

// ---------------------------------------------------------------------------------------------------------------
// Reading the transcript
// ---------------------------------------------------------------------------------------------------------------

interface OpenCall {
  id: string
  name: string
  input: unknown
  /** Index of the assistant row that made the call. */
  row: number
}

/** Tool calls that have no tool_result anywhere in the transcript yet. */
function openCalls(messages: readonly StoredMessage[]): OpenCall[] {
  const answered = new Set<string>()
  for (const row of messages) for (const b of row.content) if (b.type === 'tool_result') answered.add(b.tool_use_id)
  const open: OpenCall[] = []
  messages.forEach((row, index) => {
    if (row.role !== 'assistant') return
    for (const b of row.content) if (b.type === 'tool_use' && !answered.has(b.id)) open.push({ id: b.id, name: b.name, input: b.input, row: index })
  })
  return open
}

const nodeTag = (row: StoredMessage): string | null => {
  for (const b of row.content) {
    const tag = b.type === 'tool_use' ? (b.input as { nodeId?: unknown } | null)?.nodeId : undefined
    if (typeof tag === 'string') return tag
  }
  return null
}

/** How many of the latest assistant messages have stayed on the current node. */
function turnsOnNode(messages: readonly StoredMessage[], current: NodeId | null): number {
  if (!current) return 0
  let count = 0
  for (let i = messages.length - 1; i >= 0; i--) {
    const row = messages[i]!
    if (row.role !== 'assistant') continue
    const tag = nodeTag(row)
    if (tag !== null && tag !== current) break
    count += 1
  }
  return count
}

function describeStateChange(before: DerivedState, after: DerivedState): string | null {
  const lines: string[] = []
  const ids = new Set([...Object.keys(before.nodeStates), ...Object.keys(after.nodeStates)])
  for (const id of ids) {
    const was: NodeState = before.nodeStates[id] ?? 'upcoming'
    const now: NodeState = after.nodeStates[id] ?? 'upcoming'
    if (was !== now) lines.push(`${id}: ${was} -> ${now}`)
  }
  if (before.currentNodeId !== after.currentNodeId) lines.push(`current node: ${before.currentNodeId ?? 'none'} -> ${after.currentNodeId ?? 'none'}`)
  return lines.length > 0 ? lines.join('\n') : null
}

// ---------------------------------------------------------------------------------------------------------------
// One turn
// ---------------------------------------------------------------------------------------------------------------

const PLAN_LOAD_TIMEOUT_MS = 2000

export const runTurn: RunTurn = async (deps, args) => {
  const parsed = TurnInputSchema.safeParse(args.input)
  if (!parsed.success) {
    throw new TurnError('invalid_input', parsed.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; '))
  }
  const found = await deps.store.getSession(args.sessionId)
  if (!found) throw new TurnError('not_found', `session ${args.sessionId} not found`)
  const user = found.userId === args.userId ? await deps.store.getUser(args.userId) : null
  if (!user) throw new TurnError('forbidden', 'this session belongs to another user')

  const release = await acquireSessionLock(deps.store, found.id)
  try {
    await playTurn(deps, args, parsed.data, user, found)
  } finally {
    await release()
  }
}

type Input = ReturnType<typeof TurnInputSchema.parse>

async function playTurn(deps: RunTurnDeps, args: RunTurnArgs, input: Input, user: User, found: Session): Promise<void> {
  const { store, modes } = deps
  const startedAt = Date.now()
  const signal = args.signal ?? new AbortController().signal
  const now = deps.now ?? (() => new Date())
  let session = (await store.getSession(found.id)) ?? found
  const isTeacher = session.kind === 'teacher_roadmap'

  // The professor's approved questions for this lecture live in the file store and are registered when loaded. After a
  // restart that has not happened yet, and grading an open question (onAnswer) and the node states (deriveNodeStates)
  // both read them, so load before either. A failing file store must not stop the session.
  // It also holds the session lock, so a store that never answers is given up on after PLAN_LOAD_TIMEOUT_MS.
  let planTimer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    loadPlan(session.lectureId),
    new Promise<void>((resolve) => (planTimer = setTimeout(() => (console.warn('lesson plan not loaded: timed out'), resolve()), PLAN_LOAD_TIMEOUT_MS))),
  ])
    .catch((err: Error) => console.warn('lesson plan not loaded:', err.message))
    .finally(() => clearTimeout(planTimer))

  const loadAnswers = () => store.listAnswers({ studentId: session.userId, lectureId: session.lectureId })
  const loadEffective = async (derived: DerivedState | null): Promise<EffectiveRoadmap | null> => {
    const base = await store.getRoadmap(session.lectureId, isTeacher ? 'draft' : 'published')
    if (!base) return null
    const overlay = isTeacher ? { addedNodes: [], nodeStates: {} } : await store.getStudentOverlay(user.id, session.lectureId)
    return buildEffectiveRoadmap(
      base,
      { ...overlay, nodeStates: derived?.nodeStates ?? overlay.nodeStates },
      derived?.currentNodeId ?? session.currentNodeId,
    )
  }

  let messages = await store.listMessages(session.id)
  let answers = await loadAnswers()
  let roadmap = await loadEffective(null)
  const makeCtx = (mode: ModeId): TurnCtx => ({ store, user, session, mode, roadmap, signal, now, scratch: new Map() })
  const deriveWith = (mode: ModeModule, msgs: readonly StoredMessage[], ans: readonly AnswerRow[]): DerivedState => {
    const input: DeriveInput = { session, messages: msgs, answers: ans, roadmap }
    return (mode.derive ?? deriveNodeStates)(input)
  }
  const appendRow = (role: 'user' | 'marker', mode: ModeId, content: ContentBlockParam[], uiPayload: Record<string, unknown> | null = null) =>
    store.appendMessage(session.id, { sessionId: session.id, role, mode, modelId: null, content, uiPayload, status: 'ok' })

  const messagesBefore = messages
  const lastAt = lastActivityAt(messagesBefore) // before this turn's input is stored (decision B6)
  const answersBefore = answers
  let mode = modes[session.mode]
  const stateBefore = deriveWith(mode, messagesBefore, answersBefore)

  // --- 1. take the input; everything that can be refused is refused before the first event --------------------------
  const preludeEvents: SSEEvent[] = []
  const afterStart: SSEEvent[] = []
  let answered: AnswerOutcome | null = null
  let focusNote: string | null = null

  switch (input.type) {
    case 'text': {
      await appendRow('user', session.mode, [{ type: 'text', text: input.text }])
      // The student picked a concept on the roadmap: it becomes current and the tutor is told.
      const focused = input.nodeId ? roadmap?.nodes.find((n) => n.id === input.nodeId) : undefined
      if (focused) {
        session = await store.updateSession(session.id, { currentNodeId: focused.id })
        focusNote = `<student_focus>\nThe student picked this concept on the roadmap; their message is about it: ${focused.id} (${focused.title}).\n</student_focus>`
      }
      break
    }
    case 'start': {
      if (messages.some((m) => m.role === 'assistant')) throw new TurnError('invalid_input', 'The session has already started.')
      await appendRow('user', session.mode, [{ type: 'text', text: START_TEXT }])
      break
    }
    case 'next': {
      if (session.mode !== 'practice') throw new TurnError('invalid_input', 'The next problem can only be requested in practice mode.')
      await appendRow('user', session.mode, [{ type: 'text', text: NEXT_PROBLEM_TEXT }])
      break
    }
    case 'continue': {
      const lastLog = (await store.listTurnLogs(session.id)).at(-1)
      if (lastLog?.status !== 'blocked') throw new TurnError('invalid_input', 'There is nothing to continue: the last turn did not run out of steps.')
      await appendRow('user', session.mode, [{ type: 'text', text: CONTINUE_TEXT }])
      break
    }
    case 'retry': {
      // Only a turn that did not finish can be retried: its log says error, or no log was written after its input.
      // A clean turn may end on a stored tool result (a posed problem, a scene before a question), so the last row alone
      // does not tell.
      const last = messages.findLast((m) => m.role !== 'note')
      const lastLog = (await store.listTurnLogs(session.id)).at(-1)
      const unfinished = lastLog?.status === 'error' || (last !== undefined && last.role !== 'assistant' && (!lastLog || lastLog.createdAt < last.createdAt))
      if (!last || last.role === 'assistant' || !unfinished) throw new TurnError('invalid_input', 'There is nothing to retry: the last turn finished.')
      break
    }
    case 'answer': {
      const call = openCalls(messages).find((c) => c.id === input.toolUseId)
      if (!call) throw new TurnError('invalid_input', `No unanswered question has the id "${input.toolUseId}".`)
      const talkedPast = messages.slice(call.row + 1).some((row) => row.role !== 'note' && (row.role === 'assistant' || row.content.some((b) => b.type !== 'tool_result')))
      if (talkedPast) throw new TurnError('invalid_input', 'This question was superseded by later messages and can no longer be answered.')
      const tool = mode.tools(makeCtx(session.mode)).find((t) => t.name === call.name)
      if (!tool?.onAnswer) throw new TurnError('invalid_input', `"${call.name}" is not a question that takes an answer.`)
      // Grade against the same repaired input the card was built from (latex.ts).
      const stored = tool.input.safeParse(repairLatexDeep(healEncodedArguments(call.input, tool.input)))
      if (!stored.success) throw new TurnError('invalid_input', 'The stored question is malformed and cannot be graded.')
      const outcome = tool.onAnswer(stored.data, input.answer, makeCtx(session.mode))
      await store.saveAnswerWithResult(answerRow(session, user, call.id, input.answer, outcome), {
        sessionId: session.id,
        role: 'user',
        mode: session.mode,
        modelId: null,
        content: [{ type: 'tool_result', tool_use_id: call.id, content: outcome.resultText }],
        uiPayload: { [call.id]: { answer: input.answer, ...(outcome.grade ? { grade: outcome.grade } : {}) } },
        status: 'ok',
      })
      if (outcome.grade) afterStart.push({ type: 'answer_graded', toolUseId: call.id, grade: outcome.grade })
      answered = outcome
      break
    }
    case 'switch_mode': {
      const target = input.targetMode
      // diagnose only ever opens a session (decision F1): it is never a switch target.
      if ((!isTeacher && (target === 'teacher-roadmap' || target === 'diagnose')) || (isTeacher && target !== 'teacher-roadmap')) {
        throw new TurnError('forbidden', isTeacher ? 'A roadmap session cannot leave the roadmap mode.' : target === 'diagnose' ? 'The diagnostic round only opens a session; it cannot be switched to.' : 'Students cannot open the roadmap mode.')
      }
      if (target === session.mode) throw new TurnError('invalid_input', `The session is already in ${target} mode.`)
      const from = session.mode
      const open = openCalls(messages)
      if (open.length > 0) {
        const dismissal = { dismissed: true, reason: 'mode_switch' }
        await appendRow(
          'user',
          from,
          open.map((c): ToolResultBlockParam => ({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify({ kind: c.name, ...dismissal }) })),
          Object.fromEntries(open.map((c) => [c.id, dismissal])),
        )
      }
      const nodeId = input.nodeId ?? session.currentNodeId
      session = await store.updateSession(session.id, { mode: target, currentNodeId: nodeId })
      const handoff = buildHandoffMarker({ from, to: target, nodeId, nodeState: nodeId ? (stateBefore.nodeStates[nodeId] ?? null) : null, messages, answers })
      await appendRow('marker', target, [{ type: 'text', text: handoff }], { label: switchLabel(target) })
      preludeEvents.push({ type: 'mode_changed', mode: target, nodeId })
      mode = modes[target]
      break
    }
  }

  messages = await store.listMessages(session.id)
  answers = await loadAnswers()
  const stateAfter = deriveWith(mode, messages, answers)
  roadmap = await loadEffective(stateAfter)

  // --- 2. stream ------------------------------------------------------------------------------------------------
  for (const event of preludeEvents) args.emit(event)
  args.emit({ type: 'turn_start', sessionId: session.id, mode: session.mode })
  for (const event of afterStart) args.emit(event)

  let directive: QuestionPressureDirective | null = null
  let loop: LoopResult | null = null
  let failure: unknown = null
  const ctx = makeCtx(session.mode)

  try {
    const notes: string[] = []
    if (focusNote) notes.push(focusNote)
    const recap = isTeacher ? null : comebackRecap({ now: now(), lastAt, messages, answers, roadmap, currentNodeId: stateAfter.currentNodeId })
    if (recap) notes.push(`<comeback_recap>\n${recap}\n</comeback_recap>`)
    const change = describeStateChange(stateBefore, stateAfter)
    if (change) notes.push(`<state_update>\n${change}\n</state_update>`)
    for (const block of (await mode.context?.(ctx)) ?? []) notes.push(`<${block.id}>\n${block.text}\n</${block.id}>`)
    // The student's earlier concept notes: sent on the first turn, and again only when the block's text changed.
    const conceptNotes = await conceptNotesForTurn({ store, session, roadmap, messages })
    if (conceptNotes) notes.push(conceptNotes)
    if (mode.evaluatePressure && roadmap) {
      directive = mode.evaluatePressure({
        sessionId: session.id,
        studentId: session.userId,
        lectureId: session.lectureId,
        mode: session.mode,
        currentNodeId: stateAfter.currentNodeId,
        recentAnswers: answers.slice(-RECENT_ANSWERS),
        turnsOnCurrentNode: turnsOnNode(messages, stateAfter.currentNodeId),
        roadmap,
      })
      if (directive) notes.push(`<tutor_directive level="${directive.level}">\n${directive.instruction}\n</tutor_directive>`)
    }

    // The turn's notes are stored where they are first sent (a hidden `note` row, a mid-conversation system message
    // for the model) so the transcript stays append-only and replayed reasoning stays valid (decision A2).
    if (notes.length > 0) {
      await store.appendMessage(session.id, {
        sessionId: session.id, role: 'note', mode: session.mode, modelId: null, content: [{ type: 'text', text: notes.join('\n\n') }], uiPayload: null, status: 'ok',
      })
      messages = await store.listMessages(session.id)
    }

    const modelId = deps.modelId
    loop = await runLoop({
      model: deps.model,
      modelId,
      system: composeSystem(mode),
      maxTokens: profileFor(modelId).maxTokens,
      messages: toApiMessages(messages),
      tools: mode.tools(ctx),
      mode: session.mode,
      ctx,
      priority: args.priority,
      emit: args.emit,
      async persistAssistant(content, uiPayload, status) {
        const row = await store.appendMessage(session.id, { sessionId: session.id, role: 'assistant', mode: session.mode, modelId, content, uiPayload, status })
        return row.id
      },
      async persistResults(content, uiPayload) {
        await appendRow('user', session.mode, content, uiPayload)
      },
      async reloadRoadmap() {
        ctx.roadmap = await loadEffective(stateAfter)
        if (ctx.roadmap) args.emit({ type: 'roadmap_updated', roadmap: ctx.roadmap })
      },
    })
  } catch (error) {
    failure = error
    if (error instanceof LoopError) loop = error.partial
  }

  // --- 3. close the turn ----------------------------------------------------------------------------------------
  const usage = loop?.usage
  const writeLog = (status: 'ok' | 'error' | 'blocked', conceptId: NodeId | null) =>
    store.appendTurnLog({
      sessionId: session.id,
      userId: session.userId,
      mode: session.mode,
      conceptId,
      modelId: deps.modelId,
      toolCalls: loop?.toolCalls ?? [],
      toolErrors: loop?.toolErrors ?? [],
      guardBlocks: loop?.guardBlocks ?? [],
      visualIds: loop?.visualIds ?? [],
      pressure: directive ? { ...directive } : null,
      inputTokens: (usage?.inputTokens ?? 0) + (usage?.cacheWriteTokens ?? 0),
      cachedTokens: usage?.cacheReadTokens ?? 0,
      outputTokens: usage?.outputTokens ?? 0,
      latencyMs: Date.now() - startedAt,
      status,
    })

  if (failure !== null || loop === null) {
    await writeLog('error', stateAfter.currentNodeId)
    const fromModel = failure instanceof LoopError && failure.fromModel
    // A full model queue mid-turn (a later call of the tool loop) is `busy`, not a model failure: retryable at once.
    const cause = failure instanceof LoopError ? failure.cause : failure
    const busy = cause instanceof ModelQueueFullError
    args.emit({
      type: 'error',
      code: busy ? 'busy' : fromModel ? 'model_error' : 'internal',
      message: busy ? cause.message : fromModel ? 'The tutor could not get a reply from the model. Try again.' : 'The turn failed. Try again.',
      retryable: true,
    })
    return
  }

  const finalMessages = await store.listMessages(session.id)
  const finalAnswers = await loadAnswers()
  const finalState = deriveWith(mode, finalMessages, finalAnswers)
  const currentNodeId = finalState.currentNodeId ?? session.currentNodeId
  if (!isTeacher) {
    const overlay = await store.getStudentOverlay(user.id, session.lectureId)
    await store.saveStudentOverlay(user.id, session.lectureId, { ...overlay, nodeStates: finalState.nodeStates })
  }
  if (currentNodeId !== session.currentNodeId) session = await store.updateSession(session.id, { currentNodeId })
  await writeLog(loop.stop === 'max_iterations' ? 'blocked' : 'ok', currentNodeId)

  args.emit({ type: 'node_states', currentNodeId, nodeStates: finalState.nodeStates })
  // One suggestion at a time: code pressure first; when the tutor showed its own mode card this turn
  // (finish_diagnosis or suggest_mode), the built-in pill stays away (decision F2).
  const tutorCard = loop.toolCalls.some((c) => c.ok && (c.name === 'suggest_mode' || c.name === 'finish_diagnosis'))
  const suggestedAction =
    tutorCard && !directive?.suggestModeSwitch ? undefined : (suggest(session, directive, answered, currentNodeId) ?? diagnosisSuggestion(session, finalMessages, ctx.roadmap ?? roadmap))
  args.emit({
    type: 'turn_end',
    messageId: loop.lastAssistantId ?? finalMessages.findLast((m) => m.role !== 'note')?.id ?? '',
    ...(suggestedAction ? { suggestedAction } : {}),
    ...(loop.stop === 'max_iterations' ? { canContinue: true as const } : {}),
  })

  // Concept notes are written after the response has gone out, by a separate call that nothing waits for.
  if (deps.extractNotes && !isTeacher) {
    try {
      const jobs = await planNoteJobs({ store, session, roadmap: ctx.roadmap ?? roadmap, stateBefore, stateAfter: finalState, messages: finalMessages, answers: finalAnswers })
      for (const job of jobs) deps.extractNotes(job).catch((error: unknown) => console.warn(`note extractor failed for ${job.slug}: ${error instanceof Error ? error.message : String(error)}`))
    } catch (error) {
      console.warn(`note extraction was not planned: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}

function answerRow(session: Session, user: User, toolUseId: string, answer: AnswerPayload, outcome: AnswerOutcome): NewAnswer {
  return {
    sessionId: session.id,
    studentId: user.id,
    lectureId: session.lectureId,
    nodeId: outcome.nodeId,
    toolUseId,
    mode: session.mode,
    questionKind: outcome.questionKind,
    correct: outcome.correct,
    confidence: answer.dontKnow ? null : answer.confidence,
    dontKnow: answer.dontKnow,
    studentText: outcome.studentText ?? null,
    meta: {
      ...(answer.thinking ? { thinking: answer.thinking } : {}),
      ...('thinkingWhileReading' in answer && answer.thinkingWhileReading ? { thinkingWhileReading: answer.thinkingWhileReading } : {}),
      ...('values' in answer ? { selected: answer.values } : {}),
      ...outcome.meta,
    },
  }
}

/** A button offering the student another mode: what the pressure policy asks for, else Socratic after a right check. */
/** In diagnose after the round ended, every turn offers the suggested start again until the student picks a mode. */
function diagnosisSuggestion(session: Session, messages: readonly StoredMessage[], roadmap: { nodes: ReadonlyArray<{ id: NodeId; title: string }> } | null | undefined): SuggestedAction | undefined {
  if (session.mode !== 'diagnose') return undefined
  const ok = new Set(messages.flatMap((r) => r.content.flatMap((b) => (b.type === 'tool_result' && !b.is_error ? [b.tool_use_id] : []))))
  for (const r of [...messages].reverse()) {
    for (const b of r.role === 'assistant' ? r.content : []) {
      if (b.type !== 'tool_use' || b.name !== 'finish_diagnosis' || !ok.has(b.id)) continue
      return routeFromCheckIn(roadmap?.nodes ?? [], b.input as Parameters<typeof routeFromCheckIn>[1])
    }
  }
  return undefined
}

function suggest(session: Session, directive: QuestionPressureDirective | null, answered: AnswerOutcome | null, currentNodeId: NodeId | null): SuggestedAction | undefined {
  if (session.kind !== 'student') return undefined
  const target = directive?.suggestModeSwitch ?? (session.mode === 'visual' && answered?.correct === true ? 'socratic' : undefined)
  if (!target || target === session.mode || !SUGGESTION_LABELS[target]) return undefined
  const nodeId = directive?.suggestModeSwitch ? currentNodeId : (answered?.nodeId ?? currentNodeId)
  return { label: SUGGESTION_LABELS[target]!, switchTo: target, ...(nodeId ? { nodeId } : {}) }
}
