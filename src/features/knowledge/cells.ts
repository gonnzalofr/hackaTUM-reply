/**
 * The ambient field of look 4: a few large, soft cells (Worley / Voronoi style), seeded so the same graph always gets the
 * same field. Brightness falls off from each cell's centre by a smooth minimum of the distances (a soft F1), so there is no
 * crease and no hard cell edge anywhere; cells sit around the course clusters so the field still hints at grouping.
 * Pure maths: engine.ts paints the result into a low-resolution layer.
 */
export interface Spot {
  x: number
  y: number
  /** Distance from the centre to the course's farthest concept. */
  ext: number
  /** Index of the course in the graph. */
  course: number
}
export interface Bounds {
  x0: number
  y0: number
  x1: number
  y1: number
}
export interface Cell {
  x: number
  y: number
  /** Strength, 0.6 to 1.1. */
  b: number
  /** Index of the course whose cluster the cell sits at; -1 for a free cell. */
  course: number
  /** Wander: amplitude in world units, periods in ms, phases. */
  amp: number
  px: number
  py: number
  fx: number
  fy: number
}

/** A small seeded random generator (mulberry32): the same seed gives the same sequence. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const seedOf = (text: string): number => {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Three cells around each course (close to its concepts) and a few free ones over the rest of the area. */
export function makeCells(spots: Spot[], bounds: Bounds, seed: number, driftSec: number): Cell[] {
  const r = rng(seed)
  const cells: Cell[] = []
  const wander = (): Pick<Cell, 'amp' | 'px' | 'py' | 'fx' | 'fy'> => ({
    amp: 6 + r() * 8,
    px: driftSec * 1000 * (1 + r()),
    py: driftSec * 1000 * (1 + r()),
    fx: r() * Math.PI * 2,
    fy: r() * Math.PI * 2,
  })
  for (const s of spots) {
    for (let k = 0; k < 3; k++) {
      const th = r() * Math.PI * 2
      const d = s.ext * (0.15 + r() * 0.6)
      cells.push({ x: s.x + Math.cos(th) * d, y: s.y + Math.sin(th) * d, b: 0.75 + r() * 0.35, course: s.course, ...wander() })
    }
  }
  for (let k = 0; k < 4; k++) {
    cells.push({ x: bounds.x0 + r() * (bounds.x1 - bounds.x0), y: bounds.y0 + r() * (bounds.y1 - bounds.y0), b: 0.6 + r() * 0.2, course: -1, ...wander() })
  }
  return cells
}

/** Where a cell is at `tMs`: its base point plus a slow wander of a few units. Still at t = 0 of the cycle when tMs is 0. */
export const cellAt = (c: Cell, tMs: number): [number, number] => [c.x + c.amp * Math.sin((tMs / c.px) * Math.PI * 2 + c.fx), c.y + c.amp * Math.sin((tMs / c.py) * Math.PI * 2 + c.fy)]

export interface FieldOptions {
  /** Size of a cell's glow (world units). */
  radius: number
  /** Share of the peak the field keeps between cells (very low contrast between them). */
  floor: number
  /** Extra strength per cell from the hovered course, 1 = none. */
  gain: (course: number) => number
}

/**
 * The field at (x, y): 0 to about 1 (above 1 only where `gain` lifts it). The smooth minimum of the distances to the cells
 * (weighted by their strength) goes through a Gaussian falloff; each cell's gain is mixed in by how near that cell is.
 */
export function cellField(cells: Cell[], pos: [number, number][], x: number, y: number, o: FieldOptions): number {
  const s = o.radius * 0.3
  let dmin = Infinity
  const d: number[] = new Array(cells.length)
  for (let i = 0; i < cells.length; i++) {
    const p = pos[i]!
    d[i] = Math.hypot(x - p[0], y - p[1])
    if (d[i]! < dmin) dmin = d[i]!
  }
  let sum = 0, gsum = 0
  for (let i = 0; i < cells.length; i++) {
    const w = cells[i]!.b * Math.exp(-(d[i]! - dmin) / s)
    sum += w
    gsum += w * o.gain(cells[i]!.course)
  }
  const soft = dmin - s * Math.log(sum)
  const u = Math.max(0, soft) / o.radius
  return (o.floor + (1 - o.floor) * Math.exp(-2 * u * u)) * (gsum / sum)
}
