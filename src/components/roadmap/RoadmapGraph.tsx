import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { StatusIcon, type ConceptState } from '@/components/ui/status-icon'
import { cn } from '@/lib/utils'
import { BOX, edgeShapes, estimateTextWidth, fitLayout, readingEdges, readingOrder, type Direction, type GraphLayout, type MeasureText } from './layout'
import { captionOf, revealOrder, stateWord } from './reveal'
import { conceptsChanged, frameAtTime, frameOf, revealDuration, type AnimFrame } from './tween'

export interface RoadmapNode {
  id: string
  title: string
  state: ConceptState
  key?: boolean
  /** Added for this student by the tutor: a solid box with a soft blue glow, on a branch out of the concept it supports; `reason` shows on hover and focus. */
  added?: boolean
  reason?: string
}
export interface RoadmapEdge {
  from: string
  to: string
  kind?: 'remedial'
}

/** Room around the drawing so the current node's glow (blur included) is never clipped by the SVG edge. */
const PAD = 28
/** Concept labels are set in Computer Modern, like the diagrams (`--pele-font`, loaded with KaTeX). */
const FONT_SIZE = 15
const FONT_WEIGHT = 400
const FONT_FAMILY = 'var(--pele-font)'
/**
 * The whole graph (spine and side branches) is scaled down to fit its box, width and height. Before it would need less
 * than this (at 15 px labels, about 10.8 px), it is laid out again with tighter labels (`fitLayout`); past that it still
 * scales, so it never gets cut.
 */
const MIN_SCALE = 0.72

const REACHED: ReadonlySet<ConceptState> = new Set(['introduced', 'struggling', 'consolidated'])

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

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

/** Box edge and tint for a concept the student has understood or is struggling with: the state colour, kept low so the label stays ink. */
const GREEN_EDGE = 'color-mix(in oklab, var(--green) 60%, transparent)'
const GREEN_TINT = 'color-mix(in oklab, var(--green) 8%, var(--card))'
const RED_EDGE = 'color-mix(in oklab, var(--red) 60%, transparent)'
const RED_TINT = 'color-mix(in oklab, var(--red) 6%, var(--card))'
const UI_FONT = 'var(--font-sans)'

/**
 * The frame to draw. A layout that brings or drops concepts is tweened from what is on screen: the rest glide, edges
 * re-route, and the new concepts are revealed one after another (fade, grow, a flash, then their line is drawn). Any
 * other change (a re-measure) snaps. `settled` counts finished layouts.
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
    const onScreen = new Set(from.nodes.map((n) => n.id))
    const order = revealOrder(layout.nodes.filter((n) => !onScreen.has(n.id)).map((n) => n.id), layout.edges)
    const duration = revealDuration(order.length)
    const t0 = performance.now()
    let raf = 0
    const step = (now: number) => {
      const elapsed = now - t0
      show(frameAtTime(from, layout, elapsed, order))
      if (elapsed < duration) raf = requestAnimationFrame(step)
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
  maxHeight,
  className,
}: {
  nodes: RoadmapNode[]
  edges: RoadmapEdge[]
  /** "You are here": the concept the conversation is about now. Marked with a soft glow behind its box and a heavier outline. */
  currentId?: string
  direction?: Direction
  /** The concept the student focused; drawn with an indigo outline (selection). */
  selectedId?: string
  /** Makes the concepts clickable. */
  onSelect?: (id: string) => void
  /** The most height, in px, the drawing may take; the graph is scaled to fit it, as it is to the width. */
  maxHeight?: number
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

  // The column's width, in 8 px steps so a drag does not lay the graph out on every pixel. 0 until measured.
  const [avail, setAvail] = useState(0)
  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const read = () => setAvail(Math.floor(el.clientWidth / 8) * 8)
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const shape = JSON.stringify([nodes.map((n) => [n.id, n.title, !!n.key, !!n.added]), edges.map((e) => [e.from, e.to]), direction])
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `shape` is the structural fingerprint of nodes and edges
  const flow = useMemo(() => readingEdges(nodes, edges), [shape])
  const fitted = useMemo(
    () => fitLayout(nodes, flow, direction, measure, avail > 0 ? avail / MIN_SCALE - PAD * 2 : Infinity, maxHeight && maxHeight > 0 ? maxHeight / MIN_SCALE - PAD * 2 : Infinity),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `shape` is the structural fingerprint of nodes and edges
    [shape, flow, measure, avail, maxHeight],
  )
  // A width change that lays the graph out the same (a scrollbar appearing as it grows) keeps the same object, so a reveal in progress is not restarted.
  const fittedKey = JSON.stringify(fitted)
  const [stable, setStable] = useState({ key: fittedKey, layout: fitted })
  if (stable.key !== fittedKey) setStable({ key: fittedKey, layout: fitted })
  const layout = stable.key === fittedKey ? stable.layout : fitted
  const { frame, settled } = useAnimatedLayout(layout)

  // "You are here" moves to a concept the tutor just added once that concept has appeared, not before.
  const [here, setHere] = useState(currentId)
  const currentNode = currentId ? frame.nodes.find((n) => n.id === currentId) : undefined
  const known = !currentId || nodes.some((n) => n.id === currentId)
  const currentShown = !currentId || (!!currentNode && currentNode.opacity >= 0.5)
  // a current id that is not a concept of this roadmap marks nothing (it never appears to wait for)
  if ((currentShown || !known) && here !== (known ? currentId : undefined)) setHere(known ? currentId : undefined)
  useKeepInView(wrapRef, fontReady ? here : undefined, settled)

  const byId = new Map(nodes.map((n) => [n.id, n]))
  // drawn in reading order, so Tab walks the picture top to bottom (an added concept sits above the one it supports)
  const rank = new Map(readingOrder(layout).map((id, i) => [id, i]))
  const drawn = [...frame.nodes].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
  const width = frame.width + PAD * 2
  const height = frame.height + PAD * 2

  return (
    <div ref={wrapRef} className={cn('w-full text-sm', className)} style={{ fontFamily: FONT_FAMILY }}>
      <svg
        viewBox={`${-PAD} ${-PAD} ${width} ${height}`}
        width={width}
        height={height}
        // Scales down to the box (width by 100%, height by maxHeight; the viewBox keeps the whole drawing in view), never up past 1:1.
        style={{ display: 'block', margin: '0 auto', width: '100%', maxWidth: width, height: 'auto', maxHeight: maxHeight && maxHeight > 0 ? Math.min(height, maxHeight) : undefined, opacity: fontReady ? 1 : 0, transition: 'opacity 160ms ease-out' }}
        // a group, not an image: the concepts inside are buttons, and an image hides its children from assistive technology
        role={onSelect ? 'group' : 'img'}
        aria-label="Concept roadmap"
      >
        <defs>
          {/* userSpaceOnUse-free region in box units: wide enough that the blur (about 10 px) is never cut */}
          <filter id="roadmap-glow" x="-20%" y="-80%" width="140%" height="260%">
            <feGaussianBlur stdDeviation="4.5" />
          </filter>
          {/* the blue glow of a concept added for the student: a little softer and wider, never as strong as the white one */}
          <filter id="roadmap-glow-added" x="-25%" y="-90%" width="150%" height="280%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        <g fill="none">
          {frame.edges.map((e) => {
            const from = byId.get(e.from)
            const to = byId.get(e.to)
            if (!from || !to) return null
            const reached = REACHED.has(from.state) && REACHED.has(to.state)
            const colour = reached ? 'var(--foreground)' : 'var(--text-quaternary)'
            const { line, head } = edgeShapes(e.points)
            const drawing = e.draw < 1
            return (
              <g key={`${e.from}>${e.to}`} opacity={e.opacity}>
                <path
                  d={line}
                  stroke={colour}
                  strokeWidth={0.8}
                  strokeLinecap="round"
                  pathLength={drawing ? 1 : undefined}
                  strokeDasharray={drawing ? `${e.draw} 1` : undefined}
                />
                {e.draw >= 0.98 && <path d={head} fill={colour} stroke="none" />}
              </g>
            )
          })}
        </g>

        {drawn.map((p) => {
          const n = byId.get(p.id)
          if (!n) return null
          const reached = REACHED.has(n.state)
          const understood = n.state === 'consolidated'
          const struggling = n.state === 'struggling'
          const current = n.id === here
          const selected = n.id === selectedId
          const caption = captionOf(n)
          const cy = (p.height - (caption ? BOX.captionHeight : 0)) / 2
          const word = stateWord(n.state)
          const stroke = selected ? 'var(--primary)' : current ? 'var(--foreground)' : understood ? GREEN_EDGE : struggling ? RED_EDGE : reached ? 'var(--text-secondary)' : 'var(--text-quaternary)'
          return (
            <g
              key={p.id}
              data-node={p.id}
              data-current={current || undefined}
              transform={`translate(${p.x} ${p.y})`}
              role={onSelect ? 'button' : undefined}
              tabIndex={onSelect ? 0 : undefined}
              aria-label={onSelect ? [n.title, word, n.key && 'key idea', n.added && 'added for you', current && 'you are here'].filter(Boolean).join(', ') : undefined}
              aria-description={n.added ? n.reason : undefined}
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
              <g transform={p.scale === 1 ? undefined : `translate(${p.width / 2} ${p.height / 2}) scale(${p.scale}) translate(${-p.width / 2} ${-p.height / 2})`}>
                {n.added && n.reason && <title>{`Added for you: ${n.reason}`}</title>}
                {p.highlight > 0 && <rect x={-3} y={-3} width={p.width + 6} height={p.height + 6} fill="none" stroke="var(--blue)" strokeWidth={6} opacity={p.highlight * 0.4} style={{ filter: 'blur(5px)' }} />}
                {/* added for the student: a soft blue glow behind the box, fainter when the white "you are here" glow sits on top of it */}
                {n.added && <rect data-glow-added x={0} y={0} width={p.width} height={p.height} fill="var(--blue)" className={current ? 'opacity-[0.3]' : 'opacity-[0.5] dark:opacity-[0.65]'} filter="url(#roadmap-glow-added)" aria-hidden />}
                {/* "you are here": a soft white glow hugging the box (it sits in the node's group, so it follows the animated position); the line above the map names the concept */}
                {current && <rect data-glow x={0} y={0} width={p.width} height={p.height} fill="var(--foreground)" className="opacity-[0.16] dark:opacity-[0.25]" filter="url(#roadmap-glow)" aria-hidden />}
                <rect
                  data-box
                  x={0.5}
                  y={0.5}
                  width={p.width - 1}
                  height={p.height - 1}
                  stroke={stroke}
                  strokeWidth={selected ? 1.5 : current ? 1.6 : 0.8}
                  strokeDasharray={n.state === 'locked' && !current ? '3 3' : undefined}
                  fill={current ? 'var(--surface-2)' : understood ? GREEN_TINT : struggling ? RED_TINT : 'var(--card)'}
                />
                <g transform={`translate(${BOX.padX} ${cy - BOX.iconSize / 2})`}>
                  <NodeIcon state={n.state} size={BOX.iconSize} />
                </g>
                <text fontSize={FONT_SIZE} fontWeight={FONT_WEIGHT} fill={reached || current ? 'var(--foreground)' : 'var(--muted-foreground)'} dominantBaseline="central">
                  {p.lines.map((line, i) => (
                    <tspan key={i} x={BOX.padX + BOX.iconSize + BOX.iconGap} y={BOX.padY + BOX.lineHeight * (i + 0.5)}>
                      {line}
                    </tspan>
                  ))}
                </text>
                {caption && (
                  <text
                    x={BOX.padX + BOX.iconSize + BOX.iconGap}
                    y={BOX.padY + p.lines.length * BOX.lineHeight + BOX.captionHeight / 2 - 1}
                    dominantBaseline="central"
                    fill={n.added ? 'var(--info-foreground)' : 'var(--muted-foreground)'}
                    style={{ fontFamily: UI_FONT, fontSize: 11, fontWeight: 450 }}
                  >
                    {caption}
                  </text>
                )}
              </g>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
