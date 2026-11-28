/**
 * Sparkline: a tiny trend line with no axes and no tooltip, for a stat tile or a table row. Built on shadcn's chart
 * (`@/components/ui/chart`), fixed size (default 88 x 28), 2px line, optional end dot. One accent at a time (`--chart-n`),
 * never indigo. Fewer than two finite values draw a flat hairline instead of a line. The exact numbers belong to the
 * caller's label; give `ariaLabel` ("Answers per day, last 7 days: 12 to 31") or the sparkline is decorative.
 */
import { Line, LineChart as RechartsLineChart } from 'recharts'
import { ChartContainer } from '@/components/ui/chart'
import { cn } from '@/lib/utils'
import { seriesConfig, type DataTone } from './chart-utils'

export interface SparklineProps {
  data: readonly number[]
  tone?: DataTone
  width?: number
  height?: number
  endDot?: boolean
  ariaLabel?: string
  className?: string
}

export function Sparkline({ data, tone = 'teal', width = 88, height = 28, endDot = true, ariaLabel, className }: SparklineProps) {
  const vals = data.filter((v) => Number.isFinite(v))
  const a11y = ariaLabel ? { role: 'img' as const, 'aria-label': ariaLabel } : { 'aria-hidden': true as const }
  if (vals.length < 2) {
    return (
      <svg width={width} height={height} className={cn('shrink-0', className)} data-slot="sparkline" {...a11y}>
        <line x1={5} x2={width - 5} y1={height / 2} y2={height / 2} className="stroke-border" strokeWidth={1} />
      </svg>
    )
  }
  const rows = vals.map((value, i) => ({ i, value }))
  const last = rows.length - 1
  return (
    <div className={cn('shrink-0', className)} style={{ width, height }} data-slot="sparkline" {...a11y}>
      <ChartContainer config={seriesConfig('Value', tone)} initialDimension={{ width, height }} className="aspect-auto size-full justify-start">
        <RechartsLineChart data={rows} accessibilityLayer={false} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
          <Line
            dataKey="value"
            type="linear"
            stroke="var(--color-value)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={endDot ? ({ index, ...p }) => (index === last ? <circle key={index} cx={p.cx} cy={p.cy} r={4} fill="var(--color-value)" stroke="var(--surface-2)" strokeWidth={2} /> : <g key={index} />) : false}
            isAnimationActive={false}
          />
        </RechartsLineChart>
      </ChartContainer>
    </div>
  )
}
