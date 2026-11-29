/**
 * The roadmap as the student sees it: the concept map, and what a click on a concept offers. Used by the persistent
 * column beside the conversation and by the popover that stands in for it on a narrow screen.
 */
import { useState } from 'react'
import { Eye, MessageCircleQuestion, Minus, Plus, Star } from 'lucide-react'
import type { ModeId } from '@shared/core'
import type { EffectiveRoadmap } from '@shared/roadmap'
import { Markdown } from '@/components/Markdown'
import { RoadmapGraph } from '@/components/roadmap/RoadmapGraph'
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
}: {
  roadmap: EffectiveRoadmap
  selectedId?: string | null
  onSelect?: (id: string) => void
  /** Overrides the highlighted concept. */
  currentId?: string | null
  className?: string
}) {
  const g = toGraph(roadmap)
  return <RoadmapGraph nodes={g.nodes} edges={g.edges} currentId={(currentId === undefined ? roadmap.currentNodeId : currentId) ?? undefined} selectedId={selectedId ?? undefined} onSelect={onSelect} className={className} />
}

/** The selected concept: its summary, why it was added, and one click to study it in Visual or Socratic. */
export function RoadmapDetail({ roadmap, nodeId, onStudy, disabled }: { roadmap: EffectiveRoadmap; nodeId: string; onStudy?: StudyAction; disabled?: boolean }) {
  const n = roadmap.nodes.find((x) => x.id === nodeId)
  if (!n) return null
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3">
      <div className="flex items-center gap-2">
        <StatusIcon state={n.state} label={n.state} />
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{n.title}</p>
        {n.isKey && <Star className="size-3 fill-yellow text-yellow" aria-label="Key concept" />}
      </div>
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
  const here = roadmap.nodes.find((n) => n.id === roadmap.currentNodeId)
  return (
    <div className={cn('flex min-h-0 flex-col gap-3', className)}>
      <div className="flex items-center justify-between">
        <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Roadmap</p>
        <div className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground">
            {done}/{total} consolidated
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
      {here && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span aria-hidden className="size-0 shrink-0 border-y-[4px] border-l-[7px] border-y-transparent border-l-primary" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-link">You are here</span>
          <span className="min-w-0 flex-1 truncate text-foreground" style={{ fontFamily: 'var(--pele-font)', fontSize: 14 }}>
            {here.title}
          </span>
        </p>
      )}
      <div className="min-h-0 overflow-auto">
        <div style={{ width: `${zoom * 100}%`, minWidth: '100%' }}>
          <RoadmapMap roadmap={roadmap} selectedId={selectedId} onSelect={onSelect} />
        </div>
      </div>
      {selectedId && <RoadmapDetail roadmap={roadmap} nodeId={selectedId} onStudy={onStudy} disabled={disabled} />}
    </div>
  )
}
