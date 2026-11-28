/**
 * LineChart: one series over ordered categories (days, lectures). Use it for "a trend". It is shadcn's "Line Chart -
 * Dots" example (https://ui.shadcn.com/charts/line) on `@/components/ui/chart` (Recharts): dots, no cursor, tooltip
 * with the category and the value, hairline grid, no axis lines. `type` is `monotone` where the example uses
 * `natural`, so a curve never dips below the data.
 *
 * - `data`: `{ label, value }[]` in x order. Non-finite values are dropped. The y axis starts at 0 and extends below it
 *   for negative values (zero line); `yAxis` shows it (hidden by default, as in shadcn's examples). For several series
 *   use SeriesLineChart.
 * - One series, one accent (`tone`, default teal, painted from `--chart-n`, never indigo; `bad` is red). A single
 *   series needs no legend; name it in `title` and pass the same text as `label`.
 * - Card chrome as in shadcn's examples: `title`, `description` and `footer` (see ChartFooter) make it a Card with a
 *   header and footer; without them it is the bare chart.
 * - The chart is hidden from screen readers; one `sr-only` table repeats every value. `valueFormat` formats ticks,
 *   tooltip and table; without it ticks take their decimals from the tick step (0.5, 1.0) and values show up to 2.
 * - Fills the width of its parent; `height` defaults to 200. Empty (no finite points): `emptyLabel`. `loading`: a
 *   skeleton of the same height.
 */
import { type ChartCardProps } from './chart-parts'
import { singleSeries } from './chart-series'
import { type DataTone, type Point } from './chart-utils'
import { SeriesAreaChart, SeriesLineChart } from './SeriesCharts'

export interface LineChartProps extends ChartCardProps {
  data?: readonly Point[]
  tone?: DataTone
  height?: number
  /** Show the y axis (hidden by default, as in shadcn's examples). */
  yAxis?: boolean
  valueFormat?: (n: number) => string
  /** Names the chart for screen readers and the tooltip, e.g. "Answers per day". */
  label?: string
  emptyLabel?: string
  loading?: boolean
  className?: string
}

export function LineChart({ data, tone, label = 'Line chart', ...rest }: LineChartProps) {
  return <SeriesLineChart {...rest} {...singleSeries({ data, tone, label })} label={label} legend={false} />
}

/** Area variant of LineChart (kept here so both share `singleSeries`). */
export function AreaOfPoints({ data, tone, label = 'Area chart', ...rest }: LineChartProps) {
  return <SeriesAreaChart {...rest} {...singleSeries({ data, tone, label })} label={label} legend={false} />
}
