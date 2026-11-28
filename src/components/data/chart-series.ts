/**
 * Shared types and helpers of the multi-series charts: the `series` definition, tones in series order, the
 * ChartConfig of a series set, row cleaning and the category tick that truncates long labels instead of hiding them.
 * No chart is drawn here; CategoryTick is in chart-parts.tsx; see SeriesCharts.tsx (cartesian), PieChart.tsx, RadarSeries.tsx and RadialCharts.tsx.
 */
import type { ChartConfig } from '@/components/ui/chart'
import { cleanPoints, type DataTone, distinctColors, MAX_SERIES, type Point, type SeriesTone, type StateKey } from './chart-utils'

/**
 * One series of a multi-series chart. `key` is the field of every `data` row that holds its value; any string works
 * (dots, spaces, slashes, duplicates): the charts map each series to an internal safe id (`s0`, `s1`, ...) for the
 * CSS variable `--color-<id>`, the Recharts data key and the gradient id. `tone` is optional: the
 * n-th series takes `--chart-n` (teal, blue, orange, violet, pink), never cycled, so at most 5 series are drawn. A
 * concept STATE (`consolidated`, `introduced`, `struggling`, `upcoming`) as tone paints the state colour: use it
 * for series that are concept states (students per state), never otherwise.
 * `kind` only matters in ComposedChart.
 */
export interface SeriesDef {
  key: string
  label: string
  tone?: SeriesTone | StateKey
  kind?: 'bar' | 'line' | 'area'
}

/** One row of multi-series data: the x category under `xKey` (default `label`) and one number per series key. */
export type SeriesRow = Record<string, string | number | null | undefined>

export interface ResolvedSeries extends SeriesDef {
  /** Internal safe key (`s${index}`, unique even when two series share a `key`): the cleaned rows hold the value under it. */
  id: string
  color: string
}

/**
 * At most MAX_SERIES series, each with a distinct colour (explicit tone first, else the next unused --chart-n).
 * Callers show `tooManySeries(series.length)` instead of drawing when there are more.
 */
export function resolveSeries(series: readonly SeriesDef[]): ResolvedSeries[] {
  const kept = series.slice(0, MAX_SERIES)
  const colors = distinctColors(kept.map((s) => s.tone))
  return kept.map((s, i) => ({ ...s, id: `s${i}`, color: colors[i] }))
}

export function seriesConfigOf(series: readonly ResolvedSeries[]): ChartConfig {
  return Object.fromEntries(series.map((s) => [s.id, { label: s.label, color: s.color }]))
}

export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * Rows with a category and at least one finite value; a non-finite value is blanked (a gap, never NaN in the SVG).
 * The value of each series is read under its original `key` and stored under its internal `id`.
 */
export function cleanRows(data: readonly SeriesRow[] | undefined, series: readonly ResolvedSeries[], xKey: string): SeriesRow[] {
  const out: SeriesRow[] = []
  for (const row of data ?? []) {
    if (row[xKey] === undefined || row[xKey] === null) continue
    const next: SeriesRow = { ...row, [xKey]: String(row[xKey]) }
    let any = false
    for (const s of series) {
      const v = row[s.key]
      if (isNum(v)) {
        any = true
        next[s.id] = v
      } else next[s.id] = null
    }
    if (any) out.push(next)
  }
  return out
}

/** Longest string a tick may print: `ellipsis` after `max - 1` characters. */
export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`
}

/** One-series input of the multi-series charts: `{label, value}` rows and a single `value` series. */
export function singleSeries({ data, tone = 'teal', label }: { data?: readonly Point[]; tone?: DataTone; label: string }) {
  return { data: cleanPoints(data).map((p) => ({ label: p.label, value: p.value })), series: [{ key: 'value', label, tone }] }
}
