/**
 * Shared helpers of the data-display components (src/components/data/): the series accents, number formatting and
 * "nice" axis ticks. No JSX, so the component files stay components-only (the tooltip row lives in SeriesCharts.tsx).
 *
 * Series accents: a data series wears ONE accent at a time and is limited to teal, blue and orange, plus an
 * explicit `bad` (red) for a series that means something going wrong. Green, yellow and red are not series tones:
 * with the concept-state colours (consolidated green, introduced yellow, struggling red) a series in those colours
 * would read as a concept state. Never indigo either, which is the action colour. `TONE` holds the Tailwind classes
 * of the plain-HTML components (StatTile, BarList, StateDistributionBar); `CHART_COLOR` holds the colour of the
 * shadcn-chart wrappers, which is the theme's `--chart-n` set (both themes, contrast-checked). Violet (`--chart-4`)
 * and pink (`--chart-5`) are for a second and third series in one chart: pass them to a ChartConfig yourself.
 */
import type { ChartConfig } from '@/components/ui/chart'

export type DataTone = 'teal' | 'blue' | 'orange' | 'bad'

export const TONE: Record<DataTone, { bg: string; wash: string; stroke: string; fill: string }> = {
  teal: { bg: 'bg-teal', wash: 'bg-teal/15', stroke: 'stroke-teal', fill: 'fill-teal' },
  blue: { bg: 'bg-blue', wash: 'bg-blue/15', stroke: 'stroke-blue', fill: 'fill-blue' },
  orange: { bg: 'bg-orange', wash: 'bg-orange/15', stroke: 'stroke-orange', fill: 'fill-orange' },
  bad: { bg: 'bg-red', wash: 'bg-red/15', stroke: 'stroke-red', fill: 'fill-red' },
}

/** What each tone paints in a shadcn chart: the theme's chart set; `bad` is the red token. */
export const CHART_COLOR: Record<DataTone, string> = {
  teal: 'var(--chart-1)',
  blue: 'var(--chart-2)',
  orange: 'var(--chart-3)',
  bad: 'var(--red)',
}

export type StateKey = 'consolidated' | 'introduced' | 'struggling' | 'upcoming'
export type StateCounts = Partial<Record<StateKey, number>>
/** Fixed left-to-right order of the concept states in every bar (see StateDistributionBar). */
export const STATE_ORDER: readonly StateKey[] = ['consolidated', 'introduced', 'struggling', 'upcoming']

/** One labelled value of a chart: `label` is the x category (a day, a concept), `value` the measure. */
export interface Point {
  label: string
  value: number
}

const full = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

/** In full under 10,000 (1,284; up to 2 decimals, 0.25), compact from there (12.9K). Non-finite input gives "—". */
export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  return Math.abs(n) >= 10_000 ? compact.format(n) : full.format(n)
}

/** Keep only points whose value is a finite number, so a bad row never produces NaN in the SVG. */
export function cleanPoints(data: readonly Point[] | undefined): Point[] {
  return (data ?? []).filter((d) => Number.isFinite(d.value))
}

/** The axis scale of a chart: round ticks on a 1, 2 or 5 step covering `min`..`max` and always zero (bars and areas are read from zero). */
export interface Scale {
  ticks: number[]
  /** Distance between two ticks. */
  step: number
  /** Decimals a tick label needs (0 for step 10, 1 for 0.5, 2 for 0.05). */
  decimals: number
  domain: [number, number]
}

/**
 * Round axis covering the data and zero: about `count` ticks on a 1, 2, 5 or 10 step. Negative values extend the axis
 * below zero (`Math.min(0, min)`). A flat or non-finite range gives 0..count.
 */
export function niceScale(min: number, max: number, count = 4): Scale {
  const lo = Number.isFinite(min) ? Math.min(0, min) : 0
  const hi = Number.isFinite(max) ? Math.max(0, max) : 0
  const span = hi - lo > 0 ? hi - lo : count
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const norm = raw / mag
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag
  const start = Math.floor(lo / step + 1e-9) * step
  const end = hi - lo > 0 ? Math.ceil(hi / step - 1e-9) * step : count * step
  const ticks: number[] = []
  for (let i = 0; start + i * step <= end + step / 1e6; i++) ticks.push(Number((start + i * step).toFixed(10)))
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
  return { ticks, step, decimals, domain: [ticks[0], ticks[ticks.length - 1]] }
}

/** Round axis from 0: about `count` ticks on a 1, 2, 5 or 10 step. A non-positive or non-finite max gives 0..count. */
export function niceTicks(max: number, count = 4): number[] {
  return niceScale(0, max, count).ticks
}

/** Tick label formatter with the decimals of the tick step (0.5 steps read 0.5, 1.0, never 1), thousands grouped. */
export function tickFormat(decimals: number): (n: number) => string {
  const f = new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  return (n) => f.format(n)
}

/** A tone for a series of a multi-series chart: the four single-series tones plus the chart set's 4th and 5th colours. */
export type SeriesTone = DataTone | 'violet' | 'pink'
export const SERIES_COLOR: Record<SeriesTone, string> = { ...CHART_COLOR, violet: 'var(--chart-4)', pink: 'var(--chart-5)' }
/** Series order of a multi-series chart when `tone` is not given: --chart-1 to --chart-5, never cycled. */
export const SERIES_ORDER: readonly SeriesTone[] = ['teal', 'blue', 'orange', 'violet', 'pink']
export const MAX_SERIES = SERIES_ORDER.length

/** What each concept state paints in a chart (the colours of StateDistributionBar; `@theme inline` has no `--color-state-*` variable). */
export const STATE_COLOR: Record<StateKey, string> = {
  consolidated: 'var(--green)',
  introduced: 'var(--yellow)',
  struggling: 'var(--red)',
  upcoming: 'var(--muted-foreground)',
}

/** One-series ChartConfig: the series is `value`, painted `var(--color-value)`, which resolves to a `--chart-n`. */
export function seriesConfig(label: string, tone: DataTone): ChartConfig {
  return { value: { label, color: CHART_COLOR[tone] } }
}

/** A series or slice colour: a series tone, a concept state (state colours), or by position `--chart-n` when absent. */
export function toneColor(tone: SeriesTone | StateKey | undefined, index: number): string {
  // never cycled: past the 5th position there is no colour (callers cap at MAX_SERIES and use distinctColors)
  if (tone === undefined) return SERIES_COLOR[SERIES_ORDER[Math.min(index, SERIES_ORDER.length - 1)]]
  return tone in STATE_COLOR ? STATE_COLOR[tone as StateKey] : SERIES_COLOR[tone as SeriesTone]
}

/**
 * One distinct colour per series (at most MAX_SERIES): an explicit tone keeps its colour the first time it is used; a
 * repeated or missing tone takes the next unused colour of --chart-1..5. Colours never cycle, so no two series match.
 */
export function distinctColors(tones: readonly (SeriesTone | StateKey | undefined)[]): string[] {
  const used = new Set<string>()
  const out: (string | undefined)[] = tones.map((t, i) => {
    if (t === undefined) return undefined
    const c = toneColor(t, i)
    if (used.has(c)) return undefined
    used.add(c)
    return c
  })
  const free = SERIES_ORDER.map((k) => SERIES_COLOR[k]).filter((c) => !used.has(c))
  return out.map((c) => c ?? free.shift() ?? 'var(--muted-foreground)')
}

/** The notice a multi-series chart shows instead of drawing more series than it has distinct colours. */
export function tooManySeries(count: number): string | null {
  if (count <= MAX_SERIES) return null
  if (import.meta.env?.DEV) console.warn(`[charts] ${count} series given; at most ${MAX_SERIES} are drawn. Group the rest or split the chart.`)
  return `Too many series (${count}): a chart shows at most ${MAX_SERIES}. Group the rest or split the chart.`
}
