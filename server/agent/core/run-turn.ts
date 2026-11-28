/**
 * `runTurn`: one learner turn, end to end. Derived from LearnHarness `src/server/chat-handler.ts`: per-session lock
 * (409), write-ahead persistence of the input BEFORE the model runs (so a crash never loses what the learner sent),
 * and the pending-question rules (an answer becomes the real tool_result; any other input dismisses it). Replaced:
 * the `fs` store by the `DataStore` port and `hasProbeDone` by the explicit `session.mode`.
 *
 * Order: validate (TurnError, before the first emit) -> lock -> persist input -> derive state -> emit -> loop -> persist
 * -> derive again -> node_states + turn_end -> turn_logs -> unlock (always, in `finally`).
 */
import type { ContentBlockParam, ToolResultBlockParam } from '@anthropic-ai/sdk/resources/messages'
import type { AnswerPayload, ModeId, NodeId, NodeState, Session, SuggestedAction, SSEEvent, User } from '../../../shared/core'
import { TurnInputSchema } from '../../../shared/core'
import { buildEffectiveRoadmap, type EffectiveRoadmap } from '../../../shared/roadmap'
import type { DataStore, MessageStatus, NewMessage, StoredMessage } from '../../db/ports'
import { ModelQueueFullError } from '../../llm/client'
import { profileFor } from '../../llm/profiles'
import { deriveNodeStates } from '../shared/roadmap/status'
import { composeSystem } from './compose'
import { TurnError, type AnswerOutcome, type DerivedState, type ModeModule, type QuestionPressureDirective, type RunTurn, type ToolDef, type TurnCtx } from './contracts'
import { buildHandoffMarker, switchLabel } from './handoff'
import { acquireSessionLock } from './locks'
import { runLoop, type LoopResult } from './loop'
import { toApiMessages } from './transcript'

/** LearnHarness `NEXT_PROBLEM_TEXT` (contracts/chat.ts:263). */
export const NEXT_PROBLEM_TEXT =
  "[NEXT PROBLEM] The learner's explicit go-ahead: pose the next problem now per the selection rules, or wrap the session in text if the arc is complete."

const RECENT_ANSWERS = 10

interface Pending {
  /** Index of the assistant message holding the tool_use. */
  index: number
  toolUseId: string
  name: string
  input: unknown
}

/** The newest assistant tool_use with no tool_result after it, or null. */
function pendingToolUse(messages: readonly StoredMessage[], toolUseId?: string): Pending | null {
  const answered = new Set<string>()
  for (const m of messages) for (const b of m.content) if (b.type === 'tool_result') answered.add(b.tool_use_id)
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!
    if (m.role !== 'assistant') continue
    for (const b of [...m.content].reverse()) {
      if (b.type === 'tool_use' && !answered.has(b.id) && (toolUseId === undefined || b.id === toolUseId)) {
        return { index: i, toolUseId: b.id, name: b.name, input: b.input }
      }
    }
  }
  return null
}

function turnsOnNode(messages: readonly StoredMessage[], nodeId: NodeId | null): number {
  if (!nodeId) return 0
  let turns = 0
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!
    if (m.role !== 'assistant') continue
    const tagged = m.content.flatMap((b) => (b.type === 'tool_use' && typeof (b.input as { nodeId?: unknown } | null)?.nodeId === 'string' ? [(b.input as { nodeId: string }).nodeId] : []))
    if (tagged.length > 0 && !tagged.includes(nodeId)) break
    turns++
  }
  return turns
}

function describeStateChange(before: DerivedState, after: DerivedState): string | null {
  const lines: string[] = []
  if (before.currentNodeId !== after.currentNodeId) lines.push(`current node: ${after.currentNodeId ?? 'none'}`)
  for (const [id, state] of Object.entries(after.nodeStates)) {
    const prev = before.nodeStates[id] ?? 'upcoming'
    if (prev !== state) lines.push(`${id}: ${prev} -> ${state}`)
  }
  return lines.length > 0 ? lines.join('\n') : null
}

function withStates(roadmap: EffectiveRoadmap | null, derived: DerivedState): EffectiveRoadmap | null {
  if (!roadmap) return null
  return {
    ...roadmap,
    currentNodeId: derived.currentNodeId,
    nodes: roadmap.nodes.map((n) => ({ ...n, state: (derived.nodeStates[n.id] as NodeState | undefined) ?? 'upcoming' })),
  }
}

async function loadRoadmap(store: DataStore, session: Session): Promise<EffectiveRoadmap | null> {
  if (session.kind === 'teacher_roadmap') {
    // The teacher edits the draft; before the first draft (or after a publish with no later edit) show the published one.
    const base = (await store.getRoadmap(session.lectureId, 'draft')) ?? (await store.getRoadmap(session.lectureId, 'published'))
    return base ? buildEffectiveRoadmap(base, null, null) : null
  }
  const base = await store.getRoadmap(session.lectureId, 'published')
  if (!base) return null
  return buildEffectiveRoadmap(base, await store.getStudentOverlay(session.userId, session.lectureId), session.currentNodeId)
}

export const runTurn: RunTurn = async (deps, args) => {
  const { store, model, modelId, modes } = deps
  const now = deps.now ?? (() => new Date())
  const started = Date.now()

  const parsed = TurnInputSchema.safeParse(args.input)
  if (!parsed.success) throw new TurnError('invalid_input', parsed.error.issues.map((i) => i.message).join('; '))
  const input = parsed.data
  const found = await store.getSession(args.sessionId)
  if (!found) throw new TurnError('not_found', `session ${args.sessionId} not found`)
  const user: User | null = found.userId === args.userId ? await store.getUser(args.userId) : null
  if (!user) throw new TurnError('forbidden', 'this session belongs to another user')

  const release = await acquireSessionLock(store, found.id)
  try {
    let session = (await store.getSession(found.id)) ?? found
    let messages = await store.listMessages(session.id)
    let answers = await store.listAnswers({ studentId: session.userId, lectureId: session.lectureId, sessionId: session.id })
    let roadmap = await loadRoadmap(store, session)
    const signal = args.signal ?? new AbortController().signal
    const makeCtx = (mode: ModeId): TurnCtx => ({ store, user, session, mode, roadmap, signal, now, scratch: new Map() })
    const deriveFor = (m: ModeModule): DerivedState => (m.derive ?? deriveNodeStates)({ session, messages, answers, roadmap })

    let activeMode = modes[session.mode]
    const before = deriveFor(activeMode)

    const write = async (m: Omit<NewMessage, 'sessionId'>): Promise<StoredMessage> => {
      const row = await store.appendMessage(session.id, { ...m, sessionId: session.id })
      messages = [...messages, row]
      return row
    }
    const userRow = (content: ContentBlockParam[], uiPayload: Record<string, unknown> | null = null) =>
      write({ role: 'user', mode: session.mode, modelId: null, content, uiPayload, status: 'ok' })

    // --- 1. validate + write-ahead persist the input (all TurnErrors are thrown here, before the first emit) -----------
    let modeChangedTo: { mode: ModeId; nodeId: NodeId | null } | null = null
    let graded: { toolUseId: string; outcome: AnswerOutcome; answer: AnswerPayload } | null = null

    if (input.type === 'text') {
      await userRow([{ type: 'text', text: input.text }])
    } else if (input.type === 'next') {
      if (session.mode !== 'practice') throw new TurnError('invalid_input', 'next is only valid in practice mode')
      await userRow([{ type: 'text', text: NEXT_PROBLEM_TEXT }])
    } else if (input.type === 'retry') {
      const last = messages[messages.length - 1]
      if (!last) throw new TurnError('invalid_input', 'nothing to retry')
      if (last.role === 'assistant') {
        if (last.status === 'ok') throw new TurnError('invalid_input', 'nothing to retry: the last turn completed')
        // A partial/failed assistant message is emptied so the retry does not end the transcript on assistant text.
        const emptied = await store.updateMessage(last.id, { content: [], status: 'error' })
        messages = messages.map((m) => (m.id === emptied.id ? emptied : m))
      }
    } else if (input.type === 'answer') {
      const pending = pendingToolUse(messages, input.toolUseId)
      if (!pending) throw new TurnError('invalid_input', `no pending question with id ${input.toolUseId}`)
      // A question is answerable only while it is the last thing said: anything the learner typed after it supersedes it.
      if (!messages.slice(pending.index + 1).every((m) => m.role === 'user' && m.content.every((c) => c.type === 'tool_result'))) {
        throw new TurnError('invalid_input', `question ${input.toolUseId} was superseded by a later message`)
      }
      const tool: ToolDef | undefined = activeMode.tools(makeCtx(session.mode)).find((t) => t.name === pending.name)
      if (!tool?.onAnswer) throw new TurnError('invalid_input', `tool ${pending.name} does not take answers`)
      const outcome = tool.onAnswer(pending.input, input.answer, makeCtx(session.mode))
      const a = input.answer
      const resultBlock: ToolResultBlockParam = { type: 'tool_result', tool_use_id: pending.toolUseId, content: outcome.resultText }
      const saved = await store.saveAnswerWithResult(
        {
          sessionId: session.id,
          studentId: session.userId,
          lectureId: session.lectureId,
          nodeId: outcome.nodeId,
          toolUseId: pending.toolUseId,
          mode: session.mode,
          questionKind: outcome.questionKind,
          correct: outcome.correct,
          confidence: a.dontKnow ? null : a.confidence,
          dontKnow: a.dontKnow,
          studentText: outcome.studentText ?? ('text' in a ? a.text : null),
          meta: {
            ...outcome.meta,
            ...(a.thinking ? { thinking: a.thinking } : {}),
            ...('thinkingWhileReading' in a && a.thinkingWhileReading ? { thinkingWhileReading: a.thinkingWhileReading } : {}),
            ...('values' in a ? { selected: a.values } : {}),
          },
        },
        {
          sessionId: session.id,
          role: 'user',
          mode: session.mode,
          modelId: null,
          content: [resultBlock],
          // What the UI needs to redraw the answered card after a reload; the grade is revealed only now.
          uiPayload: { [pending.toolUseId]: { answer: a, ...(outcome.grade ? { grade: outcome.grade } : {}) } },
          status: 'ok',
        },
      )
      messages = [...messages, saved.message]
      answers = [...answers, saved.answer]
      graded = { toolUseId: pending.toolUseId, outcome, answer: a }
    } else {
      // switch_mode: dismiss any pending question, persist the new mode, write the handoff marker (plan section 4).
      if (session.kind !== 'student') throw new TurnError('forbidden', 'a teacher roadmap session cannot leave teacher-roadmap mode')
      if (input.targetMode === 'teacher-roadmap') throw new TurnError('forbidden', 'a student session cannot switch to teacher-roadmap mode')
      if (input.targetMode === session.mode) throw new TurnError('invalid_input', `already in ${session.mode} mode`)
      const nodeId = input.nodeId ?? session.currentNodeId
      const pending = pendingToolUse(messages)
      if (pending) {
        const dismissed = { dismissed: true, reason: 'mode_switch' }
        await userRow([{ type: 'tool_result', tool_use_id: pending.toolUseId, content: JSON.stringify({ kind: pending.name, ...dismissed }) }], {
          [pending.toolUseId]: dismissed,
        })
      }
      const fromMode = session.mode
      session = await store.updateSession(session.id, { mode: input.targetMode, currentNodeId: nodeId })
      roadmap = await loadRoadmap(store, session)
      activeMode = modes[session.mode]
      const handoffState = (nodeId ? (deriveFor(modes[fromMode]).nodeStates[nodeId] as NodeState | undefined) : undefined) ?? null
      await write({
        role: 'marker',
        mode: session.mode,
        modelId: null,
        content: [{ type: 'text', text: buildHandoffMarker({ from: fromMode, to: session.mode, nodeId, nodeState: handoffState, messages, answers }) }],
        // The handoff text is a model prompt; the browser only ever gets this label (also after a reload).
        uiPayload: { label: switchLabel(session.mode) },
        status: 'ok',
      })
      modeChangedTo = { mode: session.mode, nodeId }
    }

    // --- 2. derive state, pressure, tail ---------------------------------------------------------------------------
    const system = composeSystem(activeMode)
    const ctx = makeCtx(session.mode)
    const afterInput = deriveFor(activeMode)
    roadmap = withStates(roadmap, afterInput)
    ctx.roadmap = roadmap
    const tail: string[] = []
    const change = describeStateChange(before, afterInput)
    if (change) tail.push(`<state_update>\n${change}\n</state_update>`)
    for (const block of (await activeMode.context?.(ctx)) ?? []) tail.push(`<${block.id}>\n${block.text}\n</${block.id}>`)
    let pressure: QuestionPressureDirective | null = null
    if (activeMode.evaluatePressure && roadmap) {
      pressure = activeMode.evaluatePressure({
        sessionId: session.id,
        studentId: session.userId,
        lectureId: session.lectureId,
        mode: session.mode,
        currentNodeId: afterInput.currentNodeId,
        recentAnswers: answers.slice(-RECENT_ANSWERS),
        turnsOnCurrentNode: turnsOnNode(messages, afterInput.currentNodeId),
        roadmap,
      })
      if (pressure) tail.push(`<tutor_directive level="${pressure.level}">\n${pressure.instruction}\n</tutor_directive>`)
    }

    // --- 3. stream ------------------------------------------------------------------------------------------------
    const emit = (event: SSEEvent) => args.emit(event)
    // mode_changed first: the browser draws the divider, then the assistant item that `turn_start` opens below it.
    if (modeChangedTo) emit({ type: 'mode_changed', mode: modeChangedTo.mode, nodeId: modeChangedTo.nodeId })
    emit({ type: 'turn_start', sessionId: session.id, mode: session.mode })
    if (graded?.outcome.grade) emit({ type: 'answer_graded', toolUseId: graded.toolUseId, grade: graded.outcome.grade })

    let loop: LoopResult | null = null
    let failure: { code: string; message: string } | null = null
    let lastMessageId: string | null = null
    try {
      loop = await runLoop({
        model,
        modelId,
        system,
        maxTokens: profileFor(modelId).maxTokens,
        messages: toApiMessages(messages),
        tools: activeMode.tools(ctx),
        mode: session.mode,
        tail,
        ctx,
        priority: args.priority,
        proseGuard: input.type === 'text' || input.type === 'answer',
        emit,
        persistAssistant: async (content, uiPayload, status: MessageStatus) => {
          const row = await write({ role: 'assistant', mode: session.mode, modelId, content, uiPayload, status })
          lastMessageId = row.id
          return row.id
        },
        reloadRoadmap: async () => {
          const reloaded = await loadRoadmap(store, session)
          roadmap = withStates(reloaded, deriveFor(activeMode))
          ctx.roadmap = roadmap
          if (roadmap) emit({ type: 'roadmap_updated', roadmap })
        },
        persistResults: async (content, uiPayload) => {
          await userRow(content, uiPayload)
        },
      })
    } catch (err) {
      // A full model queue mid-turn (a later iteration of the tool loop) is `busy`, not a model failure: retryable at once.
      const code = signal.aborted ? 'aborted' : err instanceof ModelQueueFullError ? 'busy' : 'model_error'
      failure = { code, message: err instanceof Error ? err.message : String(err) }
    }

    // --- 4. end of turn: state cache, node_states, turn_end ------------------------------------------------------------
    const finalState = deriveFor(activeMode)
    if (finalState.currentNodeId !== session.currentNodeId) session = await store.updateSession(session.id, { currentNodeId: finalState.currentNodeId })
    if (session.kind === 'student' && roadmap) {
      const overlay = await store.getStudentOverlay(session.userId, session.lectureId)
      if (JSON.stringify(overlay.nodeStates) !== JSON.stringify(finalState.nodeStates)) {
        await store.saveStudentOverlay(session.userId, session.lectureId, { ...overlay, nodeStates: finalState.nodeStates })
      }
    }
    if (failure) {
      emit({ type: 'error', code: failure.code, message: failure.message, retryable: true })
    } else {
      emit({ type: 'node_states', currentNodeId: finalState.currentNodeId, nodeStates: finalState.nodeStates })
      let suggestedAction: SuggestedAction | undefined
      const pillNode = finalState.currentNodeId ?? graded?.outcome.nodeId ?? null
      if (pressure?.suggestModeSwitch) {
        suggestedAction = { label: `Switch to ${pressure.suggestModeSwitch}`, switchTo: pressure.suggestModeSwitch, ...(pillNode ? { nodeId: pillNode } : {}) }
      } else if (session.mode === 'visual' && graded?.outcome.correct === true) {
        // Plan section 4: a visual check answered correctly offers the Socratic follow-up as a pill (never automatic).
        suggestedAction = { label: 'Test me in Socratic', switchTo: 'socratic', ...(pillNode ? { nodeId: pillNode } : {}) }
      }
      emit({ type: 'turn_end', messageId: loop?.lastAssistantId ?? lastMessageId ?? messages[messages.length - 1]!.id, ...(suggestedAction ? { suggestedAction } : {}) })
    }

    // --- 5. telemetry ----------------------------------------------------------------------------------------------
    try {
      await store.appendTurnLog({
        sessionId: session.id,
        userId: session.userId,
        mode: session.mode,
        conceptId: session.currentNodeId,
        modelId,
        toolCalls: loop?.toolCalls ?? [],
        toolErrors: loop?.toolErrors ?? [],
        guardBlocks: loop?.guardBlocks ?? [],
        visualIds: loop?.visualIds ?? [],
        pressure: pressure ? { level: pressure.level, instruction: pressure.instruction, ...(pressure.suggestModeSwitch ? { suggestModeSwitch: pressure.suggestModeSwitch } : {}), ...(pressure.meta ? { meta: pressure.meta } : {}) } : null,
        inputTokens: (loop?.usage.inputTokens ?? 0) + (loop?.usage.cacheWriteTokens ?? 0),
        cachedTokens: loop?.usage.cacheReadTokens ?? 0,
        outputTokens: loop?.usage.outputTokens ?? 0,
        latencyMs: Date.now() - started,
        status: failure ? 'error' : loop?.stop === 'max_iterations' ? 'blocked' : 'ok',
      })
    } catch (err) {
      console.error('turn_logs write failed:', err)
    }
  } finally {
    await release()
  }
}
