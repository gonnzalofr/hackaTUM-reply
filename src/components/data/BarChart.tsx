/**
 * BarChart: vertical bars, one series, over categories. Use it for "a comparison across categories" (accuracy per
 * concept, answers per lecture). It is shadcn's "Bar Chart" example (https://ui.shadcn.com/charts/bar) on
 * `@/components/ui/chart` (Recharts): bars with radius 8 (capped at 32px wide), no cursor, hairline grid, tooltip. Long
 * category labels are truncated with an ellipsis and carry the full text in an SVG `<title>`; none is ever hidden.
 * For several series, horizontal bars, stacks or value labels use SeriesBarChart.
 *
 * - `data`: `{ label, value }[]`; non-finite values are dropped. The y axis starts at 0 and extends below it for
 *   negative values (zero line); `yAxis` shows it (hidden by default, as in shadcn's examples).
 * - One accent (`tone`, default teal, `--chart-n`, never indigo; `bad` (red) only when every bar is bad). A single
 *   series needs no legend; name it in `title` and pass the same text as `label`.
 * - Card chrome as in shadcn's examples: `title`, `description` and `footer` (see ChartFooter) make it a Card with a
 *   header and footer; without them it is the bare chart.
 * - The chart is hidden from screen readers; one `sr-only` table repeats every value. `valueFormat` formats ticks,
 *   tooltip and table.
 * - Fills the width of its parent; `height` defaults to 200. Empty: `emptyLabel`. `loading`: a skeleton of the same
 *   height. All-zero data draws the axis and no bars.
 */
import { type ChartCardProps } from './chart-parts'
import { type DataTone, type Point } from './chart-utils'
import { singleSeries } from './chart-series'
import { SeriesBarChart } from './SeriesCharts'

export interface BarChartProps extends ChartCardProps {
  data?: readonly Point[]
  tone?: DataTone
  height?: number
  yAxis?: boolean
  valueFormat?: (n: number) => string
  /** Names the chart for screen readers and the tooltip, e.g. "Answers per lecture". */
  label?: string
  emptyLabel?: string
  loading?: boolean
  className?: string
}

export function BarChart({ data, tone, label = 'Bar chart', ...rest }: BarChartProps) {
  return <SeriesBarChart {...rest} {...singleSeries({ data, tone, label })} label={label} legend={false} />
}
