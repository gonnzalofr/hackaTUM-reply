/**
 * The session's state and turn machinery (SSE, retry, recovery): everything the view needs, none of the layout.
 * Behaviour is unchanged from the first SessionView; the layout lives in SessionView, Dock and Transcript.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AnswerPayload, ModeId, NodeState, SuggestedAction, TurnInput } from '@shared/core'
import { EffectiveRoadmapSchema, type EffectiveRoadmap } from '@shared/roadmap'
import { ApiError, getSession, streamTurn, transcribeSessionPhoto, type SessionPayload } from '../../lib/api'
import { compressPhoto } from '../../lib/compress-photo'
import { limitMessage } from '../../lib/demo-access'
import {
  acceptPhotoFile,
  afterRead,
  attachPhotos,
  buildPhotoTurnText,
  noteTooLong,
  NOTE_TOO_LONG_MESSAGE,
  PHOTO_BLOCKED_MESSAGE,
  photoToRestore,
  rememberPhoto,
  splitPhotoMessage,
  transcribeErrorMessage,
  type PhotoStore,
  type SentPhoto,
} from './photo'
import {
  appendUser,
  canContinueOf,
  applyEvent,
  dismissPending,
  dismissPendingQuestions,
  dropLastUser,
  dropTrailingAssistant,
  failureNotice,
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
  /** The payload POST /api/sessions already returned: the session starts loaded from it and the first GET is skipped. */
  initial?: SessionPayload
  focusNodeId?: string | null
  onNodeStates?: (currentNodeId: string | null, nodeStates: Record<string, NodeState>) => void
  onRoadmap?: (roadmap: EffectiveRoadmap) => void
  /** A message with a photo started its turn (the photo is read first, so this comes later than the click): a picked concept is used up. */
  onPhotoSent?: () => void
}

/** Sent photos by session, kept for this page so a transcript re-read from the server shows them again (capped, see rememberPhoto). */
const sentPhotos = new Map<string, PhotoStore>()
const photosOf = (sessionId: string): PhotoStore => {
  let m = sentPhotos.get(sessionId)
  if (!m) sentPhotos.set(sessionId, (m = []))
  return m
}

export function useSession({ sessionId, initial, focusNodeId, onNodeStates, onRoadmap, onPhotoSent }: UseSessionArgs) {
  // Seeded from `initial` (the roadmap of it reaches SessionView through its own `data`); otherwise filled by the first GET.
  const [items, setItems] = useState<Item[]>(() => (initial ? attachPhotos(fromPublicMessages(initial.messages), photosOf(sessionId)) : []))
  const [loaded, setLoaded] = useState(initial !== undefined)
  const [mode, setMode] = useState<ModeId | null>(initial?.session.mode ?? null)
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(initial?.session.currentNodeId ?? null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<TurnError | null>(null)
  const [suggestion, setSuggestion] = useState<SuggestedAction | null>(null)
  /** The last turn used up its model calls: offer one more turn (decision A3). */
  const [canContinue, setCanContinue] = useState(initial !== undefined && canContinueOf(initial))
  const [draft, setDraft] = useState('')
  /** How long the latest turn took, shown as "Worked for N sec" under the reply it produced. */
  const [worked, setWorked] = useState<{ itemId: string | null; sec: number } | null>(null)
  /** The photo attached in the composer, not yet sent; `reading` while it is compressed and transcribed. */
  const [photo, setPhotoState] = useState<{ file: File; previewUrl: string } | null>(null)
  const [reading, setReading] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const photoSentRef = useRef<SentPhoto | null>(null)
  const previewRef = useRef<string | null>(null)
  /** Set synchronously, so a closure that awaited (the photo flow) sees the truth and not the render it started in. */
  const busyRef = useRef(false)
  const readingRef = useRef(false)
  const photoAbortRef = useRef<AbortController | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const itemsRef = useRef<Item[]>([])
  useEffect(() => {
    itemsRef.current = items
  })

  const applySession = useCallback((s: SessionPayload) => {
    setItems(attachPhotos(fromPublicMessages(s.messages), photosOf(sessionId)))
    setMode(s.session.mode)
    setCurrentNodeId(s.session.currentNodeId)
    setCanContinue(canContinueOf(s))
    // after a dropped stream or a retry the server's roadmap may carry concepts added meanwhile
    if (s.roadmap) onRoadmap?.(s.roadmap)
    setLoadError(null)
    setLoaded(true)
  }, [onRoadmap, sessionId])

  /** Re-read the server's copy (initial load, retry, and after a retried turn). */
  const load = useCallback(
    () => getSession(sessionId).then(applySession, (e: unknown) => setLoadError(e instanceof Error ? e.message : String(e))),
    [sessionId, applySession],
  )

  // A ref, not a flag the effect flips: StrictMode runs the effect twice and the second run must skip too.
  const seededFor = useRef(initial ? sessionId : null)
  useEffect(() => {
    if (seededFor.current === sessionId) return () => abortRef.current?.abort()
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

  // Leaving the page (or the session) ends a photo that is still being read and frees the thumbnail.
  useEffect(
    () => () => {
      photoAbortRef.current?.abort()
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
      previewRef.current = null
    },
    [sessionId],
  )

  /** Attach (or, with null, remove) the photo; a file that is not an image the app takes is refused inline and keeps the current one. */
  const setPhoto = useCallback((file: File | null) => {
    const refusal = file ? acceptPhotoFile(file) : null
    setPhotoError(refusal)
    if (refusal) return
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = file ? URL.createObjectURL(file) : null
    setPhotoState(file && previewRef.current ? { file, previewUrl: previewRef.current } : null)
  }, [])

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
      if (!persisted && input.type === 'text') {
        const { typed, transcription } = splitPhotoMessage(input.text)
        const file = transcription !== null ? photoToRestore(photoSentRef.current, input.text) : null
        if (file) setPhoto(file) // the photo comes back with the typed text
        setDraft((d) => d || typed)
      }
      if (persisted) photoSentRef.current = null
      setError({ message: failureNotice(input, message, persisted), retryable: persisted, started })
    },
    [sessionId, applySession, setPhoto],
  )

  const send = useCallback(
    async (input: TurnInput) => {
      if (busyRef.current || readingRef.current) return
      busyRef.current = true
      if (!(input.type === 'text' && photoSentRef.current?.text === input.text)) photoSentRef.current = null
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
        busyRef.current = false
        setBusy(false)
      }
    },
    [sessionId, onNodeStates, onRoadmap, load, recover],
  )

  /**
   * Photo flow: compress, transcribe, then ONE ordinary text turn (typed text, marker line, transcription). Any failure
   * stays inline and sends nothing. While it reads, nothing else may start a turn (readingRef); once it has read, a turn
   * that began meanwhile keeps the chip (nothing is sent) and leaving the page ends it silently.
   */
  const sendPhoto = useCallback(
    async (file: File, typed: string, nodeId: string | null | undefined) => {
      if (busyRef.current || readingRef.current) return
      if (noteTooLong(typed)) {
        setPhotoError(NOTE_TOO_LONG_MESSAGE)
        return
      }
      const ctl = new AbortController()
      photoAbortRef.current = ctl
      readingRef.current = true
      setPhotoError(null)
      setReading(true)
      const done = (message: string | null) => {
        readingRef.current = false
        setReading(false)
        if (message) setPhotoError(message)
      }
      let blob: Blob
      try {
        blob = await compressPhoto(file)
      } catch (e) {
        if (ctl.signal.aborted) return done(null)
        return done(e instanceof Error ? e.message : String(e))
      }
      if (ctl.signal.aborted) return done(null)
      let transcription: string
      try {
        transcription = (await transcribeSessionPhoto(sessionId, blob, ctl.signal)).text
      } catch (e) {
        return done(ctl.signal.aborted ? null : transcribeErrorMessage(e))
      }
      const next = afterRead({ aborted: ctl.signal.aborted, turnRunning: busyRef.current })
      if (next !== 'send') return done(next === 'blocked' ? PHOTO_BLOCKED_MESSAGE : null)
      done(null)
      const text = buildPhotoTurnText(typed, transcription)
      const url = URL.createObjectURL(blob)
      rememberPhoto(photosOf(sessionId), text, url, (u) => URL.revokeObjectURL(u))
      photoSentRef.current = { text, file }
      setDraft('')
      setPhoto(null)
      setItems((cur) => appendUser(dismissPendingQuestions(cur), text, url))
      onPhotoSent?.()
      void send(nodeId ? { type: 'text', text, nodeId } : { type: 'text', text })
    },
    [sessionId, send, setPhoto, onPhotoSent],
  )

  const sendText = useCallback(
    (raw?: string, nodeIdIn?: string) => {
      const text = (raw ?? draft).trim()
      if (busyRef.current || readingRef.current) return
      if (photo && raw === undefined) {
        void sendPhoto(photo.file, text, nodeIdIn ?? focusNodeId)
        return
      }
      if (!text) return
      setDraft('')
      setItems((cur) => appendUser(dismissPendingQuestions(cur), text)) // the server abandons an open question when text arrives
      // A concept picked on the roadmap makes the message about it (the server makes it the current concept).
      const nodeId = nodeIdIn ?? focusNodeId
      void send(nodeId ? { type: 'text', text, nodeId } : { type: 'text', text })
    },
    [draft, photo, send, sendPhoto, focusNodeId],
  )

  /** Opens a session that has no tutor reply yet; nothing is shown as a student message. */
  const start = useCallback(() => {
    if (busyRef.current || readingRef.current) return
    void send({ type: 'start' })
  }, [send])

  const answer = useCallback(
    (toolUseId: string, payload: AnswerPayload) => {
      if (busyRef.current || readingRef.current) return // send() would drop it; do not mark the card answered
      setItems((cur) => markAnswered(cur, toolUseId, payload))
      void send({ type: 'answer', toolUseId, answer: payload })
    },
    [send],
  )

  const switchMode = useCallback(
    (targetMode: ModeId, nodeId?: string) => {
      if (busyRef.current || readingRef.current) return
      setItems((cur) => dismissPending(cur))
      void send({ type: 'switch_mode', targetMode, nodeId: nodeId ?? focusNodeId ?? currentNodeId ?? undefined })
    },
    [send, focusNodeId, currentNodeId],
  )

  const retry = useCallback(() => {
    if (busyRef.current || readingRef.current) return
    // Only a stream that began left a partial reply of its own on screen; otherwise the trailing assistant is an earlier, finished one.
    if (error?.started) setItems((cur) => dropTrailingAssistant(cur))
    void send({ type: 'retry' })
  }, [error, send])

  return { items, loaded, mode, currentNodeId, loadError, busy, error, suggestion, canContinue, draft, setDraft, photo, setPhoto, reading, photoError, worked, send, sendText, start, answer, switchMode, retry, load }
}
