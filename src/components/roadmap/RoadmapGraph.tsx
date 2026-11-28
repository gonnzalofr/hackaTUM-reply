import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Star } from 'lucide-react'
import { StatusIcon, type ConceptState } from '@/components/ui/status-icon'
import { cn } from '@/lib/utils'
import { BOX, edgeShapes, estimateTextWidth, layoutGraph, type Direction, type MeasureText } from './layout'

export interface RoadmapNode {
  id: string
  title: string
  state: ConceptState
  key?: boolean
}
export interface RoadmapEdge {
  from: string
  to: string
  kind?: 'remedial'
}

/** Room around the drawing so the current node's halo (blur included) is never clipped by the SVG edge. */
const PAD = 24
const FONT_SIZE = 13
/** Labels are measured at the heaviest weight they can take (the current node's), so no box is ever too narrow. */
const FONT_WEIGHT = 510

const REACHED: ReadonlySet<ConceptState> = new Set(['introduced', 'struggling', 'consolidated'])

function canvasMeasurer(fontFamily: string): MeasureText | null {
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return null
  ctx.font = `${FONT_WEIGHT} ${FONT_SIZE}px ${fontFamily}`
  const cache = new Map<string, number>()
  return (text) => {
    let w = cache.get(text)
    if (w === undefined) {
      w = ctx.measureText(text).width
      cache.set(text, w)
    }
    return w
  }
}

export function RoadmapGraph({
  nodes,
  edges,
  currentId,
  direction = 'TB',
  className,
}: {
  nodes: RoadmapNode[]
  edges: RoadmapEdge[]
  currentId?: string
  direction?: Direction
  className?: string
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [measure, setMeasure] = useState<MeasureText>(() => estimateTextWidth)

  // Measure in the container's own font once mounted, and again when the web fonts have really arrived.
  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el) return
    let live = true
    const apply = () => {
      if (!live) return
      const m = canvasMeasurer(getComputedStyle(el).fontFamily)
      if (m) setMeasure(() => m)
    }
    apply()
    void document.fonts.ready.then(apply)
    return () => {
      live = false
    }
  }, [])

  const shape = JSON.stringify([nodes.map((n) => [n.id, n.title, !!n.key]), edges.map((e) => [e.from, e.to]), direction])
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `shape` is the structural fingerprint of nodes and edges
  const layout = useMemo(() => layoutGraph(nodes, edges, direction, measure), [shape, measure])

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const kindOf = new Map(edges.map((e) => [`${e.from}\u0000${e.to}`, e.kind]))
  const width = layout.width + PAD * 2
  const height = layout.height + PAD * 2

  return (
    <div ref={wrapRef} role="group" aria-label="Concept roadmap" className={cn('w-full text-sm', className)}>
      <ol className="sr-only">
        {nodes.map((n) => (
          <li key={n.id}>
            {n.title}: {n.state}
            {n.key ? ', key concept' : ''}
            {n.id === currentId ? ', current' : ''}
          </li>
        ))}
      </ol>
      <svg
        viewBox={`${-PAD} ${-PAD} ${width} ${height}`}
        width={width}
        height={height}
        // Scales down to the container, never up past 1:1.
        style={{ display: 'block', margin: '0 auto', maxWidth: '100%', height: 'auto' }}
        aria-hidden="true"
      >
        <g fill="none">
          {layout.edges.map((e) => {
            const reached = REACHED.has(byId.get(e.from)!.state) && REACHED.has(byId.get(e.to)!.state)
            const colour = reached ? 'var(--text-secondary)' : 'var(--border)'
            const { line, head } = edgeShapes(e.points)
            return (
              <g key={`${e.from}>${e.to}`}>
                <path
                  d={line}
                  stroke={colour}
                  strokeWidth={1}
                  strokeLinecap="round"
                  strokeDasharray={kindOf.get(`${e.from}\u0000${e.to}`) === 'remedial' ? '3 3' : undefined}
                />
                <path d={head} fill={colour} stroke="none" />
              </g>
            )
          })}
        </g>

        {layout.nodes.map((p) => {
          const n = byId.get(p.id)!
          const reached = REACHED.has(n.state)
          const current = n.id === currentId
          const textColour = reached ? 'var(--text-secondary)' : 'var(--muted-foreground)'
          const cy = p.height / 2
          return (
            <g key={p.id} transform={`translate(${p.x} ${p.y})`}>
              {current && (
                <rect
                  x={-1}
                  y={-1}
                  width={p.width + 2}
                  height={p.height + 2}
                  rx={5}
                  fill="none"
                  stroke="var(--yellow)"
                  strokeWidth={5}
                  opacity={0.4}
                  style={{ filter: 'blur(5px)' }}
                />
              )}
              <rect
                x={0.5}
                y={0.5}
                width={p.width - 1}
                height={p.height - 1}
                rx={4}
                strokeWidth={1}
                stroke={reached ? 'var(--text-secondary)' : 'var(--border)'}
                strokeDasharray={n.state === 'locked' ? '3 3' : undefined}
                fill={reached ? 'color-mix(in srgb, var(--card) 50%, transparent)' : 'var(--surface-2)'}
              />
              <g transform={`translate(${BOX.padX} ${cy - BOX.iconSize / 2})`}>
                <StatusIcon state={n.state} size={BOX.iconSize} />
              </g>
              <text
                fontSize={FONT_SIZE}
                fontWeight={current ? FONT_WEIGHT : 400}
                fill={textColour}
                dominantBaseline="central"
                style={{ fontFeatureSettings: '"cv01", "ss03"' }}
              >
                {p.lines.map((line, i) => (
                  <tspan
                    key={i}
                    x={BOX.padX + BOX.iconSize + BOX.iconGap}
                    y={(p.height - p.lines.length * BOX.lineHeight) / 2 + BOX.lineHeight * (i + 0.5)}
                  >
                    {line}
                  </tspan>
                ))}
              </text>
              {n.key && (
                <g transform={`translate(${p.width - BOX.padX - BOX.starSize} ${cy - BOX.starSize / 2})`}>
                  <Star size={BOX.starSize} fill="var(--yellow)" stroke="var(--yellow)" strokeWidth={1.5} aria-hidden />
                </g>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
