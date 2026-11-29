/**
 * /student/knowledge : the student's concepts as a node graph. One neutral dot per concept, one hairline per "builds on", a glow per
 * course; titles appear when you zoom in close. A floating pane shows the note of the concept you open.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Maximize, Minus, Plus, Search, Waypoints } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Hint } from '@/components/ui/tooltip'
import { StatusIcon } from '@/components/ui/status-icon'
import { getLectureRoadmap, listCourseNotes, listCoursesWithLectures } from '../../lib/api'
import { useAsync } from '../../lib/use-async'
import { useUser } from '../../lib/user-state'
import { useShell } from '../student/shell-context'
import { PANE_SPACE } from './camera'
import { createEngine, type Engine } from './engine'
import { buildGraph, courseShortName, nextLectureIds, type KnowledgeGraph } from './graph'
import { NotePane } from './NotePane'

interface Loaded {
  graph: KnowledgeGraph
  nextLectureId: string | null
  /** Courses whose notes could not be fetched: they are left out of the graph and the page says so quietly. */
  failed: string[]
}

/** Courses, the notes of each, and the roadmap of each course's next lecture (for the concepts with no note yet). */
async function load(signal: AbortSignal): Promise<Loaded> {
  const courses = await listCoursesWithLectures(signal)
  const settled = await Promise.allSettled(courses.map((c) => listCourseNotes(c.id, signal)))
  // One course failing must not blank the page; if every course fails, that is an error.
  if (courses.length > 0 && settled.every((r) => r.status === 'rejected')) throw (settled[0] as PromiseRejectedResult).reason
  const failedIds = new Set(courses.filter((_, i) => settled[i]!.status === 'rejected').map((c) => c.id))
  const notes = settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
  const next = nextLectureIds(courses, Date.now()).filter((n) => !failedIds.has(n.courseId))
  // The upcoming dots are a nicety: a roadmap that fails to load never blocks the notes.
  const roadmaps = (
    await Promise.all(
      next.map(async (n) => {
        try {
          return { courseId: n.courseId, roadmap: await getLectureRoadmap(n.lectureId, signal) }
        } catch {
          return null
        }
      }),
    )
  ).filter((r) => r !== null)
  const shown = courses.filter((c) => !failedIds.has(c.id))
  return { graph: buildGraph({ courses: shown, notes, roadmaps }), nextLectureId: next[0]?.lectureId ?? null, failed: courses.filter((c) => failedIds.has(c.id)).map((c) => courseShortName(c.title)) }
}

export function KnowledgePage() {
  const { user } = useUser()
  const { data, error, loading } = useAsync(load, user?.id)
  const hasNotes = !!data?.graph.nodes.some((n) => n.markdown !== null)
  return (
    <div className="relative h-full bg-background">
      {error ? (
        <Calm>
          <p role="alert" className="text-sm text-destructive-foreground">
            Could not load your knowledge: {error}
          </p>
        </Calm>
      ) : loading ? (
        <Later>
          <Calm>
            <p role="status" className="text-sm text-muted-foreground">
              Loading your knowledge…
            </p>
          </Calm>
        </Later>
      ) : data && hasNotes ? (
        <GraphStage graph={data.graph} failed={data.failed} />
      ) : (
        <Calm>
          <Waypoints className="mb-3 size-5 text-text-quaternary" aria-hidden />
          <p className="text-sm text-muted-foreground">Your concepts appear here as you finish them with the tutor.</p>
          {data?.nextLectureId && (
            <Button className="mt-4" render={<Link to={`/student/lecture/${encodeURIComponent(data.nextLectureId)}`} />}>
              Start with your next lecture
            </Button>
          )}
        </Calm>
      )}
    </div>
  )
}

/** A short message in the middle of the page, for the states that have no graph. */
function Calm({ children }: { children: ReactNode }) {
  return <div className="flex h-full flex-col items-center justify-center px-8 pb-16 text-center">{children}</div>
}

/** Children appear after a pause, so a fast load never flashes a loading message. */
function Later({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setOn(true), 350)
    return () => clearTimeout(t)
  }, [])
  return <div className={`h-full transition-opacity duration-250 ease-out ${on ? 'opacity-100' : 'opacity-0'}`}>{children}</div>
}

function GraphStage({ graph, failed }: { graph: KnowledgeGraph; failed: string[] }) {
  const navigate = useNavigate()
  const { collapsed } = useShell()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const probeRef = useRef<HTMLElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const engineRef = useRef<Engine | null>(null)
  const paneRef = useRef<HTMLElement>(null)
  // Set when a concept is opened from the keyboard (search, the list, a relation in the pane): focus then moves to the pane.
  const focusPane = useRef(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [shownId, setShownId] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [cur, setCur] = useState(0)

  const nodes = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph])
  const courses = useMemo(() => new Map(graph.courses.map((c) => [c.id, c])), [graph])

  const select = useCallback((id: string | null) => {
    setSelectedId(id)
    if (id) setShownId(id)
  }, [])

  // A click on the map (a dot or empty space) also ends a search: the list closes and the dimming goes.
  const onCanvas = useCallback(
    (id: string | null) => {
      setQ('')
      setCur(0)
      select(id)
    },
    [select],
  )

  useEffect(() => {
    const engine = createEngine({ canvas: canvasRef.current!, stage: stageRef.current!, probe: probeRef.current!, graph, paneWidth: PANE_SPACE, look: 4, onSelect: onCanvas })
    engineRef.current = engine
    return () => {
      engine.destroy()
      engineRef.current = null
    }
  }, [graph, onCanvas])

  useEffect(() => engineRef.current?.setSelected(selectedId), [selectedId])
  useEffect(() => {
    if (selectedId && focusPane.current) paneRef.current?.focus({ preventScroll: true })
    focusPane.current = false
  }, [selectedId])

  const found = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return []
    return graph.nodes.filter((n) => n.title.toLowerCase().includes(t) || n.aliases.some((a) => a.toLowerCase().includes(t)))
  }, [q, graph])
  useEffect(() => engineRef.current?.setQuery(q.trim() ? new Set(found.map((n) => n.id)) : null), [q, found])

  const open = (id: string) => {
    setQ('')
    setCur(0)
    searchRef.current?.blur()
    focusPane.current = true
    if (id === selectedId) {
      // The same concept again (the map may have been panned away): the state does not change, so fly and focus here.
      engineRef.current?.setSelected(id)
      paneRef.current?.focus({ preventScroll: true })
      focusPane.current = false
    } else select(id)
  }

  /** Close the pane; if focus was inside it, give focus to the search box (the pane goes inert and would drop it on the page). */
  const closePane = useCallback(() => {
    const inside = paneRef.current?.contains(document.activeElement)
    select(null)
    if (inside) searchRef.current?.focus({ preventScroll: true })
  }, [select])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)
      if (e.key === 'Escape') {
        if (q) {
          setQ('')
          searchRef.current?.blur()
        } else closePane()
      } else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [q, closePane])

  return (
    <div ref={stageRef} className="absolute inset-0 overflow-hidden bg-background">
      <canvas ref={canvasRef} role="img" aria-label="Knowledge graph: use Search concepts or the list to open a concept" className="absolute left-0 top-0 touch-none" />
      <i ref={probeRef} aria-hidden className="invisible absolute" />
      <div aria-hidden className="pointer-events-none absolute inset-0 rounded-xl shadow-[inset_0_0_0_1px_var(--hairline)]" />
      {/* The concepts as a list for keyboard and screen-reader use; the canvas itself is a picture. */}
      <ul className="sr-only">
        {graph.nodes.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => {
                focusPane.current = true
                select(n.id)
              }}
            >
              {n.title}
            </button>
          </li>
        ))}
      </ul>

      {/* Collapsed, the shell's "Open sidebar" button sits at the top left: line the pill up with it. */}
      <div className={`absolute z-10 transition-[left,top] duration-250 ease-out ${collapsed ? 'left-12 top-1.5' : 'left-3.5 top-3.5'}`}>
        <div className="flex h-8 w-[230px] items-center gap-2 rounded-full bg-popover px-3 text-muted-foreground shadow-floating focus-within:ring-2 focus-within:ring-ring">
          <Search className="size-3.5 shrink-0" aria-hidden />
          <input
            ref={searchRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setCur(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && found[cur]) open(found[cur]!.id)
              else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                setCur((c) => Math.max(0, Math.min(Math.min(found.length, 6) - 1, c + (e.key === 'ArrowDown' ? 1 : -1))))
              }
            }}
            placeholder="Search concepts"
            aria-label="Search concepts"
            role="combobox"
            aria-expanded={q.trim() !== ''}
            aria-controls="knowledge-results"
            aria-activedescendant={q.trim() && found[cur] ? `knowledge-result-${cur}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent text-sm font-normal text-foreground outline-none placeholder:text-text-quaternary"
          />
        </div>
        {q.trim() && (
          <div id="knowledge-results" role="listbox" aria-label="Matching concepts" className="mt-1.5 flex w-72 flex-col rounded-xl bg-popover p-1 shadow-floating">
            {found.length === 0 ? (
              <p className="px-2 py-1.5 text-sm text-muted-foreground">No concept matches</p>
            ) : (
              found.slice(0, 6).map((n, i) => (
                <div
                  key={n.id}
                  id={`knowledge-result-${i}`}
                  role="option"
                  aria-selected={i === cur}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => open(n.id)}
                  className={`flex h-[30px] cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm font-medium outline-none hover:bg-accent hover:text-foreground ${i === cur ? 'bg-accent text-foreground' : 'text-text-secondary'}`}
                >
                  <StatusIcon state={n.state} />
                  <span className="min-w-0 truncate">{n.title}</span>
                </div>
              ))
            )}
            {found.length > 6 && <p className="px-2 py-1 text-xs text-muted-foreground">+{found.length - 6} more: keep typing to narrow it</p>}
          </div>
        )}
      </div>

      {failed.length > 0 && (
        <p role="status" className="absolute bottom-3.5 left-1/2 z-10 -translate-x-1/2 rounded-full bg-popover px-3 py-1.5 text-xs text-muted-foreground shadow-floating">
          Notes for {failed.join(', ')} could not be loaded.
        </p>
      )}

      <div className="absolute bottom-3.5 left-3.5 z-10 flex flex-col gap-0.5 rounded-xl bg-popover p-1 shadow-floating">
        <Hint label="Zoom in" side="right">
          <Button variant="ghost" size="icon-sm" className="size-7 rounded-lg" aria-label="Zoom in" onClick={() => engineRef.current?.zoomBy(1.5)}>
            <Plus />
          </Button>
        </Hint>
        <Hint label="Zoom out" side="right">
          <Button variant="ghost" size="icon-sm" className="size-7 rounded-lg" aria-label="Zoom out" onClick={() => engineRef.current?.zoomBy(1 / 1.5)}>
            <Minus />
          </Button>
        </Hint>
        <Hint label="Fit to view" side="right">
          <Button variant="ghost" size="icon-sm" className="size-7 rounded-lg" aria-label="Fit to view" onClick={() => engineRef.current?.fit()}>
            <Maximize />
          </Button>
        </Hint>
      </div>

      <NotePane
        node={shownId ? (nodes.get(shownId) ?? null) : null}
        nodes={nodes}
        courses={courses}
        open={selectedId !== null}
        asideRef={paneRef}
        onGo={(id) => {
          focusPane.current = true
          select(id)
        }}
        onClose={closePane}
        onOpenLecture={(id) => navigate(`/student/lecture/${encodeURIComponent(id)}`)}
      />
    </div>
  )
}
