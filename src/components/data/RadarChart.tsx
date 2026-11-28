/**
 * RadarChart: one student's profile across concepts. It is shadcn's "Radar Chart - Dots" example
 * (https://ui.shadcn.com/charts/radar) on `@/components/ui/chart` (Recharts): polygon grid, 60% fill, a dot per axis,
 * centred card header. One axis per concept (`label` = the concept title), the value on each axis is 0 to 100 (a
 * mastery percentage) unless `max` says otherwise (`max` is the radius of the outer ring: 40% mastery stays at 40%).
 * Needs three or more concepts to be a shape; with fewer it shows the empty state with that reason (use BarList).
 * For several series (a student against the class average) use SeriesRadarChart.
 *
 * - One series, one accent (`tone`, default teal, `--chart-n`, never indigo). Concept STATES are not a radar's job:
 *   use StateDistributionBar or the state tokens for those.
 * - Card chrome as in shadcn's examples: `title`, `description` and `footer` (see ChartFooter).
 * - The chart is hidden from screen readers; one `sr-only` table repeats every value. `valueFormat` formats the
 *   tooltip and the table (default `62%`).
 * - Axis labels wrap to lines of 10 characters (the full title is an SVG tooltip on the label). Square, at most 250px tall, centred; `height` sets that maximum. Empty (no finite values): `emptyLabel`.
 *   `loading`: a skeleton of the same height.
 */
import type { ChartCardProps } from './chart-parts'
import { type DataTone, type Point } from './chart-utils'
import { singleSeries } from './chart-series'
import { SeriesRadarChart } from './RadarSeries'

export interface RadarChartProps extends ChartCardProps {
  data?: readonly Point[]
  tone?: DataTone
  height?: number
  /** Top of every axis; default 100. */
  max?: number
  valueFormat?: (n: number) => string
  /** Names the chart for screen readers and the tooltip, e.g. "Sam's mastery". */
  label?: string
  emptyLabel?: string
  loading?: boolean
  className?: string
}

export function RadarChart({ data, tone, label = 'Radar chart', ...rest }: RadarChartProps) {
  return <SeriesRadarChart {...rest} {...singleSeries({ data, tone, label })} label={label} legend={false} />
}
