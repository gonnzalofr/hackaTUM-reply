/**
 * The session's state and turn machinery (SSE, retry, recovery): everything the view needs, none of the layout.
 * Behaviour is unchanged from the first SessionView; the layout lives in SessionView, Dock and Transcript.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AnswerPayload, ModeId, NodeState, SuggestedAction, TurnInput } from '@shared/core'
import { EffectiveRoadmapSchema, type EffectiveRoadmap } from '@shared/roadmap'
import { ApiError, getSession, streamTurn, type SessionPayload } from '../../lib/api'
import { limitMessage } from '../../lib/demo-access'
import {
  appendUser,
  canContinueOf,
  applyEvent,
  dismissPending,
  dismissPendingQuestions,
  dropLastUser,
  dropTrailingAssistant,
  fromPublicMessages,
  inputPersisted,
  markAnswered,
  type Item,
} from './transcript'

export interface TurnError {
  message: string
  /** Offer Retry: the server has what it needs to re-run the turn (the stream began, or it stored the input). */
  retryable: boolean
  /** The stream began, so the trailing assistant item on screen is this turn's partial reply. */
  started: boolean
}

export interface UseSessionArgs {
  sessionId: string
  focusNodeId?: string | null
  onNodeStates?: (currentNodeId: string | null, nodeStates: Record<string, NodeState>) => void
  onRoadmap?: (roadmap: EffectiveRoadmap) => void
}

export function useSession({ sessionId, focusNodeId, onNodeStates, onRoadmap }: UseSessionArgs) {
  const [items, setItems] = useState<Item[]>([])
  const [loaded, setLoaded] = useState(false)
  const [mode, setMode] = useState<ModeId | null>(null)
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<TurnError | null>(null)
  const [suggestion, setSuggestion] = useState<SuggestedAction | null>(null)
  /** The last turn used up its model calls: offer one more turn (decision A3). */
  const [canContinue, setCanContinue] = useState(false)
  const [draft, setDraft] = useState('')
  /** How long the latest turn took, shown as "Worked for N sec" under the reply it produced. */
  const [worked, setWorked] = useState<{ itemId: string | null; sec: number } | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const itemsRef = useRef<Item[]>([])
  useEffect(() => {
    itemsRef.current = items
  })

  const applySession = useCallback((s: SessionPayload) => {
    setItems(fromPublicMessages(s.messages))
    setMode(s.session.mode)
    setCurrentNodeId(s.session.currentNodeId)
    setCanContinue(canContinueOf(s))
    // after a dropped stream or a retry the server's roadmap may carry concepts added meanwhile
    if (s.roadmap) onRoadmap?.(s.roadmap)
    setLoadError(null)
    setLoaded(true)
  }, [onRoadmap])

  /** Re-read the server's copy (initial load, retry, and after a retried turn). */
  const load = useCallback(
    () => getSession(sessionId).then(applySession, (e: unknown) => setLoadError(e instanceof Error ? e.message : String(e))),
    [sessionId, applySession],
  )

  useEffect(() => {
    const ctl = new AbortController()
    getSession(sessionId, ctl.signal).then(
      (s) => {
        if (!ctl.signal.aborted) applySession(s)
      },
      (e: unknown) => {
        if (!ctl.signal.aborted) setLoadError(e instanceof Error ? e.message : String(e))
      },
    )
    return () => {
      ctl.abort()
      abortRef.current?.abort()
    }
  }, [sessionId, applySession])

  /**
   * A turn failed or its connection dropped. The server is the truth (it no longer aborts a turn when the client
   * leaves, so it may have finished): re-read the session, then offer Retry only when the server can re-run the turn.
   * A request that never reached the server keeps what the learner typed and asks them to resend.
   */
  const recover = useCallback(
    async (input: TurnInput, started: boolean, message: string) => {
      const s = await getSession(sessionId).catch(() => null)
      let persisted = started
      if (s) {
        applySession(s)
        persisted = started || inputPersisted(input, s.session, fromPublicMessages(s.messages))
      } else if (!started && input.type === 'text') {
        setItems((cur) => dropLastUser(cur, input.text))
      }
      if (!persisted && input.type === 'text') setDraft((d) => d || input.text)
      setError({ message: persisted ? message : `${message} Your message was not sent: send it again.`, retryable: persisted, started })
    },
    [sessionId, applySession],
  )

  const send = useCallback(
    async (input: TurnInput) => {
      if (busy) return
      setBusy(true)
      setError(null)
      setSuggestion(null)
      setCanContinue(false)
      setWorked(null)
      const t0 = Date.now()
      const ctl = new AbortController()
      abortRef.current = ctl
      let started = false
      let ended = false
      let failure: string | null = null
      try {
        await streamTurn(
          sessionId,
          input,
          (ev) => {
            setItems((cur) => applyEvent(cur, ev))
            if (ev.type === 'turn_start') started = true
            if (ev.type === 'turn_start' || ev.type === 'mode_changed') setMode(ev.mode)
            else if (ev.type === 'node_states') {
              setCurrentNodeId(ev.currentNodeId)
              onNodeStates?.(ev.currentNodeId, ev.nodeStates)
            } else if (ev.type === 'roadmap_updated') {
              const rm = EffectiveRoadmapSchema.safeParse(ev.roadmap)
              if (rm.success) {
                setCurrentNodeId(rm.data.currentNodeId)
                onRoadmap?.(rm.data)
              }
            } else if (ev.type === 'turn_end') {
              ended = true
              setSuggestion(ev.suggestedAction ?? null)
              setCanContinue(ev.canContinue === true)
              const last = itemsRef.current[itemsRef.current.length - 1]
              setWorked({ itemId: last?.id ?? null, sec: Math.max(1, Math.round((Date.now() - t0) / 1000)) })
            } else if (ev.type === 'error') {
              ended = true
              failure = ev.message
            }
          },
          ctl.signal,
        )
        if (failure !== null) await recover(input, started, failure)
        else if (!ended && !ctl.signal.aborted) await recover(input, started, 'The connection closed before the reply finished.')
        else if (ended && input.type === 'retry') await load()
      } catch (e) {
        if (ctl.signal.aborted) return
        if (input.type === 'retry' && e instanceof ApiError && e.status === 400) {
          await load() // nothing left to retry: the turn finished on the server after the connection dropped
          return
        }
        const message =
          e instanceof ApiError && e.status === 409
            ? 'Another reply is still running in this session. Try again in a moment.'
            : e instanceof ApiError && limitMessage(e) !== null
              ? limitMessage(e)!
              : e instanceof Error
                ? e.message
                : String(e)
        await recover(input, started, message)
      } finally {
        setBusy(false)
      }
    },
    [busy, sessionId, onNodeStates, onRoadmap, load, recover],
  )

  const sendText = useCallback(
    (raw?: string, nodeIdIn?: string) => {
      const text = (raw ?? draft).trim()
      if (!text || busy) return
      setDraft('')
      setItems((cur) => appendUser(dismissPendingQuestions(cur), text)) // the server abandons an open question when text arrives
      // A concept picked on the roadmap makes the message about it (the server makes it the current concept).
      const nodeId = nodeIdIn ?? focusNodeId
      void send(nodeId ? { type: 'text', text, nodeId } : { type: 'text', text })
    },
    [draft, busy, send, focusNodeId],
  )

  /** Opens a session that has no tutor reply yet; nothing is shown as a student message. */
  const start = useCallback(() => {
    if (busy) return
    void send({ type: 'start' })
  }, [busy, send])

  const answer = useCallback(
    (toolUseId: string, payload: AnswerPayload) => {
      if (busy) return // send() would drop it; do not mark the card answered
      setItems((cur) => markAnswered(cur, toolUseId, payload))
      void send({ type: 'answer', toolUseId, answer: payload })
    },
    [busy, send],
  )

  const switchMode = useCallback(
    (targetMode: ModeId, nodeId?: string) => {
      if (busy) return
      setItems((cur) => dismissPending(cur))
      void send({ type: 'switch_mode', targetMode, nodeId: nodeId ?? focusNodeId ?? currentNodeId ?? undefined })
    },
    [busy, send, focusNodeId, currentNodeId],
  )

  const retry = useCallback(() => {
    // Only a stream that began left a partial reply of its own on screen; otherwise the trailing assistant is an earlier, finished one.
    if (error?.started) setItems((cur) => dropTrailingAssistant(cur))
    void send({ type: 'retry' })
  }, [error, send])

  return { items, loaded, mode, currentNodeId, loadError, busy, error, suggestion, canContinue, draft, setDraft, worked, send, sendText, start, answer, switchMode, retry, load }
}
