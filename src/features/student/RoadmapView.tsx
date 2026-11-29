/**
 * The roadmap as the student sees it: the concept map, and what a click on a concept offers. Used by the persistent
 * column beside the conversation and by the popover that stands in for it on a narrow screen.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Eye, Info, MessageCircleQuestion, Minus, Plus } from 'lucide-react'
import type { ModeId } from '@shared/core'
import type { EffectiveRoadmap } from '@shared/roadmap'
import { Markdown } from '@/components/Markdown'
import { RoadmapGraph } from '@/components/roadmap/RoadmapGraph'
import { newConceptIds, noticeText, stateWord } from '@/components/roadmap/reveal'
import { Button } from '@/components/ui/button'
import { StatusIcon } from '@/components/ui/status-icon'
import { Hint } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { toGraph } from './graph-data'
import { readyCount } from './roadmap-utils'

export type StudyAction = (mode: ModeId, nodeId: string) => void

export function RoadmapMap({
  roadmap,
  selectedId,
  onSelect,
  currentId,
  className,
  explain = true,
  maxHeight,
}: {
  roadmap: EffectiveRoadmap
  selectedId?: string | null
  onSelect?: (id: string) => void
  /** Overrides the highlighted concept. */
  currentId?: string | null
  className?: string
  /** One line under the map saying what "Key idea" means; the roadmap column says it in its own header and turns this off. */
  explain?: boolean
  /** The most height the map may take, in px; it is scaled to fit. */
  maxHeight?: number
}) {
  const g = toGraph(roadmap)
  return (
    <>
      <RoadmapGraph nodes={g.nodes} edges={g.edges} currentId={(currentId === undefined ? roadmap.currentNodeId : currentId) ?? undefined} selectedId={selectedId ?? undefined} onSelect={onSelect} maxHeight={maxHeight} className={className} />
      {explain && g.nodes.some((n) => n.key) && <p className="mt-3 text-center text-xs text-muted-foreground">{KEY_IDEA_HELP}</p>}
    </>
  )
}

const KEY_IDEA_HELP = "Key ideas are the ones your teacher marked."

/** The selected concept: its summary, why it was added, and one click to study it in Visual or Socratic. */
export function RoadmapDetail({ roadmap, nodeId, onStudy, disabled }: { roadmap: EffectiveRoadmap; nodeId: string; onStudy?: StudyAction; disabled?: boolean }) {
  const n = roadmap.nodes.find((x) => x.id === nodeId)
  if (!n) return null
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3">
      <div className="flex items-center gap-2">
        <StatusIcon state={n.state} label={stateWord(n.state)} />
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{n.title}</p>
        <span className="shrink-0 text-xs text-muted-foreground">{stateWord(n.state)}</span>
      </div>
      {n.isKey && <p className="text-xs text-muted-foreground">Key idea: your teacher marked it.</p>}
      {n.origin === 'student' && n.reason && <Markdown className="text-xs text-info-foreground">{`Added for you: ${n.reason}`}</Markdown>}
      {n.summary && <Markdown className="text-xs leading-relaxed text-muted-foreground">{n.summary}</Markdown>}
      {onStudy && (
        <div className="flex gap-1.5">
          <Button size="xs" disabled={disabled} onClick={() => onStudy('visual', n.id)}>
            <Eye /> Visual
          </Button>
          <Button size="xs" disabled={disabled} onClick={() => onStudy('socratic', n.id)}>
            <MessageCircleQuestion /> Socratic
          </Button>
        </div>
      )}
    </div>
  )
}

/** Map with zoom (the map is wider than its container when zoomed; scroll to pan) and the selected concept's detail. */
export function RoadmapPanelBody({
  roadmap,
  selectedId,
  onSelect,
  onStudy,
  disabled,
  zoomable,
  className,
}: {
  roadmap: EffectiveRoadmap
  selectedId: string | null
  onSelect: (id: string) => void
  onStudy?: StudyAction
  disabled?: boolean
  zoomable?: boolean
  className?: string
}) {
  const [zoom, setZoom] = useState(1)
  const { done, total } = readyCount(roadmap)
  const notice = useRoadmapNotice(roadmap)
  const hasKey = roadmap.nodes.some((n) => n.isKey)
  const rootRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const room = useMapRoom(rootRef, boxRef)
  return (
    <div ref={rootRef} className={cn('flex min-h-0 flex-col gap-3', className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">Roadmap</p>
          {hasKey && <p className="text-xs text-muted-foreground">{KEY_IDEA_HELP}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="text-xs text-muted-foreground">
            {done} of {total} understood
          </span>
          {zoomable && (
            <>
              <Hint label="Zoom out">
                <Button variant="ghost" size="icon-sm" aria-label="Zoom out" disabled={zoom <= 0.6} onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}>
                  <Minus />
                </Button>
              </Hint>
              <Hint label="Zoom in">
                <Button variant="ghost" size="icon-sm" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom((z) => Math.min(2, +(z + 0.2).toFixed(1)))}>
                  <Plus />
                </Button>
              </Hint>
            </>
          )}
        </div>
      </div>
      <div role="status" aria-live="polite">
        {notice.open && notice.text && <p className="rounded-md bg-info/10 px-2 py-1.5 text-xs text-info-foreground">{notice.text}</p>}
      </div>
      {notice.text && (
        <div className="-mt-1 flex flex-col gap-1.5">
          <Button variant="ghost" size="xs" className="self-start text-muted-foreground" aria-expanded={notice.details} onClick={notice.toggleDetails}>
            <Info /> {notice.details ? 'Hide what was added' : 'What was added?'}
          </Button>
          {notice.details && (
            <ul className="flex flex-col gap-1.5 rounded-md bg-info/10 px-2 py-1.5 text-xs">
              {notice.added.map((a) => (
                <li key={a.id}>
                  <span className="font-medium text-foreground">{a.title}</span>
                  {a.reason && <span className="text-info-foreground">: {a.reason}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div ref={boxRef} className="min-h-0 overflow-auto">
        <div style={{ width: `${zoom * 100}%`, minWidth: '100%' }}>
          <RoadmapMap roadmap={roadmap} selectedId={selectedId} onSelect={onSelect} explain={false} maxHeight={zoom === 1 ? room : undefined} />
        </div>
      </div>
      {selectedId && <RoadmapDetail roadmap={roadmap} nodeId={selectedId} onStudy={onStudy} disabled={disabled} />}
    </div>
  )
}

/**
 * The height left for the map: what the card (or popover) may be at most, minus everything else in the panel (header,
 * notice, the selected concept's detail). Measured again when any of them, or the window, changes size, so the whole map
 * always fits the card without scrolling.
 */
function useMapRoom(rootRef: React.RefObject<HTMLDivElement | null>, boxRef: React.RefObject<HTMLDivElement | null>): number | undefined {
  const [room, setRoom] = useState<number>()
  useLayoutEffect(() => {
    const root = rootRef.current
    const box = boxRef.current
    if (!root || !box || typeof ResizeObserver === 'undefined') return
    const aside = root.closest('aside')
    const outer = aside?.parentElement ?? null
    const px = (v: string) => parseFloat(v) || 0
    const measure = () => {
      let limit: number | undefined
      if (aside && outer) {
        const cs = getComputedStyle(aside)
        limit = outer.clientHeight - px(cs.marginTop) - px(cs.marginBottom) - px(cs.paddingTop) - px(cs.paddingBottom)
      } else {
        const max = parseFloat(getComputedStyle(root).maxHeight)
        limit = Number.isFinite(max) ? max : undefined
      }
      if (limit === undefined) return setRoom(undefined)
      const other = root.offsetHeight - box.offsetHeight
      setRoom(Math.max(120, Math.floor(limit - other - 2)))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(root)
    if (outer) ro.observe(outer)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [rootRef, boxRef])
  return room
}

const NOTICE_MS = 9000

interface AddedConcept {
  id: string
  title: string
  reason?: string
}

/**
 * The line shown when the tutor adds concepts to this student's roadmap: derived from the change between two
 * roadmaps, so nothing outside the roadmap has to announce it. Shown first, then the concepts are revealed; the line
 * folds away by itself. "What was added?" opens, and keeps open until it is closed, the concepts of the last change
 * with the reason for each (the reason is also in the concept's detail, but a student has to know to click for it).
 */
function useRoadmapNotice(roadmap: EffectiveRoadmap): { text: string | null; open: boolean; details: boolean; added: AddedConcept[]; toggleDetails: () => void } {
  const prev = useRef<EffectiveRoadmap | null>(null)
  const [text, setText] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [details, setDetails] = useState(false)
  const [added, setAdded] = useState<AddedConcept[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    const before = prev.current
    prev.current = roadmap
    const fresh = new Set(newConceptIds(before?.nodes ?? null, roadmap.nodes))
    // the notice counts what the tutor added for this student, not a change to the teacher's own concepts
    const ids = new Set(roadmap.nodes.filter((n) => fresh.has(n.id) && n.origin === 'student').map((n) => n.id))
    if (ids.size === 0) return
    const g = toGraph(roadmap)
    setText(noticeText(g.nodes.filter((n) => ids.has(n.id)), g.nodes, g.edges))
    setAdded(roadmap.nodes.filter((n) => ids.has(n.id)).map((n) => ({ id: n.id, title: n.title, reason: n.reason })))
    setOpen(true)
    // not cleared when the next roadmap arrives: the line stays its full time
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(false), NOTICE_MS)
  }, [roadmap])
  return { text, open, details, added, toggleDetails: () => setDetails((d) => !d) }
}
