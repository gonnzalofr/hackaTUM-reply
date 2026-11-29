/**
 * The lecture session screen: a thin top bar (title, where you are, Visual | Socratic, the roadmap), the transcript,
 * and the bottom dock. The roadmap is a floating panel over the conversation's right side (owner, 2026-11-29 08:40; it was a persistent column): live, so it
 * follows the tutor, and hideable, a choice remembered per browser. Below the `md` breakpoint there is no room for a
 * column, so the same map opens from the top bar as a popover. The server-facing machinery is in useSession.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Map as MapIcon, PanelRight } from 'lucide-react'
import { modeGroupOf, type ModeGroup, type ModeId, type NodeState } from '@shared/core'
import { EffectiveRoadmapSchema, type EffectiveRoadmap } from '@shared/roadmap'
import { Button } from '@/components/ui/button'
import { Popover, PopoverPopup, PopoverTrigger } from '@/components/ui/popover'
import { ProgressPie } from '@/components/ui/status-icon'
import { Segmented } from '@/components/ui/segmented'
import { cn } from '@/lib/utils'
import type { SessionPayload } from '../../lib/api'
import { RoadmapPanelBody } from '../student/RoadmapView'
import { readyCount } from '../student/roadmap-utils'
import { useRoadmapColumn } from '../student/roadmap-column'
import { useShell } from '../student/shell-context'
import { Dock } from './Dock'
import { dockState, explainOffer, pendingSocraticNode, whereTag } from './dock'
import { NotStarted } from './NotStarted'
import { Transcript } from './Transcript'
import { useSession } from './useSession'

export function SessionView({ data, lectureTitle, lectureGoal = null }: { data: SessionPayload; lectureTitle: string; lectureGoal?: string | null }) {
  const sessionId = data.session.id
  const { collapsed, setChrome } = useShell()
  const [columnShown, setColumnShown] = useRoadmapColumn()
  const [focused, setFocused] = useState<string | null>(null)
  // Live roadmap: the server's full roadmap on `roadmap_updated`, with `node_states` patched over it.
  const [live, setLive] = useState<EffectiveRoadmap | null>(null)
  const [patch, setPatch] = useState<{ currentNodeId: string | null; nodeStates: Record<string, NodeState> } | null>(null)
  const [startedHere, setStartedHere] = useState(false)

  const onNodeStates = useCallback((currentNodeId: string | null, nodeStates: Record<string, NodeState>) => setPatch({ currentNodeId, nodeStates }), [])
  const onRoadmap = useCallback((rm: EffectiveRoadmap) => {
    setLive(rm)
    setPatch(null) // the new roadmap already carries current states
  }, [])
  const base = live ?? data.roadmap ?? null
  const roadmap: EffectiveRoadmap | null = useMemo(
    () => (base && patch ? { ...base, currentNodeId: patch.currentNodeId, nodes: base.nodes.map((n) => ({ ...n, state: patch.nodeStates[n.id] ?? n.state })) } : base),
    [base, patch],
  )

  // Dev only: push a roadmap or node-state update through the same path as the stream's `roadmap_updated` / `node_states`.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __vitruvian?: unknown }
    w.__vitruvian = { roadmapUpdated: (rm: unknown) => { const r = EffectiveRoadmapSchema.safeParse(rm); if (r.success) onRoadmap(r.data); return r.success }, nodeStates: onNodeStates }
    return () => { delete w.__vitruvian }
  }, [onRoadmap, onNodeStates])

  // a concept picked on the roadmap is used up when a message with a photo starts its turn (the photo is read first)
  const s = useSession({ sessionId, initial: data, focusNodeId: focused, onNodeStates, onRoadmap, onPhotoSent: () => setFocused(null) })
  // a mode switch from the bar or the sidebar uses up a picked concept
  const switchTo = (m: ModeId) => {
    s.switchMode(m)
    setFocused(null)
  }
  const { items, mode, busy } = s
  /** While a reply runs or a photo is being read, nothing else may start a turn. */
  const locked = busy || s.reading
  const group = mode ? modeGroupOf(mode) : null
  // a Start that failed before anything came back counts as not started: the Start screen comes back (derived, no effect)
  const startFailed = startedHere && s.error !== null && !busy && items.length === 0
  const notStarted = s.loaded && mode === 'diagnose' && items.length === 0 && !busy && (!startedHere || startFailed)
  const dock = dockState(items, mode)

  // --- sidebar chrome (Prepare / Practice entries) ---
  const lastPrepare = useRef<ModeId>('visual')
  useEffect(() => {
    if (mode === 'visual' || mode === 'socratic') lastPrepare.current = mode
  }, [mode])
  const practiceDone = useMemo(() => items.reduce((n, it) => n + it.blocks.filter((b) => b.kind === 'tool_card' && b.name === 'conclude_problem').length, 0), [items])
  const go = useRef<(g: ModeGroup) => void>(() => {})
  useEffect(() => {
    go.current = (g) => {
      if (locked || !mode) return
      if (g === 'practice' && mode !== 'practice') switchTo('practice')
      else if (g === 'prepare' && group !== 'prepare') switchTo(lastPrepare.current)
    }
  })
  const started = items.length > 0 || (startedHere && !startFailed) || busy
  const ready = readyCount(roadmap)
  useEffect(() => {
    if (!s.loaded) return
    setChrome({ lectureId: data.session.lectureId, mode, started, practiceDone, ready, onGroup: (g) => go.current(g) })
  }, [s.loaded, data.session.lectureId, mode, started, practiceDone, ready.done, ready.total, setChrome]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => setChrome(null), [setChrome])

  // --- scrolling: stick to the bottom while the reply streams, unless the student scrolled up ---
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickRef = useRef(true)
  useEffect(() => {
    const el = scrollRef.current
    if (el && stickRef.current) el.scrollTop = el.scrollHeight
  }, [items, busy, s.error, s.suggestion, s.canContinue, dock.kind])
  useEffect(() => {
    if (busy) stickRef.current = true
  }, [busy])
  // Math, fonts and labs size themselves after the first paint: keep following the bottom while the student has not scrolled away.
  useEffect(() => {
    const el = scrollRef.current
    const inner = el?.firstElementChild
    if (!el || !inner) return
    const ro = new ResizeObserver(() => {
      if (stickRef.current) el.scrollTop = el.scrollHeight
    })
    ro.observe(inner)
    return () => ro.disconnect()
  }, [s.loaded, notStarted, s.loadError])

  const conceptTitle = useCallback((id: string) => roadmap?.nodes.find((n) => n.id === id)?.title, [roadmap])

  if (s.loadError) {
    return (
      <div role="alert" className="flex h-full items-center justify-center gap-3 text-sm text-destructive-foreground">
        Could not load the session: {s.loadError}
        <Button size="sm" onClick={() => void s.load()}>
          Retry
        </Button>
      </div>
    )
  }
  if (!s.loaded) return <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Opening your session…</div>

  if (notStarted) {
    return <NotStarted title={lectureTitle} goal={lectureGoal} roadmap={roadmap} error={startFailed ? (s.error?.message ?? null) : null} onStart={() => {
      setStartedHere(true)
      if (s.error?.retryable) s.retry()
      else s.start()
    }} />
  }

  const pick = (id: string | null) => setFocused((cur) => (cur === id ? null : id))
  const studyNode = (m: ModeId, nodeId: string) => {
    if (locked) return
    // the server refuses a switch to the mode the session is already in: then it is a message about that concept
    if (m === mode) s.sendText('Let us work on this concept.', nodeId)
    else s.switchMode(m, nodeId)
    setFocused(null)
  }
  const popoverCount = ready.total > 0 ? ready.done / ready.total : 0

  return (
    <div className="@container relative flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* top bar */}
        <header className={cn('flex h-11 shrink-0 items-center gap-3 border-b border-border pr-3 transition-[padding] duration-250 ease-out', collapsed ? 'pl-12' : 'pl-4')}>
          <h1 className="min-w-0 truncate text-sm font-medium text-foreground">{lectureTitle}</h1>
          <span className="hidden shrink-0 text-xs font-medium text-muted-foreground sm:inline">{whereTag(mode)}</span>
          <div className="ml-auto flex items-center gap-2">
            {group === 'prepare' && mode !== 'diagnose' && (
              <Segmented
                layoutId="prepare-mode"
                aria-label="Prepare mode"
                value={mode ?? 'visual'}
                onValueChange={(v) => !locked && v !== mode && switchTo(v as ModeId)}
                items={[
                  { value: 'visual', label: 'Visual' },
                  { value: 'socratic', label: 'Socratic' },
                ]}
              />
            )}
            {roadmap && (
              <>
                {/* from md up: the column's toggle */}
                <Button variant="secondary" shape="pill" size="sm" aria-pressed={columnShown} onClick={() => setColumnShown(!columnShown)} className="hidden md:inline-flex">
                  <PanelRight /> {columnShown ? 'Hide roadmap' : 'Show roadmap'}
                </Button>
                {/* below md there is no room for the column: the same map in a popover */}
                <Popover>
                  <PopoverTrigger render={<Button variant="secondary" shape="pill" size="sm" className="md:hidden" />}>
                    <MapIcon /> Roadmap
                    <ProgressPie value={popoverCount} className="text-state-introduced" />
                  </PopoverTrigger>
                  <PopoverPopup align="end" className="w-[380px]">
                    <RoadmapPanelBody roadmap={roadmap} selectedId={focused} onSelect={pick} onStudy={mode === 'diagnose' ? undefined : studyNode} disabled={locked} zoomable className="max-h-[70vh] w-full" />
                  </PopoverPopup>
                </Popover>
              </>
            )}
          </div>
        </header>

        {/* the conversation and, from md up, the floating roadmap right beside it: the two are centred together as a pair */}
        <div className="flex min-h-0 flex-1 justify-center gap-6 md:px-4">
        <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', columnShown && roadmap && 'md:max-w-[52rem]')}>
        {/* transcript */}
        <div
          ref={scrollRef}
          onScroll={(e) => {
            const el = e.currentTarget
            stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
          }}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <Transcript
            items={items}
            busy={busy}
            locked={locked}
            mode={mode}
            worked={s.worked}
            canContinue={s.canContinue}
            suggestion={s.suggestion}
            error={s.error}
            onAnswer={s.answer}
            onSwitchMode={(m, nodeId) => {
              s.switchMode(m, nodeId)
              setFocused(null)
            }}
            onContinue={() => void s.send({ type: 'continue' })}
            onRetry={s.retry}
          />
          {mode === 'practice' && items.length === 0 && !busy && <p className="mx-auto max-w-[52rem] px-6 text-sm text-muted-foreground">Practice problems come from your teacher's past exams. Press Next problem to begin.</p>}
        </div>

        {/* dock */}
        <div className="relative shrink-0 px-4 pb-4">
          <div className="pointer-events-none absolute inset-x-0 -top-6 h-6 bg-gradient-to-t from-card to-transparent" />
          <div className="relative mx-auto w-full max-w-[46rem]">
            <Dock
              state={dock}
              busy={busy}
              draft={s.draft}
              onDraft={s.setDraft}
              photo={s.photo}
              onPhoto={s.setPhoto}
              reading={s.reading}
              photoError={s.photoError}
              onSend={(t, nodeId) => {
                // a picked concept applies to the next message only; with a photo, onPhotoSent clears it once the turn starts
                const goes = !locked && !(t === undefined && s.photo !== null) && (t ?? s.draft).trim().length > 0
                s.sendText(t, nodeId)
                if (goes) setFocused(null)
              }}
              onAnswer={s.answer}
              onNext={() => !locked && void s.send({ type: 'next' })}
              explain={explainOffer(items, pendingSocraticNode(dock))}
              conceptTitle={conceptTitle}
            />
          </div>
        </div>
        </div>
        {/* the floating roadmap, next to the chat (below md it is the popover in the header) */}
        {columnShown && roadmap && (
          <aside aria-label="Roadmap" className="mt-4 mb-4 hidden max-h-[calc(100%-2rem)] w-[360px] shrink-0 self-start overflow-y-auto rounded-xl bg-card p-4 shadow-floating surface-ring md:block">
            <RoadmapPanelBody roadmap={roadmap} selectedId={focused} onSelect={pick} onStudy={mode === 'diagnose' ? undefined : studyNode} disabled={locked} />
          </aside>
        )}
        </div>
      </div>
    </div>
  )
}
