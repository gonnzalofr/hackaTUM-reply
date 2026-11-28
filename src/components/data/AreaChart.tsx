/**
 * AreaChart: shadcn's "Area Chart" example (https://ui.shadcn.com/charts/area): a filled trend, 40% fill, line
 * tooltip with the category. Use it for "how much, over time" (volume, cumulative answers); use
 * LineChart when the line itself is the message. Same props and behaviour as LineChart (see there).
 */
import { AreaOfPoints, type LineChartProps } from './LineChart'

export type AreaChartProps = LineChartProps

export function AreaChart(props: AreaChartProps) {
  return <AreaOfPoints {...props} />
}
