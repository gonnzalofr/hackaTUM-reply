import { describe, expect, it } from 'vitest'
import { layoutGraph } from '../src/components/roadmap/layout'
import { conceptsChanged, frameAt, frameOf, resample } from '../src/components/roadmap/tween'
import { parseColumnShown } from '../src/features/student/roadmap-column'
import { canContinueOf } from '../src/features/session/transcript'

describe('the roadmap column', () => {
  it('is shown unless the student hid it', () => {
    expect(parseColumnShown(null)).toBe(true)
    expect(parseColumnShown('shown')).toBe(true)
    expect(parseColumnShown('garbage')).toBe(true)
    expect(parseColumnShown('hidden')).toBe(false)
  })
})

describe('Continue survives a reload', () => {
  it('reads canContinue from the loaded session', () => {
    expect(canContinueOf({ canContinue: true })).toBe(true)
    expect(canContinueOf({ canContinue: false })).toBe(false)
    expect(canContinueOf({})).toBe(false)
    expect(canContinueOf({ canContinue: 'yes' })).toBe(false)
  })
})

describe('the live roadmap tween', () => {
  const measure = (t: string) => t.length * 7
  const before = layoutGraph([{ id: 'a', title: 'Slope' }, { id: 'b', title: 'Limits' }], [{ from: 'a', to: 'b' }], 'TB', measure)
  // the tutor adds a simpler concept under b: b and a move, c is new
  const after = layoutGraph(
    [{ id: 'a', title: 'Slope' }, { id: 'b', title: 'Limits' }, { id: 'c', title: 'Approaching a value' }, { id: 'd', title: 'Averages' }],
    [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'a', to: 'd' }],
    'TB',
    measure,
  )

  it('animates only when concepts appear or go', () => {
    expect(conceptsChanged(null, before)).toBe(false)
    expect(conceptsChanged(before, before)).toBe(false)
    expect(conceptsChanged(before, after)).toBe(true)
  })

  it('starts new concepts nearly invisible and small, and keeps the old ones where they were', () => {
    const f = frameAt(frameOf(before), after, 0.001)
    const c = f.nodes.find((n) => n.id === 'c')!
    expect(c.opacity).toBeLessThan(0.01)
    expect(c.scale).toBeCloseTo(0.9, 1)
    const a0 = before.nodes.find((n) => n.id === 'a')!
    const a = f.nodes.find((n) => n.id === 'a')!
    expect(a.x).toBeCloseTo(a0.x, 0)
    expect(f.edges.find((e) => e.from === 'b' && e.to === 'c')!.opacity).toBe(0)
  })

  it('ends exactly on the target layout, nothing left faded or shrunk', () => {
    const f = frameAt(frameOf(before), after, 1)
    expect(f).toEqual(frameOf(after))
    for (const n of f.nodes) expect([n.opacity, n.scale]).toEqual([1, 1])
  })

  it('moves a kept concept part of the way at the midpoint', () => {
    const b0 = before.nodes.find((n) => n.id === 'b')!
    const b1 = after.nodes.find((n) => n.id === 'b')!
    const b = frameAt(frameOf(before), after, 0.5).nodes.find((n) => n.id === 'b')!
    expect(b.y).toBeCloseTo((b0.y + b1.y) / 2, 5)
  })

  it('resamples a polyline to evenly spaced points with its ends kept', () => {
    const pts = resample([{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 10, y: 10 }], 5)
    expect(pts).toHaveLength(5)
    expect(pts[0]).toEqual({ x: 0, y: 0 })
    expect(pts[4]).toEqual({ x: 10, y: 10 })
    expect(pts[2]).toEqual({ x: 0, y: 10 })
  })
})
