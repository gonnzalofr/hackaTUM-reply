import { describe, expect, it } from 'vitest'
import { LOOKS, desaturate, mixColor, muteCloud, parseLook, type RGBA } from '@/features/knowledge/colors'

const chroma = (c: RGBA) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])

describe('look parsing', () => {
  it('reads 1 to 4 and falls back to 4 (Ink ambient) for anything else', () => {
    expect(parseLook('1')).toBe(1)
    expect(parseLook('2')).toBe(2)
    expect(parseLook('3')).toBe(3)
    expect(parseLook('4')).toBe(4)
    expect(parseLook(null)).toBe(4)
    expect(parseLook('')).toBe(4)
    expect(parseLook('5')).toBe(4)
    expect(parseLook('2abc')).toBe(4)
    expect(parseLook('0')).toBe(4)
  })
})

describe('colour mixing', () => {
  it('mixes between two colours and keeps the first alpha', () => {
    expect(mixColor([0, 100, 200, 1], [100, 100, 0, 0.5], 0.5)).toEqual([50, 100, 100, 1])
    expect(mixColor([10, 20, 30, 1], [90, 80, 70, 1], 0)).toEqual([10, 20, 30, 1])
    expect(mixColor([10, 20, 30, 1], [90, 80, 70, 1], 1)).toEqual([90, 80, 70, 1])
  })
  it('desaturates toward the grey of the same brightness', () => {
    const c: RGBA = [200, 60, 20, 1]
    expect(desaturate(c, 1)).toEqual(c)
    const g = desaturate(c, 0)
    expect(g[0]).toBeCloseTo(g[1], 5)
    expect(g[1]).toBeCloseTo(g[2], 5)
    expect(chroma(desaturate(c, 0.4))).toBeCloseTo(chroma(c) * 0.4, 5)
  })
  it('a muted cloud has less chroma than its chart colour and sits closer to the stage', () => {
    const chart: RGBA = [74, 157, 255, 1], stage: RGBA = [8, 9, 10, 1]
    const m = muteCloud(chart, stage, 0.4, 0.3)
    expect(chroma(m)).toBeLessThan(chroma(chart) * 0.4)
    expect(m[2]).toBeLessThan(chart[2])
  })
})

describe('look presets', () => {
  it('keeps look 1 as the quiet default, look 2 smaller and fainter, look 3 without coloured clouds', () => {
    expect(LOOKS[1].cloud).toBeGreaterThan(0)
    expect(LOOKS[2].dotScale).toBeLessThan(LOOKS[1].dotScale)
    expect(LOOKS[2].linkAlpha).toBeLessThan(LOOKS[1].linkAlpha)
    expect(LOOKS[2].labelFrom).toBeLessThan(LOOKS[1].labelFrom)
    expect(LOOKS[3].cloud).toBe(0)
    expect(LOOKS[3].wash).toBeGreaterThan(0)
  })
  it('look 4 is Ink plus an ambient bone-ink field that drifts slowly; the hover wash reads stronger than they do', () => {
    const l = LOOKS[4]
    expect(l.cloud).toBe(0)
    expect(l.ambient).toBeGreaterThan(0)
    expect(l.ambient).toBeLessThan(l.wash)
    expect(l.drift).toBeGreaterThanOrEqual(30)
    expect(l.drift).toBeLessThanOrEqual(60)
    for (const k of [1, 2, 3] as const) {
      expect(LOOKS[k].ambient).toBe(0)
      expect(LOOKS[k].drift).toBe(0)
    }
    expect(l.dotScale).toBe(LOOKS[3].dotScale)
    expect(l.linkAlpha).toBe(LOOKS[3].linkAlpha)
    expect([l.labelFrom, l.labelSpan]).toEqual([LOOKS[3].labelFrom, LOOKS[3].labelSpan])
  })
})
