/** Camera maths of the knowledge canvas: world point (x, y) is drawn at (x * s + tx, y * s + ty). */
export interface Camera {
  s: number
  tx: number
  ty: number
}
export interface View {
  w: number
  h: number
}
export interface Bounds {
  x0: number
  y0: number
  x1: number
  y1: number
}
export const MIN_SCALE = 0.3
export const MAX_SCALE = 5

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Scale by `factor` keeping the world point under screen (x, y) where it is. */
export function zoomToward(cam: Camera, x: number, y: number, factor: number): Camera {
  const s = clamp(cam.s * factor, MIN_SCALE, MAX_SCALE)
  const r = s / cam.s
  return { s, tx: x - (x - cam.tx) * r, ty: y - (y - cam.ty) * r }
}

/** Fit `b` inside the left `freeW` pixels of the view (the rest is covered by the pane), centred, never past 1.4. */
export function fitCamera(b: Bounds, view: View, freeW: number): Camera {
  const padL = 60
  const padR = freeW < view.w ? 90 : 60
  const padV = 70
  const room = Math.max(freeW - padL - padR, 1)
  const s = clamp(Math.min(room / (b.x1 - b.x0 || 1), Math.max(view.h - padV * 2, 1) / (b.y1 - b.y0 || 1), 1.4), MIN_SCALE, 1.4)
  return { s, tx: padL + room / 2 - ((b.x0 + b.x1) / 2) * s, ty: view.h / 2 - ((b.y0 + b.y1) / 2) * s }
}

/**
 * Centre `p` in the free area at scale at least `minScale`. `around` are the points that should stay in view with it
 * (its neighbours): the scale drops below `minScale`, to 0.6 at least, until they fit.
 */
export function focusCamera(p: { x: number; y: number }, cam: Camera, view: View, freeW: number, minScale: number, around: { x: number; y: number }[] = []): Camera {
  let s = clamp(Math.max(cam.s, minScale), MIN_SCALE, MAX_SCALE)
  const mx = Math.max(freeW / 2 - 70, 40)
  const my = Math.max(view.h / 2 - 70, 40)
  for (const q of around) {
    const dx = Math.abs(q.x - p.x), dy = Math.abs(q.y - p.y)
    if (dx > 0) s = Math.min(s, mx / dx)
    if (dy > 0) s = Math.min(s, my / dy)
  }
  s = Math.max(s, Math.min(0.6, clamp(Math.max(cam.s, minScale), MIN_SCALE, MAX_SCALE)))
  return { s, tx: freeW / 2 - p.x * s, ty: view.h / 2 - p.y * s }
}

export const lerpCamera = (a: Camera, b: Camera, t: number): Camera => ({
  s: a.s + (b.s - a.s) * t,
  tx: a.tx + (b.tx - a.tx) * t,
  ty: a.ty + (b.ty - a.ty) * t,
})

export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)

/** How long a camera flight takes: 380 ms for a hop, up to 600 ms for a long trip (screen distance plus zoom change). */
export function flightMs(from: Camera, to: Camera): number {
  const d = Math.hypot(to.tx - from.tx, to.ty - from.ty) + Math.abs(Math.log(to.s / from.s)) * 300
  return clamp(380 + d * 0.2, 380, 600)
}

/** 0 until `start` ms, 1 from `start + dur`, an ease-out between: the entrance staggers its parts with this. */
export const ramp = (t: number, start: number, dur: number): number => easeOutCubic(clamp((t - start) / dur, 0, 1))

/** Titles fade in only when really close: 0 up to scale 1.6, 1 from 2.2 (a look may start them earlier). */
export const labelAlpha = (s: number, from = 1.6, span = 0.6) => clamp((s - from) / span, 0, 1)

export const nodeRadius = (s: number) => clamp(3.2 * Math.sqrt(s), 3, 5)

/** The nearest dot within its radius (plus a little slack) of screen (x, y), or null. */
export function hitTest<T extends { x: number; y: number }>(nodes: T[], cam: Camera, x: number, y: number): T | null {
  let best: T | null = null
  let bd = Math.max(nodeRadius(cam.s) + 5, 10)
  for (const n of nodes) {
    const d = Math.hypot(n.x * cam.s + cam.tx - x, n.y * cam.s + cam.ty - y)
    if (d < bd) {
      bd = d
      best = n
    }
  }
  return best
}

/** The width the map may use: the view minus the pane, but a narrow view lets the pane float over the map instead. */
export function freeWidth(viewW: number, paneSpace: number, paneOpen: boolean): number {
  return paneOpen && viewW - paneSpace >= MIN_FREE ? viewW - paneSpace : viewW
}
const MIN_FREE = 240

export const PANE_WIDTH = 380
/** The pane's width plus its margin: what the map keeps clear on the right while it is open. */
export const PANE_SPACE = PANE_WIDTH + 28
