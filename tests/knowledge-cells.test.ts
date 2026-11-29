import { describe, expect, it } from 'vitest'
import { cellAt, cellField, makeCells, rng, seedOf, type FieldOptions, type Spot } from '@/features/knowledge/cells'
import { LOOKS } from '@/features/knowledge/colors'

const spots: Spot[] = [
  { x: 0, y: 0, ext: 120, course: 0 },
  { x: 500, y: 100, ext: 100, course: 1 },
  { x: 200, y: 450, ext: 140, course: 2 },
]
const bounds = { x0: -100, y0: -100, x1: 650, y1: 600 }
const opts: FieldOptions = { radius: 250, floor: 0.3, gain: () => 1 }

describe('ambient cells', () => {
  it('are the same for the same seed, different for another', () => {
    const a = makeCells(spots, bounds, seedOf('g1'), 30), b = makeCells(spots, bounds, seedOf('g1'), 30), c = makeCells(spots, bounds, seedOf('g2'), 30)
    expect(a).toEqual(b)
    expect(a).not.toEqual(c)
    expect(rng(5)()).toBe(rng(5)())
  })
  it('sit around the course clusters: three per course plus a few free ones', () => {
    const cells = makeCells(spots, bounds, 7, 30)
    expect(cells.filter((c) => c.course >= 0)).toHaveLength(9)
    for (const c of cells.filter((q) => q.course >= 0)) {
      const s = spots[c.course]!
      expect(Math.hypot(c.x - s.x, c.y - s.y)).toBeLessThanOrEqual(s.ext * 0.75 + 1e-6)
    }
  })
  it('wander a few units with periods of 30 to 60 s, and are where they began at t = 0 of every period', () => {
    const cells = makeCells(spots, bounds, 7, 30)
    for (const c of cells) {
      expect(c.amp).toBeLessThanOrEqual(14)
      expect(c.px).toBeGreaterThanOrEqual(30000)
      expect(c.px).toBeLessThanOrEqual(60000)
      expect(cellAt(c, c.px)[0]).toBeCloseTo(cellAt(c, 0)[0], 6)
      expect(cellAt(c, c.py)[1]).toBeCloseTo(cellAt(c, 0)[1], 6)
      for (const t of [5000, 17000, 41000]) {
        const [x, y] = cellAt(c, t)
        expect(Math.hypot(x - c.x, y - c.y)).toBeLessThanOrEqual(c.amp * Math.SQRT2 + 1e-6)
      }
    }
  })
  const scan = (o: FieldOptions) => {
    const cells = makeCells(spots, bounds, 7, 30)
    const pos = cells.map((c) => cellAt(c, 0))
    let step = 0, crease = 0, lo = Infinity, hi = -Infinity
    for (let y = -100; y < 600; y += 4) {
      const row: number[] = []
      for (let x = -100; x < 650; x += 4) row.push(cellField(cells, pos, x, y, o))
      for (let i = 0; i < row.length; i++) {
        lo = Math.min(lo, row[i]!)
        hi = Math.max(hi, row[i]!)
        if (i > 0) step = Math.max(step, Math.abs(row[i]! - row[i - 1]!))
        if (i > 0 && i < row.length - 1) crease = Math.max(crease, Math.abs(row[i - 1]! - 2 * row[i]! + row[i + 1]!))
      }
    }
    return { step, crease, lo, hi }
  }
  it('make a field with no hard edge and no crease where cells meet', () => {
    const f = scan(opts)
    expect(f.step).toBeLessThan(0.03)
    expect(f.crease).toBeLessThan(0.006)
    expect(f.lo).toBeGreaterThanOrEqual(opts.floor - 1e-9)
    expect(f.hi).toBeLessThanOrEqual(1.0001)
  })
  it('stays soft while a course is lifted: no step at the border of a lifted cell', () => {
    const f = scan({ ...opts, gain: (course: number) => (course === 1 ? 2 : 1) })
    expect(f.step).toBeLessThan(0.06)
  })
  it('a hovered course lifts its own cells and leaves a far corner nearly as it was', () => {
    const cells = makeCells(spots, bounds, 7, 30)
    const pos = cells.map((c) => cellAt(c, 0))
    const lift = { ...opts, gain: (course: number) => (course === 1 ? 2 : 1) }
    expect(cellField(cells, pos, 500, 100, lift)).toBeGreaterThan(cellField(cells, pos, 500, 100, opts) * 1.4)
    expect(cellField(cells, pos, 0, 0, lift)).toBeCloseTo(cellField(cells, pos, 0, 0, opts), 1)
  })
  it('look 4 is faint: its peak alpha is at most 3% and the hover reads up to twice that', () => {
    expect(LOOKS[4].ambient).toBeGreaterThan(0)
    expect(LOOKS[4].ambient).toBeLessThanOrEqual(0.03)
    expect(LOOKS[4].wash).toBeGreaterThan(LOOKS[4].ambient)
    expect(LOOKS[4].wash).toBeLessThanOrEqual(LOOKS[4].ambient * 2.2)
    expect(LOOKS[4].cellular).toBe(true)
    for (const k of [1, 2, 3] as const) expect(LOOKS[k].cellular).toBe(false)
  })
})
