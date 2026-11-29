import { describe, expect, it } from 'vitest'
import { fitCamera, flightMs, focusCamera, freeWidth, hitTest, labelAlpha, lerpCamera, nodeRadius, ramp, zoomToward } from '@/features/knowledge/camera'
import { parseColor, rgba } from '@/features/knowledge/colors'

describe('camera', () => {
  it('zooms toward a point: the world point under the cursor does not move', () => {
    const cam = { s: 1, tx: 100, ty: 50 }
    const wx = (300 - cam.tx) / cam.s, wy = (200 - cam.ty) / cam.s
    const z = zoomToward(cam, 300, 200, 2)
    expect(z.s).toBe(2)
    expect(wx * z.s + z.tx).toBeCloseTo(300)
    expect(wy * z.s + z.ty).toBeCloseTo(200)
  })
  it('clamps the zoom to 0.3 to 5', () => {
    expect(zoomToward({ s: 4, tx: 0, ty: 0 }, 0, 0, 10).s).toBe(5)
    expect(zoomToward({ s: 0.4, tx: 0, ty: 0 }, 0, 0, 0.01).s).toBe(0.3)
  })
  it('fits the bounds inside the free width, centred, and never zooms past 1.4', () => {
    const c = fitCamera({ x0: -200, y0: -100, x1: 200, y1: 100 }, { w: 1000, h: 600 }, 1000)
    expect(c.s).toBeLessThanOrEqual(1.4)
    expect(c.tx).toBeGreaterThan(300)
    expect(c.tx).toBeLessThan(700)
    expect(c.ty).toBeCloseTo(300)
    const tiny = fitCamera({ x0: 0, y0: 0, x1: 1, y1: 1 }, { w: 1000, h: 600 }, 1000)
    expect(tiny.s).toBe(1.4)
  })
  it('focusing puts the node at the centre of the free area', () => {
    const c = focusCamera({ x: 40, y: -20 }, { s: 1, tx: 0, ty: 0 }, { w: 1000, h: 600 }, 620, 1.35)
    expect(c.s).toBe(1.35)
    expect(40 * c.s + c.tx).toBeCloseTo(310)
    expect(-20 * c.s + c.ty).toBeCloseTo(300)
  })
  it('interpolates between two cameras', () => {
    expect(lerpCamera({ s: 1, tx: 0, ty: 0 }, { s: 3, tx: 10, ty: -10 }, 0.5)).toEqual({ s: 2, tx: 5, ty: -5 })
  })
  it('shows titles only when really close: hidden below 1.6, full from 2.2', () => {
    expect(labelAlpha(1)).toBe(0)
    expect(labelAlpha(1.6)).toBe(0)
    expect(labelAlpha(1.9)).toBeGreaterThan(0)
    expect(labelAlpha(1.9)).toBeLessThan(1)
    expect(labelAlpha(2.2)).toBe(1)
    expect(labelAlpha(5)).toBe(1)
  })
  it('keeps the dot radius between 3 and 5', () => {
    expect(nodeRadius(0.3)).toBe(3)
    expect(nodeRadius(5)).toBe(5)
  })
  it('hits the nearest dot within its radius and nothing on empty space', () => {
    const nodes = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 30, y: 0 }]
    const cam = { s: 1, tx: 100, ty: 100 }
    expect(hitTest(nodes, cam, 128, 101)?.id).toBe('b')
    expect(hitTest(nodes, cam, 300, 300)).toBeNull()
  })
})

describe('colors', () => {
  it('parses what getComputedStyle returns', () => {
    expect(parseColor('rgb(8, 9, 10)')).toEqual([8, 9, 10, 1])
    expect(parseColor('rgba(255, 255, 255, 0.05)')).toEqual([255, 255, 255, 0.05])
    expect(parseColor('color(srgb 1 0.5 0)')).toEqual([255, 127.5, 0, 1])
  })
  it('formats with an alpha multiplier', () => {
    expect(rgba([10, 20, 30, 0.5], 0.5)).toBe('rgba(10,20,30,0.25)')
  })
})

describe('focusing with neighbours', () => {
  const view = { w: 1000, h: 600 }
  const free = 620
  it('keeps the neighbours in view: zooms out below 1.35 until they fit, and still centres the node', () => {
    const p = { x: 0, y: 0 }
    const far = [{ x: 400, y: 0 }, { x: -380, y: 150 }]
    const c = focusCamera(p, { s: 1, tx: 0, ty: 0 }, view, free, 1.35, far)
    expect(c.s).toBeLessThan(1.35)
    expect(c.s).toBeGreaterThanOrEqual(0.6)
    expect(c.tx).toBeCloseTo(free / 2)
    for (const q of far) {
      const x = q.x * c.s + c.tx, y = q.y * c.s + c.ty
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(free)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThan(view.h)
    }
  })
  it('does not zoom out for neighbours that already fit', () => {
    const c = focusCamera({ x: 0, y: 0 }, { s: 1, tx: 0, ty: 0 }, view, free, 1.35, [{ x: 60, y: 40 }])
    expect(c.s).toBe(1.35)
  })
})

describe('narrow views', () => {
  it('never fits to a zero or negative scale, however little room there is', () => {
    const b = { x0: -300, y0: -200, x1: 300, y1: 200 }
    for (const free of [150, 60, 0, -120]) {
      const c = fitCamera(b, { w: 540, h: 760 }, free)
      expect(c.s).toBeGreaterThanOrEqual(0.3)
      expect(Number.isFinite(c.tx)).toBe(true)
    }
  })
  it('lets the pane float over the map when the view is too narrow to share', () => {
    expect(freeWidth(1440, 408, true)).toBe(1032)
    expect(freeWidth(1440, 408, false)).toBe(1440)
    expect(freeWidth(540, 408, true)).toBe(540)
  })
  it('a flight takes 380 ms for a hop and at most 600 ms for a long trip, never less than the hop', () => {
    const a = { s: 1, tx: 0, ty: 0 }
    expect(flightMs(a, a)).toBe(380)
    expect(flightMs(a, { s: 1, tx: 60, ty: 0 })).toBeGreaterThan(380)
    expect(flightMs(a, { s: 1, tx: 60, ty: 0 })).toBeLessThan(flightMs(a, { s: 1, tx: 400, ty: 0 }))
    expect(flightMs(a, { s: 5, tx: 5000, ty: 5000 })).toBe(600)
  })
  it('ramp holds 0 before its start, reaches 1 at its end and rises without overshoot', () => {
    expect(ramp(0, 200, 800)).toBe(0)
    expect(ramp(200, 200, 800)).toBe(0)
    expect(ramp(1000, 200, 800)).toBe(1)
    expect(ramp(5000, 200, 800)).toBe(1)
    let last = 0
    for (let t = 200; t <= 1000; t += 40) {
      const v = ramp(t, 200, 800)
      expect(v).toBeGreaterThanOrEqual(last)
      expect(v).toBeLessThanOrEqual(1)
      last = v
    }
  })
})
