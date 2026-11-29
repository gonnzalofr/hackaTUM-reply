/** Canvas colours come from the theme's CSS variables at runtime; these parse what `getComputedStyle` gives back. */
export type RGBA = [number, number, number, number]

export function parseColor(css: string): RGBA {
  const nums = (css.match(/-?[\d.]+/g) ?? []).map(Number)
  const [r = 0, g = 0, b = 0, a = 1] = nums
  // `color(srgb 1 0.5 0)` is 0 to 1 per channel, `rgb(...)` is 0 to 255.
  return css.trim().startsWith('color(') ? [r * 255, g * 255, b * 255, a] : [r, g, b, a]
}

export const rgba = (c: RGBA, alpha: number): string => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${+(c[3] * alpha).toFixed(3)})`

/** Resolve `var(--token)` to a colour with a probe element (it accepts any colour syntax the theme uses). */
export function readToken(probe: HTMLElement, token: string): RGBA {
  probe.style.color = `var(${token})`
  return parseColor(getComputedStyle(probe).color)
}

export interface StageColors {
  bg: RGBA
  fg: RGBA
  /** `--chart-1` to `--chart-5`. */
  chart: RGBA[]
}

export function readStageColors(probe: HTMLElement): StageColors {
  const t = (v: string) => readToken(probe, v)
  return {
    bg: t('--background'),
    fg: t('--foreground'),
    chart: [1, 2, 3, 4, 5].map((i) => t(`--chart-${i}`)),
  }
}

export const mixColor = (a: RGBA, b: RGBA, t: number): RGBA => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3]]

/** Keep `keep` (0 to 1) of the chroma: the colour moves toward the grey of the same brightness. */
export function desaturate(c: RGBA, keep: number): RGBA {
  const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  return [y + (c[0] - y) * keep, y + (c[1] - y) * keep, y + (c[2] - y) * keep, c[3]]
}

/** A chart colour as a quiet cloud colour: desaturated, then mixed `toStage` of the way to the stage colour. */
export const muteCloud = (chart: RGBA, stage: RGBA, keep: number, toStage: number): RGBA => mixColor(desaturate(chart, keep), stage, toStage)

export type Look = 1 | 2 | 3 | 4

/** `?look=1|2|3|4` from the URL; anything else is look 4 (Ink ambient, the default). */
export const parseLook = (v: string | null | undefined): Look => (v === '1' ? 1 : v === '2' ? 2 : v === '3' ? 3 : 4)


/** A look is data for the one renderer in engine.ts: the same canvas, a different set of numbers. */
export interface LookPreset {
  name: string
  /** Cloud colour: chroma kept of the chart colour, then the share mixed toward the stage colour. */
  keep: number
  toStage: number
  /** Coloured clouds: opacity multiplier (0: none) and size multiplier. */
  cloud: number
  cloudSize: number
  /** Opacity of the neutral wash on the course of the hovered or open concept (0: none). */
  wash: number
  /** Ambient: a neutral (foreground-ink) cloud behind every course at this weight, always on (0: none); for a cellular look see `cellular`. */
  ambient: number
  /** Ambient field as soft cells (cells.ts) instead of radial clouds; `ambient` is then its peak alpha, `wash` the hovered course's. */
  cellular: boolean
  /** Base period in seconds of the slow drift (0: still); a cloud lobe uses 0.8 to 1.2 times it, a cell 1 to 2 times it. */
  drift: number
  /** A neutral vignette (dark: a faint lift in the middle; light: a faint shade at the edges); 0: none. */
  vignette: number
  /** Dark stage: how far the stage colour moves toward the foreground, for a grey-black instead of the theme's near-black. */
  stageLift: number
  dotScale: number
  linkAlpha: number
  linkWidth: number
  /** Titles: scale where they start, the span they fade in over, the font sizes (far, close) and the dimness before close. */
  labelFrom: number
  labelSpan: number
  labelFont: [number, number]
  labelDim: number
}

export const LOOKS: Record<Look, LookPreset> = {
  1: { name: 'Muted', keep: 0.45, toStage: 0.08, cloud: 0.7, cloudSize: 1, wash: 0, ambient: 0, cellular: false, drift: 0, vignette: 0, stageLift: 0, dotScale: 1, linkAlpha: 1, linkWidth: 1, labelFrom: 1.6, labelSpan: 0.6, labelFont: [12.5, 12.5], labelDim: 1 },
  2: { name: 'Reference', keep: 0.35, toStage: 0.12, cloud: 0.85, cloudSize: 1.2, wash: 0, ambient: 0, cellular: false, drift: 0, vignette: 0, stageLift: 0.045, dotScale: 0.84, linkAlpha: 0.5, linkWidth: 0.8, labelFrom: 1.15, labelSpan: 0.5, labelFont: [10, 12.5], labelDim: 0.55 },
  3: { name: 'Ink', keep: 0, toStage: 0, cloud: 0, cloudSize: 1.2, wash: 0.22, ambient: 0, cellular: false, drift: 0, vignette: 0.035, stageLift: 0, dotScale: 1, linkAlpha: 1, linkWidth: 1, labelFrom: 1.6, labelSpan: 0.6, labelFont: [12.5, 12.5], labelDim: 1 },
  4: { name: 'Ink ambient', keep: 0, toStage: 0, cloud: 0, cloudSize: 1.05, wash: 0.05, ambient: 0.025, cellular: true, drift: 30, vignette: 0.015, stageLift: 0, dotScale: 1, linkAlpha: 1, linkWidth: 1, labelFrom: 1.6, labelSpan: 0.6, labelFont: [12.5, 12.5], labelDim: 1 },
}
