/**
 * The canvas of the Knowledge page: draws the force layout, the course glows, the dots and the links, and handles pan,
 * zoom, hover and click. Colours are read from the theme's CSS variables at runtime and again when the theme changes.
 * Ported from the approved mockup (v4); the pure parts are in graph.ts, sim.ts, camera.ts and colors.ts.
 */
import { MAX_SCALE, MIN_SCALE, easeInOutCubic, easeOutCubic, fitCamera, flightMs, focusCamera, freeWidth, hitTest, labelAlpha, lerpCamera, nodeRadius, ramp, zoomToward, type Camera, type View } from './camera'
import { LOOKS, mixColor, muteCloud, readStageColors, rgba, type Look, type StageColors } from './colors'
import { cellAt, cellField, makeCells, seedOf, type Cell } from './cells'
import type { KnowledgeGraph } from './graph'
import { courseCentres, createSim, orderCourses, stepSim, type Sim } from './sim'

export interface Engine {
  setSelected: (id: string | null) => void
  /** A filter from the search box: only these ids stay lit; null clears it. */
  setQuery: (ids: Set<string> | null) => void
  /** Switch the look (a set of numbers in colors.ts) without rebuilding the map. */
  setLook: (look: Look) => void
  zoomBy: (factor: number) => void
  fit: () => void
  destroy: () => void
}

interface Options {
  canvas: HTMLCanvasElement
  stage: HTMLElement
  /** An element used only to resolve `var(--token)` to a colour. */
  probe: HTMLElement
  graph: KnowledgeGraph
  /** Pixels at the right edge the open pane covers (its width plus margin). */
  paneWidth: number
  look: Look
  onSelect: (id: string | null) => void
}

// Glow clouds per course: five offset, stretched radial gradients, added together (added in dark, multiply in light).
const GLOW_ALPHA_DARK = [0.13, 0.105, 0.09, 0.075, 0.06]
const GLOW_ALPHA_LIGHT = [0.07, 0.057, 0.048, 0.042, 0.038]
// The clouds are drawn into an 8-bit layer at BOOST times their strength and laid on the stage at 1/BOOST: drawn at
// their real strength that layer holds under 20 alpha levels, which shows as rings when it is scaled up.
const GLOW_BOOST = 2
/** The entrance: the clouds fade in, then the links, then each course's dots in turn, while the camera settles. */
const INTRO_MS = 1900
/** Link strength (alpha of the foreground colour) at rest and next to the focused dot; chosen for about 3:1 on the stage. */
const LINK_DARK = 0.34
const LINK_LIGHT = 0.5
const LINK_NEAR = 0.7
/** Dot strength: a concept with a note, and one with no note yet. */
const DOT = 0.92
const DOT_UPCOMING = 0.34
/** The cell field (look 4) is painted at one layer pixel per STEP world units and held at BOOST times its strength, like the clouds. */
const CELL_STEP = 8
const CELL_BOOST = 8
const GLOW_MUL = [1.9, 2.4, 1.6, 2.1, 1.35]
const GLOW_OFF = [0.2, 0.5, 0.35, 0.55, 0.25]
const GLOW_RATIO = [1, 0.7, 0.85, 0.62, 0.92]

export function createEngine(opts: Options): Engine {
  const { canvas, stage, probe, graph, paneWidth, onSelect } = opts
  let look = LOOKS[opts.look]
  const ctx = canvas.getContext('2d')!
  const meta = new Map(graph.nodes.map((n) => [n.id, n]))
  const courseOf = new Map(graph.nodes.map((n) => [n.id, n.courseId]))
  const crossPairs: [string, string][] = graph.links.flatMap((l) => {
    const a = courseOf.get(l.a), b = courseOf.get(l.b)
    return a && b && a !== b ? [[a, b] as [string, string]] : []
  })
  // Courses that link to each other sit side by side, so the links between courses stay short.
  const centres = courseCentres(orderCourses(graph.courses.map((c) => c.id), crossPairs))
  const sim: Sim = createSim(graph.nodes, graph.links, centres)
  const courseIdx = new Map(graph.courses.map((c, i) => [c.id, i]))
  const chartOf = new Map(graph.courses.map((c) => [c.id, c.chart]))
  const adj = new Map<string, Set<string>>(graph.nodes.map((n) => [n.id, new Set()]))
  for (const l of graph.links) {
    adj.get(l.a)?.add(l.b)
    adj.get(l.b)?.add(l.a)
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  // The layout is finished before the first frame, so the first fit is exact and the entrance below is only a fade.
  while (!sim.settled) stepSim(sim)

  let colors: StageColors = readStageColors(probe)
  let light = !document.documentElement.classList.contains('dark')
  let view: View = { w: 1, h: 1 }
  let dpr = 1
  let cam: Camera = { s: 1, tx: 0, ty: 0 }
  let fly: { from: Camera; to: Camera; t0: number; ms: number; ease: (t: number) => number } | null = null
  const born = performance.now()
  let selected: string | null = null
  let hover: string | null = null
  let query: Set<string> | null = null
  let raf = 0
  let dead = false
  let started = false
  // The neutral wash on a course (look 3) fades in and out: 0 to 1 per course.
  const wash = new Map<string, number>()
  let lastDraw = 0
  // Look 4: the cell field lives in world space at low resolution (cells.ts), repainted a few times a second; the cursor's
  // brightening is eased separately.
  let cells: Cell[] | null = null
  let cellLayer: { cv: HTMLCanvasElement; ox: number; oy: number; radius: number } | null = null
  let lastRegen = -1e9
  let regenKey = ''
  let cellsDirty = true
  const cursor = { x: 0, y: 0, a: 0 }
  let driftTimer = 0

  const freeW = () => freeWidth(view.w, paneWidth, selected !== null)
  const byId = new Map(sim.nodes.map((n) => [n.id, n]))
  const courseNodes = new Map(graph.courses.map((c) => [c.id, sim.nodes.filter((n) => n.courseId === c.id)]))
  // The clouds are drawn at a quarter of the device resolution and scaled up: they are soft, and a full-size gradient
  // per cloud made deep zoom on a 2x screen take over 100 ms a frame.
  const glowCv = document.createElement('canvas')
  const glowCtx = glowCv.getContext('2d')!
  let ptr: [number, number] | null = null

  function bounds() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const n of sim.nodes) {
      x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x); y1 = Math.max(y1, n.y)
    }
    return { x0, y0, x1, y1 }
  }

  function flyTo(to: Camera, ms = flightMs(cam, to), ease = easeInOutCubic) {
    hover = null
    if (reduced.matches) {
      cam = to
      fly = null
    } else fly = { from: { ...cam }, to, t0: performance.now(), ms, ease }
    invalidate()
  }

  function invalidate() {
    if (!raf && !dead) raf = requestAnimationFrame(frame)
  }

  function frame(now: number) {
    raf = 0
    let more = !reduced.matches && now - born < INTRO_MS
    if (fly) {
      const t = Math.min(1, (now - fly.t0) / fly.ms)
      cam = lerpCamera(fly.from, fly.to, fly.ease(t))
      if (t >= 1) {
        fly = null
        refreshHover()
      } else more = true
    }
    if (draw(now)) more = true
    if (more) invalidate()
    else if (look.drift > 0 && !reduced.matches && !dead) {
      // The slow drift needs a repaint a few times a second, not a frame loop.
      clearTimeout(driftTimer)
      driftTimer = window.setTimeout(invalidate, 200)
    }
  }

  /** Build the cells and their layer once: the field covers the concepts plus a margin of about one cell radius. */
  function buildCells() {
    const b = bounds()
    const spots = graph.courses.flatMap((course, ci) => {
      const m = courseNodes.get(course.id)!
      if (!m.length) return []
      let cx = 0, cy = 0
      for (const n of m) { cx += n.x; cy += n.y }
      cx /= m.length; cy /= m.length
      let ext = 0
      for (const n of m) ext = Math.max(ext, Math.hypot(n.x - cx, n.y - cy))
      return [{ x: cx, y: cy, ext: ext + 40, course: ci }]
    })
    const radius = Math.max(170, (spots.reduce((s, q) => s + q.ext, 0) / Math.max(spots.length, 1)) * 1.5)
    const pad = radius * 1.3
    cells = makeCells(spots, b, seedOf(`${graph.courses.map((c) => c.id).join('|')}#${graph.nodes.length}`), look.drift || 30)
    const cv = document.createElement('canvas')
    cv.width = Math.ceil((b.x1 - b.x0 + pad * 2) / CELL_STEP)
    cv.height = Math.ceil((b.y1 - b.y0 + pad * 2) / CELL_STEP)
    cellLayer = { cv, ox: b.x0 - pad, oy: b.y0 - pad, radius }
  }

  /** Paint the field into its layer for time `tMs`, with the hovered course's cells lifted by `wash` (0 to 1 per course). */
  function paintCells(tMs: number, gainOf: (course: number) => number) {
    if (!cells || !cellLayer) return
    const { cv, ox, oy, radius } = cellLayer
    const g = cv.getContext('2d')!
    const img = g.createImageData(cv.width, cv.height)
    const pos = cells.map((c) => cellAt(c, tMs))
    const o = { radius, floor: 0.3, gain: gainOf }
    const edge = radius * 0.7
    const [r, gr, bl] = colors.fg
    const peak = look.ambient * CELL_BOOST * 255
    for (let j = 0; j < cv.height; j++) {
      const dy = Math.min(j, cv.height - 1 - j) * CELL_STEP
      for (let i = 0; i < cv.width; i++) {
        const dx = Math.min(i, cv.width - 1 - i) * CELL_STEP
        const f = Math.min(1, Math.min(dx, dy) / edge)
        const fade = f * f * (3 - 2 * f)
        const v = cellField(cells, pos, ox + (i + 0.5) * CELL_STEP, oy + (j + 0.5) * CELL_STEP, o) * fade
        const k = (j * cv.width + i) * 4
        img.data[k] = r; img.data[k + 1] = gr; img.data[k + 2] = bl
        img.data[k + 3] = Math.min(255, Math.round(v * peak))
      }
    }
    g.putImageData(img, 0, 0)
  }

  function draw(now: number): boolean {
    const s = cam.s
    const r = nodeRadius(s) * look.dotScale
    const C = colors
    // A grey-black stage in dark (look 2); the canvas covers the stage, so painting it here is enough.
    const stageC = light ? C.bg : mixColor(C.bg, C.fg, look.stageLift)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, view.w, view.h)
    if (look.stageLift > 0 && !light) {
      ctx.fillStyle = rgba(stageC, 1)
      ctx.fillRect(0, 0, view.w, view.h)
    }
    const foc = hover ?? selected
    const strong = hover !== null
    const nb = foc ? adj.get(foc) : null
    const dim = (id: string) => (query ? (query.has(id) ? 1 : 0.15) : !foc ? 1 : id === foc || nb?.has(id) ? 1 : strong ? 0.3 : 0.5)
    const age = reduced.matches ? Infinity : now - born
    const glowIn = ramp(age, 0, 1400), linksIn = ramp(age, 250, 900)
    const P = (n: { x: number; y: number }): [number, number] => [n.x * s + cam.tx, n.y * s + cam.ty]

    // Course clouds: where a course's concepts sit, a soft cloud. Looks 1 and 2 tint every course with its muted chart
    // colour; look 3 has none and washes only the hovered or open concept's course in a barely visible neutral.
    const dt = Math.min(64, now - lastDraw)
    lastDraw = now
    let animating = false
    const focCourse = look.wash > 0 && foc ? courseOf.get(foc) : undefined
    const weights = new Map<string, number>()
    let maxW = 0
    for (const course of graph.courses) {
      let w = look.cloud
      if (look.cloud === 0) {
        const target = course.id === focCourse ? 1 : 0
        const was = wash.get(course.id) ?? 0
        const next = reduced.matches ? target : was + Math.sign(target - was) * Math.min(Math.abs(target - was), dt / 220)
        wash.set(course.id, next)
        if (next !== target) animating = true
        w = next * look.wash
      }
      weights.set(course.id, w)
      maxW = Math.max(maxW, w)
    }
    const gs = 0.25 * dpr
    const gw = Math.max(1, Math.ceil(view.w * gs)), gh = Math.max(1, Math.ceil(view.h * gs))
    if (glowCv.width !== gw || glowCv.height !== gh) {
      glowCv.width = gw
      glowCv.height = gh
    }
    glowCtx.setTransform(gs, 0, 0, gs, 0, 0)
    glowCtx.clearRect(0, 0, view.w, view.h)
    if (!look.cellular && maxW > 0.002) {
      glowCtx.globalCompositeOperation = light ? 'multiply' : 'lighter'
      // The layer holds the clouds at `boost` times their strength (see GLOW_BOOST): faint clouds need a bigger boost.
      const boost = Math.min(12, Math.max(GLOW_BOOST, GLOW_BOOST / maxW))
      const AL = (light ? GLOW_ALPHA_LIGHT : GLOW_ALPHA_DARK).map((v) => v * boost)
      graph.courses.forEach((course, ci) => {
        const m = courseNodes.get(course.id)!
        const w = weights.get(course.id)!
        if (!m.length || w < 0.002) return
        let cx = 0, cy = 0
        for (const n of m) { cx += n.x; cy += n.y }
        cx /= m.length; cy /= m.length
        let ext = 0
        for (const n of m) ext = Math.max(ext, Math.hypot(n.x - cx, n.y - cy))
        ext = (ext + 40) * look.cloudSize
        const c = look.cloud > 0 ? muteCloud(C.chart[(chartOf.get(course.id) ?? 1) - 1]!, stageC, look.keep, look.toStage) : C.fg
        for (let k = 0; k < 5; k++) {
          const th = k * 2.4 + ci * 1.3
          const X = (cx + Math.cos(th) * ext * GLOW_OFF[k]!) * s + cam.tx
          const Y = (cy + Math.sin(th) * ext * GLOW_OFF[k]!) * s + cam.ty
          const R = ext * GLOW_MUL[k]! * s
          const g = glowCtx.createRadialGradient(0, 0, 0, 0, 0, R)
          const a = AL[k]! * w
          g.addColorStop(0, rgba(c, a))
          g.addColorStop(0.4, rgba(c, a * 0.62))
          g.addColorStop(0.75, rgba(c, a * 0.2))
          g.addColorStop(1, rgba(c, 0))
          glowCtx.save()
          glowCtx.translate(X, Y)
          glowCtx.rotate(th * 0.7)
          glowCtx.scale(1, GLOW_RATIO[k]!)
          glowCtx.fillStyle = g
          glowCtx.fillRect(-R, -R, R * 2, R * 2)
          glowCtx.restore()
        }
      })
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'low'
      ctx.globalAlpha = glowIn / (maxW > 0 ? boost : GLOW_BOOST)
      ctx.drawImage(glowCv, 0, 0, glowCv.width, glowCv.height, 0, 0, view.w, view.h)
      ctx.globalAlpha = 1
    }
    if (look.cellular) {
      // Look 4: the cell field (world space, repainted a few times a second while it drifts or the hovered course changes),
      // then a barely-there brightening that eases toward the cursor.
      if (!cells) buildCells()
      const tMs = reduced.matches ? 0 : now
      const key = graph.courses.map((c) => (wash.get(c.id) ?? 0).toFixed(2)).join()
      const drifting = look.drift > 0 && !reduced.matches
      if (cellsDirty || (now - lastRegen > (key !== regenKey ? 90 : 220) && (key !== regenKey || drifting))) {
        const lift = look.wash / look.ambient - 1
        paintCells(tMs, (ci) => (ci >= 0 ? 1 + lift * (wash.get(graph.courses[ci]!.id) ?? 0) : 1))
        lastRegen = now
        regenKey = key
        cellsDirty = false
      }
      if (key !== regenKey) animating = true
      const L = cellLayer!
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.globalAlpha = glowIn / CELL_BOOST
      ctx.drawImage(L.cv, L.ox * s + cam.tx, L.oy * s + cam.ty, L.cv.width * CELL_STEP * s, L.cv.height * CELL_STEP * s)
      const tgt = ptr && !drag ? 1 : 0
      cursor.a = reduced.matches ? tgt : cursor.a + (tgt - cursor.a) * Math.min(1, dt / 260)
      if (ptr) {
        const k = cursor.a < 0.02 || reduced.matches ? 1 : Math.min(1, dt / 160)
        cursor.x += (ptr[0] - cursor.x) * k
        cursor.y += (ptr[1] - cursor.y) * k
        if (Math.hypot(ptr[0] - cursor.x, ptr[1] - cursor.y) > 0.5) animating = true
      }
      if (Math.abs(tgt - cursor.a) > 0.01) animating = true
      if (cursor.a > 0.01) {
        const a = look.ambient * 0.5 * cursor.a * CELL_BOOST
        const R = 200 * gs
        glowCtx.setTransform(1, 0, 0, 1, 0, 0)
        glowCtx.globalCompositeOperation = 'source-over'
        const g = glowCtx.createRadialGradient(cursor.x * gs, cursor.y * gs, 0, cursor.x * gs, cursor.y * gs, R)
        g.addColorStop(0, rgba(C.fg, a))
        g.addColorStop(0.35, rgba(C.fg, a * 0.6))
        g.addColorStop(0.7, rgba(C.fg, a * 0.17))
        g.addColorStop(1, rgba(C.fg, 0))
        glowCtx.fillStyle = g
        glowCtx.fillRect(0, 0, glowCv.width, glowCv.height)
        ctx.imageSmoothingQuality = 'low'
        ctx.drawImage(glowCv, 0, 0, glowCv.width, glowCv.height, 0, 0, view.w, view.h)
      }
      ctx.globalAlpha = 1
    }
    ctx.globalCompositeOperation = 'source-over'
    // Quiet vignette on the clouds only: they fade out towards the edges, the dots and links above stay true. Look 3
    // has no clouds, so its vignette is neutral instead.
    ctx.save()
    ctx.translate(view.w / 2, view.h / 2)
    ctx.scale(view.w * 0.75, view.h * 0.7)
    const vg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    if (look.vignette > 0) {
      const v = light ? 0 : look.vignette * glowIn
      vg.addColorStop(0, rgba(C.fg, v))
      vg.addColorStop(light ? 0.45 : 1, rgba(C.fg, 0))
      if (light) vg.addColorStop(1, rgba(C.fg, look.vignette * 0.7 * glowIn))
    } else {
      vg.addColorStop(0, rgba(stageC, 0))
      vg.addColorStop(0.55, rgba(stageC, 0))
      vg.addColorStop(1, rgba(stageC, 0.7))
    }
    ctx.fillStyle = vg
    ctx.fillRect(-2, -2, 4, 4)
    ctx.restore()

    // The selected dot sits in a soft white glow.
    const sel = selected ? byId.get(selected) : null
    if (sel) {
      const [hx, hy] = P(sel)
      const hg = ctx.createRadialGradient(hx, hy, r, hx, hy, r + 20)
      hg.addColorStop(0, rgba(C.fg, light ? 0.22 : 0.4))
      hg.addColorStop(1, rgba(C.fg, 0))
      ctx.fillStyle = hg
      ctx.beginPath(); ctx.arc(hx, hy, r + 20, 0, 7); ctx.fill()
    }

    // Hairlines, one style; the ones touching the focused dot are a little brighter.
    ctx.lineWidth = look.linkWidth
    for (const l of graph.links) {
      const a = P(byId.get(l.a)!), b = P(byId.get(l.b)!)
      const touch = foc !== null && (l.a === foc || l.b === foc)
      let k = (light ? LINK_LIGHT : LINK_DARK) * look.linkAlpha
      if (foc) k = touch ? LINK_NEAR * Math.min(1, look.linkAlpha * 1.6) : k * (strong ? 0.35 : 0.5)
      if (query) k *= 0.4
      ctx.strokeStyle = rgba(C.fg, k * linksIn)
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke()
    }
    // Dots: one neutral colour; a concept with no note yet is the same dot, fainter.
    for (const n of sim.nodes) {
      const [x, y] = P(n)
      const a = dim(n.id) * ramp(age, 400 + (courseIdx.get(n.courseId) ?? 0) * 110, 800)
      const base = meta.get(n.id)!.markdown === null ? DOT_UPCOMING : DOT
      const lit = n.id === hover || n.id === selected
      ctx.beginPath(); ctx.arc(x, y, r + (lit ? 1 : 0), 0, 7)
      ctx.fillStyle = rgba(C.fg, lit ? a : base * a); ctx.fill()
    }
    // Titles: only when really close, plus the hovered dot; a title that would overlap one already drawn is skipped.
    ctx.lineJoin = 'round'
    const la = labelAlpha(s, look.labelFrom, look.labelSpan)
    // Before close the titles are small and dim; close up they reach full size and strength.
    const near = Math.max(0, Math.min(1, (s - (look.labelFrom + look.labelSpan)) / 0.8))
    const [fontFar, fontNear] = look.labelFont
    const fontPx = Math.round((fontFar + (fontNear - fontFar) * near) * 2) / 2
    const dimmed = look.labelDim + (1 - look.labelDim) * near
    const rects: number[][] = []
    const label = (id: string, al: number, px: number) => {
      ctx.font = `510 ${px}px InterVariable, Inter, sans-serif`
      const n = byId.get(id)!
      const title = meta.get(id)!.title
      const [x, y] = P(n)
      if (x < -200 || x > view.w + 50 || y < -20 || y > view.h + 20) return
      const w = ctx.measureText(title).width
      const bx = x + r + (id === hover || id === selected ? 9 : 7)
      const rc = [bx - 2, y - px * 0.72, w + 6, px * 1.28]
      if (rects.some((q) => rc[0]! < q[0]! + q[2]! && rc[0]! + rc[2]! > q[0]! && rc[1]! < q[1]! + q[3]! && rc[1]! + rc[3]! > q[1]!)) return
      rects.push(rc)
      const a = dim(id) * al
      ctx.lineWidth = 4; ctx.strokeStyle = rgba(stageC, 0.6 * a); ctx.strokeText(title, bx, y + px * 0.32)
      ctx.fillStyle = rgba(C.fg, a); ctx.fillText(title, bx, y + px * 0.32)
    }
    if (hover) label(hover, 1, fontNear)
    if (la > 0.03) for (const n of sim.nodes) if (n.id !== hover) label(n.id, la * dimmed, fontPx)
    return animating
  }

  function resize() {
    // Keep what is at the middle of the free area in the middle when the stage changes size (window, sidebar).
    const before = { w: view.w, h: view.h, free: freeW() }
    view = { w: stage.clientWidth, h: stage.clientHeight }
    if (started) {
      const dx = (freeW() - before.free) / 2, dy = (view.h - before.h) / 2
      cam = { ...cam, tx: cam.tx + dx, ty: cam.ty + dy }
      if (fly) fly = { ...fly, from: { ...fly.from, tx: fly.from.tx + dx, ty: fly.from.ty + dy }, to: { ...fly.to, tx: fly.to.tx + dx, ty: fly.to.ty + dy } }
    }
    dpr = window.devicePixelRatio || 1
    canvas.style.width = `${view.w}px`
    canvas.style.height = `${view.h}px`
    canvas.width = Math.round(view.w * dpr)
    canvas.height = Math.round(view.h * dpr)
    invalidate()
  }

  // ---- pointer: drag pans, click opens, hover lights a dot and its neighbours
  const mpos = (e: PointerEvent | WheelEvent): [number, number] => {
    const b = canvas.getBoundingClientRect()
    return [e.clientX - b.left, e.clientY - b.top]
  }
  const hitId = (x: number, y: number) => hitTest(sim.nodes, cam, x, y)?.id ?? null
  /** The dot under the pointer after the camera moved by itself (a flight, a zoom button): hover must not stay frozen. */
  function refreshHover() {
    const h = ptr && !drag ? hitId(ptr[0], ptr[1]) : null
    if (h !== hover) hover = h
    canvas.style.cursor = h ? 'pointer' : 'grab'
  }
  let drag: { x: number; y: number; tx: number; ty: number; moved: boolean } | null = null
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    const [x, y] = mpos(e)
    drag = { x, y, tx: cam.tx, ty: cam.ty, moved: false }
    fly = null
    canvas.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    const [x, y] = mpos(e)
    ptr = [x, y]
    if (drag) {
      const dx = x - drag.x, dy = y - drag.y
      if (Math.hypot(dx, dy) > 3) drag.moved = true
      if (drag.moved) {
        hover = null
        cam = { ...cam, tx: drag.tx + dx, ty: drag.ty + dy }
        canvas.style.cursor = 'grabbing'
        invalidate()
      }
      return
    }
    const h = hitId(x, y)
    if (h !== hover) {
      hover = h
      canvas.style.cursor = h ? 'pointer' : 'grab'
      invalidate()
    }
  }
  const onUp = (e: PointerEvent) => {
    if (!drag) return
    const d = drag
    drag = null
    ptr = mpos(e)
    canvas.style.cursor = hitId(ptr[0], ptr[1]) ? 'pointer' : 'grab'
    if (!d.moved) {
      const h = hitId(...ptr)
      onSelect(h)
    }
  }
  const onCancel = () => {
    drag = null
    canvas.style.cursor = 'grab'
  }
  const onLeave = () => {
    ptr = null
    if (hover) {
      hover = null
      invalidate()
    }
  }
  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    const [x, y] = mpos(e)
    cam = zoomToward(cam, x, y, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 33 : 1) * 0.0016))
    fly = null
    ptr = [x, y]
    refreshHover()
    invalidate()
  }
  canvas.style.cursor = 'grab'
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onCancel)
  canvas.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('wheel', onWheel, { passive: false })

  const ro = new ResizeObserver(resize)
  ro.observe(stage)
  // The theme toggles a class on <html>: read the colours again and repaint.
  const mo = new MutationObserver(() => {
    light = !document.documentElement.classList.contains('dark')
    colors = readStageColors(probe)
    cellsDirty = true
    invalidate()
  })
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

  resize()
  const home = fitCamera(bounds(), view, view.w)
  // Start a little further out and settle onto the fit; reduced motion starts on it.
  cam = reduced.matches ? home : zoomToward(home, view.w / 2, view.h / 2, 0.9)
  started = true
  flyTo(home, 1400, easeOutCubic)
  invalidate()

  return {
    setSelected(id) {
      const was = selected
      const wasFree = freeWidth(view.w, paneWidth, was !== null)
      selected = id
      const n = id ? byId.get(id) : null
      if (n) {
        const around = [...(adj.get(n.id) ?? [])].flatMap((q) => byId.get(q) ?? [])
        flyTo(focusCamera(n, cam, view, freeW(), 1.35, around))
      }
      else if (was) flyTo({ ...cam, tx: cam.tx + (view.w - wasFree) / 2 }, 400) // the pane left: bring the map back to the middle
      invalidate()
    },
    setLook(l) {
      look = LOOKS[l]
      cellsDirty = true
      invalidate()
    },
    setQuery(ids) {
      query = ids
      invalidate()
    },
    zoomBy(factor) {
      const s2 = Math.max(MIN_SCALE, Math.min(MAX_SCALE, cam.s * factor))
      const r = s2 / cam.s
      const x = freeW() / 2, y = view.h / 2
      flyTo({ s: s2, tx: x - (x - cam.tx) * r, ty: y - (y - cam.ty) * r }, 260)
    },
    fit() {
      flyTo(fitCamera(bounds(), view, freeW()))
    },
    destroy() {
      dead = true
      cancelAnimationFrame(raf)
      clearTimeout(driftTimer)
      ro.disconnect()
      mo.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onCancel)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('wheel', onWheel)
    },
  }
}
