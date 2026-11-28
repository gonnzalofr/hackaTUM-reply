/**
 * The tutoring session: scrollable transcript (streamed Markdown + KaTeX, cards through the frozen ToolCard
 * registry), a three-dot thinking indicator, the Visual | Socratic | Practice switcher (learner-driven, never
 * automatic), the "Test me in ..." pill from `turn_end.suggestedAction`, and retry on a failed turn.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { MAX_INPUT_CHARS, type AnswerPayload, type ModeId, type NodeState, type SuggestedAction, type TurnInput } from '@shared/core'
import { EffectiveRoadmapSchema, type EffectiveRoadmap } from '@shared/roadmap'
import { Markdown } from '../../components/Markdown'
import { ApiError, getSession, streamTurn, type SessionPayload } from '../../lib/api'
import { limitMessage } from '../../lib/demo-access'
import { ToolCard } from './ToolCardRegistry'
import {
  appendUser,
  applyEvent,
  dismissPending,
  dropLastUser,
  dropTrailingAssistant,
  fromPublicMessages,
  hasActiveProblem,
  hasPendingCard,
  inputPersisted,
  markAnswered,
  MODE_LABEL,
  type Item,
} from './transcript'

const STUDENT_MODES: ModeId[] = ['visual', 'socratic', 'practice']

interface TurnError {
  message: string
  /** Offer Retry: the server has what it needs to re-run the turn (the stream began, or it stored the input). */
  retryable: boolean
  /** The stream began, so the trailing assistant item on screen is this turn's partial reply. */
  started: boolean
}

export interface SessionViewProps {
  sessionId: string
  /** Node the learner focused in the roadmap panel; sent with a mode switch. */
  focusNodeId?: string | null
  /** Fired on every `node_states` event so the roadmap panel stays in sync. */
  onNodeStates?: (currentNodeId: string | null, nodeStates: Record<string, NodeState>) => void
  /** Fired on `roadmap_updated` (a remedial node was added mid-turn) with the full new roadmap. */
  onRoadmap?: (roadmap: EffectiveRoadmap) => void
}

export function SessionView({ sessionId, focusNodeId, onNodeStates, onRoadmap }: SessionViewProps) {
  const [items, setItems] = useState<Item[]>([])
  const [mode, setMode] = useState<ModeId | null>(null)
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<TurnError | null>(null)
  const [suggestion, setSuggestion] = useState<SuggestedAction | null>(null)
  /** The last turn used up its model calls: offer one more turn (decision A3). */
  const [canContinue, setCanContinue] = useState(false)
  const [draft, setDraft] = useState('')
  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickRef = useRef(true)

  const applySession = useCallback((s: SessionPayload) => {
    setItems(fromPublicMessages(s.messages))
    setMode(s.session.mode)
    setCurrentNodeId(s.session.currentNodeId)
    setLoadError(null)
  }, [])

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

  useEffect(() => {
    const el = scrollRef.current
    if (el && stickRef.current) el.scrollTop = el.scrollHeight
  }, [items, busy, error, suggestion, canContinue])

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
      stickRef.current = true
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

  const sendText = (e: FormEvent) => {
    e.preventDefault()
    const text = draft.trim()
    if (!text || busy) return
    setDraft('')
    setItems((cur) => appendUser(cur, text))
    void send({ type: 'text', text })
  }

  const answer = (toolUseId: string, payload: AnswerPayload) => {
    setItems((cur) => markAnswered(cur, toolUseId, payload))
    void send({ type: 'answer', toolUseId, answer: payload })
  }

  const switchMode = (targetMode: ModeId, nodeId?: string) => {
    setItems((cur) => dismissPending(cur))
    void send({ type: 'switch_mode', targetMode, nodeId: nodeId ?? focusNodeId ?? currentNodeId ?? undefined })
  }

  const retry = () => {
    // Only a stream that began left a partial reply of its own on screen; otherwise the trailing assistant is an earlier, finished one.
    if (error?.started) setItems((cur) => dropTrailingAssistant(cur))
    void send({ type: 'retry' })
  }

  const last = items[items.length - 1]
  const lastBlock = last?.blocks[last.blocks.length - 1]
  const thinking = busy && (!last || last.role !== 'assistant' || !lastBlock || lastBlock.kind === 'tool_card')
  const pending = hasPendingCard(items)
  const activeProblem = hasActiveProblem(items)

  if (loadError) {
    return (
      <div role="alert" className="p-4 text-sm text-destructive-foreground">
        Could not load the session: {loadError}{' '}
        <button type="button" className="underline" onClick={() => void load()}>
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {mode && mode !== 'teacher-roadmap' && (
        <div className="flex items-center gap-1 border-b border-border bg-card px-3 py-2" role="tablist" aria-label="Mode">
          {mode === 'diagnose' && <span className="mr-2 rounded-md bg-accent px-3 py-1 text-sm font-medium text-foreground">{MODE_LABEL.diagnose}</span>}
          {STUDENT_MODES.map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              disabled={busy || mode === m}
              onClick={() => switchMode(m)}
              className={`rounded-md px-3 py-1 text-sm font-medium ${mode === m ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-accent disabled:opacity-50'}`}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
      )}

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget
          stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
        }}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-background p-4"
      >
        {items.length === 0 && !busy && (
          <p className="text-center text-sm text-muted-foreground">
            {mode === 'diagnose' ? 'A quick check-in first: a few questions to see what you already know. Say hello to start.' : 'Say hello to start.'}
          </p>
        )}
        {items.map((it) => (
          <ItemView key={it.id} item={it} onAnswer={answer} onSwitchMode={busy ? undefined : switchMode} activeMode={mode ?? undefined} />
        ))}
        {thinking && <ThinkingDots />}
        {canContinue && !busy && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => void send({ type: 'continue' })}
              className="rounded-full border border-border bg-card px-4 py-1.5 text-sm font-medium text-foreground hover:bg-accent"
            >
              Continue
            </button>
          </div>
        )}
        {suggestion && !busy && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => switchMode(suggestion.switchTo, suggestion.nodeId)}
              className="rounded-full border border-blue/40 bg-blue/10 px-4 py-1.5 text-sm font-medium text-info-foreground hover:bg-blue/15"
            >
              {suggestion.label}
            </button>
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-md border border-red/30 bg-red/10 p-3 text-sm text-destructive-foreground">
            <span>{error.message}</span>
            {error.retryable && (
              <button type="button" onClick={retry} disabled={busy} className="shrink-0 rounded-md bg-red px-3 py-1 text-background disabled:opacity-50">
                Retry
              </button>
            )}
          </div>
        )}
      </div>

      <form onSubmit={sendText} className="flex items-end gap-2 border-t border-border bg-card p-3">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }
          }}
          rows={1}
          maxLength={MAX_INPUT_CHARS}
          disabled={busy || pending}
          placeholder={pending ? 'Answer the question above to continue' : 'Ask or reply…'}
          aria-label="Message"
          className="max-h-32 min-h-9 flex-1 resize-none rounded-md border border-line-strong px-3 py-1.5 text-sm disabled:bg-accent"
        />
        {mode === 'practice' && (
          <button type="button" disabled={busy || pending || activeProblem} onClick={() => void send({ type: 'next' })} className="rounded-md border border-line-strong px-3 py-1.5 text-sm disabled:opacity-50">
            Next problem
          </button>
        )}
        <button type="submit" disabled={busy || pending || !draft.trim()} className="rounded-md bg-foreground px-4 py-1.5 text-sm font-medium text-background disabled:opacity-40">
          Send
        </button>
      </form>
    </div>
  )
}

function ItemView({
  item,
  onAnswer,
  onSwitchMode,
  activeMode,
}: {
  item: Item
  onAnswer: (toolUseId: string, a: AnswerPayload) => void
  onSwitchMode?: (mode: ModeId, nodeId?: string) => void
  activeMode?: ModeId
}) {
  if (item.role === 'marker') {
    return (
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-accent" />
        <span>{item.blocks.map((b) => (b.kind === 'marker' ? b.text : '')).join(' ')}</span>
        <span className="h-px flex-1 bg-accent" />
      </div>
    )
  }
  if (item.role === 'user') {
    const text = item.blocks.map((b) => (b.kind === 'text' ? b.text : '')).join('')
    if (!text) return null
    return (
      <div className="flex justify-end">
        <p className="max-w-[80%] whitespace-pre-wrap rounded-2xl bg-foreground px-4 py-2 text-sm text-background">{text}</p>
      </div>
    )
  }
  return (
    <div className="max-w-[92%] space-y-3 text-sm text-foreground">
      {item.blocks.map((b, i) => {
        if (b.kind === 'text') return <Markdown key={i}>{b.text}</Markdown>
        if (b.kind === 'marker') return <p key={i} className="text-xs text-muted-foreground">{b.text}</p>
        return (
          <ToolCard
            key={b.toolUseId}
            toolUseId={b.toolUseId}
            name={b.name}
            ui={b.ui}
            state={b.state}
            answer={b.answer}
            grade={b.grade}
            onAnswer={(a) => onAnswer(b.toolUseId, a)}
            onSwitchMode={onSwitchMode}
            activeMode={activeMode}
          />
        )
      })}
    </div>
  )
}

function ThinkingDots() {
  return (
    <div role="status" aria-label="The tutor is thinking" className="flex gap-1 px-1 py-2">
      {[0, 150, 300].map((d) => (
        <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${d}ms` }} />
      ))}
    </div>
  )
}
