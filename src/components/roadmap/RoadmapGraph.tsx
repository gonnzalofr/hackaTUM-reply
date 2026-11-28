import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Star } from 'lucide-react'
import { StatusIcon, type ConceptState } from '@/components/ui/status-icon'
import { cn } from '@/lib/utils'
import { BOX, edgeShapes, estimateTextWidth, layoutGraph, type Direction, type GraphLayout, type MeasureText } from './layout'
import { conceptsChanged, frameAt, frameOf, type AnimFrame } from './tween'

export interface RoadmapNode {
  id: string
  title: string
  state: ConceptState
  key?: boolean
  /** Added for this student by the tutor; `reason` shows on hover. */
  added?: boolean
  reason?: string
}
export interface RoadmapEdge {
  from: string
  to: string
  kind?: 'remedial'
}

/** Room around the drawing so the current node's halo (blur included) is never clipped by the SVG edge. */
const PAD = 24
/** Concept labels are set in Computer Modern, like the diagrams (`--pele-font`, loaded with KaTeX). */
const FONT_SIZE = 15
const FONT_WEIGHT = 400
const FONT_FAMILY = 'var(--pele-font)'
const MOVE_MS = 340
/** A wide graph (a concept with a branch beside it) shrinks to fit only down to this scale; past it the column scrolls and follows the current concept, so labels stay legible. */
const MIN_SCALE = 0.72

const REACHED: ReadonlySet<ConceptState> = new Set(['introduced', 'struggling', 'consolidated'])

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t)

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

/**
 * The frame to draw. A layout that brings or drops concepts is tweened from what is on screen (new ones fade and
 * grow, the rest glide, edges re-route); any other change (a re-measure) snaps. `settled` counts finished layouts.
 */
function useAnimatedLayout(layout: GraphLayout): { frame: AnimFrame; settled: number } {
  const [frame, setFrame] = useState<AnimFrame>(() => frameOf(layout))
  const [settled, setSettled] = useState(0)
  const shown = useRef(frame)
  const lastLayout = useRef<GraphLayout | null>(layout)
  const first = useRef(true)

  useLayoutEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const prev = lastLayout.current
    lastLayout.current = layout
    const show = (f: AnimFrame) => {
      shown.current = f
      setFrame(f)
    }
    if (!conceptsChanged(prev, layout) || reducedMotion()) {
      show(frameOf(layout))
      setSettled((n) => n + 1)
      return
    }
    const from = shown.current
    const t0 = performance.now()
    let raf = 0
    const step = (now: number) => {
      const t = (now - t0) / MOVE_MS
      show(frameAt(from, layout, easeOut(t)))
      if (t < 1) raf = requestAnimationFrame(step)
      else setSettled((n) => n + 1)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [layout])

  return { frame, settled }
}

/** Nearest ancestor that actually scrolls. */
function scrollParentOf(el: HTMLElement | null): HTMLElement | null {
  for (let n = el?.parentElement ?? null; n; n = n.parentElement) {
    const o = getComputedStyle(n)
    if (/(auto|scroll)/.test(o.overflowY + o.overflowX) && (n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1)) return n
  }
  return null
}

/** Keeps the current concept in view: pans its scroll container once the graph has settled, and when the concept changes. */
function useKeepInView(wrapRef: React.RefObject<HTMLDivElement | null>, currentId: string | undefined, settled: number) {
  const mounted = useRef(false)
  useEffect(() => {
    const wrap = wrapRef.current
    const node = currentId ? (wrap?.querySelector(`[data-node="${CSS.escape(currentId)}"]`) as SVGGraphicsElement | null) : null
    const sc = scrollParentOf(wrap)
    const smooth = mounted.current && !reducedMotion()
    mounted.current = true
    if (!node || !sc) return
    const r = node.getBoundingClientRect()
    const c = sc.getBoundingClientRect()
    const margin = 20
    const out = r.top < c.top + margin || r.bottom > c.bottom - margin || r.left < c.left + margin || r.right > c.right - margin
    if (!out) return
    sc.scrollTo({
      top: sc.scrollTop + (r.top - c.top) - (c.height - r.height) / 2,
      left: sc.scrollLeft + (r.left - c.left) - (c.width - r.width) / 2,
      behavior: smooth ? 'smooth' : 'auto',
    })
  }, [wrapRef, currentId, settled])
}

/** The state icon; when the state changes it pops once and a ring spreads from it, so the student sees the tutor's verdict land. */
function NodeIcon({ state, size }: { state: ConceptState; size: number }) {
  const pop = useRef<SVGGElement>(null)
  const ring = useRef<SVGCircleElement>(null)
  const prev = useRef(state)
  useEffect(() => {
    if (prev.current === state) return
    prev.current = state
    if (reducedMotion()) return
    pop.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.25,.46,.45,.94)' })
    ring.current?.animate([{ transform: 'scale(0.8)', opacity: 0.8 }, { transform: 'scale(2.4)', opacity: 0 }], { duration: 600, easing: 'cubic-bezier(.25,.46,.45,.94)' })
  }, [state])
  const box = { transformBox: 'fill-box', transformOrigin: 'center' } as const
  return (
    <>
      <circle ref={ring} cx={size / 2} cy={size / 2} r={size / 2} fill="none" stroke="currentColor" strokeWidth={1} opacity={0} style={box} className="text-text-secondary" />
      <g ref={pop} style={box}>
        <StatusIcon state={state} size={size} />
      </g>
    </>
  )
}

export function RoadmapGraph({
  nodes,
  edges,
  currentId,
  direction = 'TB',
  selectedId,
  onSelect,
  className,
}: {
  nodes: RoadmapNode[]
  edges: RoadmapEdge[]
  /** "You are here": the concept the conversation is about now. Marked with a pointer, a halo and a heavier outline. */
  currentId?: string
  direction?: Direction
  /** The concept the student focused; drawn with an indigo outline (selection). */
  selectedId?: string
  /** Makes the concepts clickable. */
  onSelect?: (id: string) => void
  className?: string
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [measure, setMeasure] = useState<MeasureText>(() => estimateTextWidth)
  /** Labels are measured in Computer Modern only once it has loaded; until then the graph stays invisible, so boxes never resize on screen. */
  const [fontReady, setFontReady] = useState(false)

  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el) return
    let live = true
    const apply = () => {
      if (!live) return
      const m = canvasMeasurer(getComputedStyle(el).fontFamily)
      if (m) setMeasure(() => m)
      setFontReady(true)
    }
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined
    if (!fonts) {
      apply()
      return
    }
    void fonts.load(`${FONT_SIZE}px KaTeX_Main`).then(apply, apply)
    void fonts.ready.then(apply)
    return () => {
      live = false
    }
  }, [])

  const shape = JSON.stringify([nodes.map((n) => [n.id, n.title, !!n.key]), edges.map((e) => [e.from, e.to]), direction])
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `shape` is the structural fingerprint of nodes and edges
  const layout = useMemo(() => layoutGraph(nodes, edges, direction, measure), [shape, measure])
  const { frame, settled } = useAnimatedLayout(layout)
  useKeepInView(wrapRef, fontReady ? currentId : undefined, settled)

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const kindOf = new Map(edges.map((e) => [`${e.from}\u0000${e.to}`, e.kind]))
  const width = frame.width + PAD * 2
  const height = frame.height + PAD * 2

  return (
    <div ref={wrapRef} className={cn('w-full text-sm', className)} style={{ fontFamily: FONT_FAMILY }}>
      <svg
        viewBox={`${-PAD} ${-PAD} ${width} ${height}`}
        width={width}
        height={height}
        // Scales down to the container (not below MIN_SCALE, then it scrolls), never up past 1:1.
        style={{ display: 'block', margin: '0 auto', width: '100%', minWidth: width * MIN_SCALE, maxWidth: width, height: 'auto', opacity: fontReady ? 1 : 0, transition: 'opacity 160ms ease-out' }}
        role="img"
        aria-label="Concept roadmap"
      >
        <g fill="none">
          {frame.edges.map((e) => {
            const from = byId.get(e.from)
            const to = byId.get(e.to)
            if (!from || !to) return null
            const reached = REACHED.has(from.state) && REACHED.has(to.state)
            const colour = reached ? 'var(--foreground)' : 'var(--text-quaternary)'
            const { line, head } = edgeShapes(e.points)
            return (
              <g key={`${e.from}>${e.to}`} opacity={e.opacity}>
                <path
                  d={line}
                  stroke={colour}
                  strokeWidth={0.8}
                  strokeLinecap="round"
                  strokeDasharray={kindOf.get(`${e.from}\u0000${e.to}`) === 'remedial' ? '3 3' : undefined}
                />
                <path d={head} fill={colour} stroke="none" />
              </g>
            )
          })}
        </g>

        {frame.nodes.map((p) => {
          const n = byId.get(p.id)
          if (!n) return null
          const reached = REACHED.has(n.state)
          const current = n.id === currentId
          const selected = n.id === selectedId
          const cy = p.height / 2
          return (
            <g
              key={p.id}
              data-node={p.id}
              data-current={current || undefined}
              transform={`translate(${p.x} ${p.y})`}
              role={onSelect ? 'button' : undefined}
              tabIndex={onSelect ? 0 : undefined}
              aria-label={onSelect ? `${n.title}, ${n.state}${current ? ', you are here' : ''}` : undefined}
              aria-current={current ? 'step' : undefined}
              aria-pressed={onSelect ? selected : undefined}
              opacity={p.opacity}
              className={cn(onSelect && 'cursor-pointer outline-none [&:focus-visible_rect[data-box]]:stroke-[var(--ring)]')}
              onClick={onSelect ? () => onSelect(n.id) : undefined}
              onKeyDown={
                onSelect
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelect(n.id)
                      }
                    }
                  : undefined
              }
            >
              <g transform={p.scale === 1 ? undefined : `translate(${p.width / 2} ${cy}) scale(${p.scale}) translate(${-p.width / 2} ${-cy})`}>
                {n.added && n.reason && <title>{`Added for you: ${n.reason}`}</title>}
                {current && (
                  <>
                    <rect x={-1} y={-1} width={p.width + 2} height={p.height + 2} fill="none" stroke="var(--yellow)" strokeWidth={5} opacity={0.4} style={{ filter: 'blur(5px)' }} />
                    {/* "you are here": a pointer on the box's left edge */}
                    <path d={`M${-13} ${cy - 5}L${-4} ${cy}L${-13} ${cy + 5}Z`} fill="var(--primary)" stroke="none" aria-hidden />
                  </>
                )}
                <rect
                  data-box
                  x={0.5}
                  y={0.5}
                  width={p.width - 1}
                  height={p.height - 1}
                  stroke={selected ? 'var(--primary)' : current ? 'var(--foreground)' : reached ? 'var(--foreground)' : 'var(--text-quaternary)'}
                  strokeWidth={selected ? 1.5 : current ? 1.4 : 0.8}
                  strokeDasharray={n.state === 'locked' ? '3 3' : undefined}
                  fill={current ? 'var(--surface-2)' : 'var(--card)'}
                />
                <g transform={`translate(${BOX.padX} ${cy - BOX.iconSize / 2})`}>
                  <NodeIcon state={n.state} size={BOX.iconSize} />
                </g>
                <text fontSize={FONT_SIZE} fontWeight={FONT_WEIGHT} fill={reached || current ? 'var(--foreground)' : 'var(--muted-foreground)'} dominantBaseline="central">
                  {p.lines.map((line, i) => (
                    <tspan key={i} x={BOX.padX + BOX.iconSize + BOX.iconGap} y={(p.height - p.lines.length * BOX.lineHeight) / 2 + BOX.lineHeight * (i + 0.5)}>
                      {line}
                    </tspan>
                  ))}
                </text>
                {n.added && (
                  <g transform={`translate(${p.width - 6} ${-6})`}>
                    <circle r={6} fill="var(--card)" stroke="var(--blue)" strokeWidth={1} />
                    <path d="M0 -3v6M-3 0h6" stroke="var(--blue)" strokeWidth={1.25} strokeLinecap="round" />
                  </g>
                )}
                {n.key && (
                  <g transform={`translate(${p.width - BOX.padX - BOX.starSize} ${cy - BOX.starSize / 2})`}>
                    <Star size={BOX.starSize} fill="var(--yellow)" stroke="var(--yellow)" strokeWidth={1.5} aria-hidden />
                  </g>
                )}
              </g>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
