/**
 * RadialChart: one share of a whole as a ring, for a single number like "17 of 72 consolidated". It is shadcn's
 * "Radial Chart - Text" example (https://ui.shadcn.com/charts/radial) on `@/components/ui/chart` (Recharts): a thin
 * ring swept clockwise over a muted track, the value large in the middle, the caption under it.
 *
 * - `value` of `total` (non-finite or `total <= 0` gives the empty state). One accent (`tone`, default teal,
 *   `--chart-n`, never indigo). For a split into several parts use StateDistributionBar, not a radial.
 * - `caption`: the small text under the value, e.g. "consolidated"; the centre reads `value` and `of {total}`.
 * - Card chrome as in shadcn's examples: `title`, `description`, `footer` (see ChartFooter), centred header.
 * - The ring is hidden from screen readers; the text beside it states value and total. Square, at most 250px tall.
 */
import { Label, PolarGrid, PolarRadiusAxis, RadialBar, RadialBarChart } from 'recharts'
import { ChartCard, type ChartCardProps, ChartEmpty, ChartFrame, ChartLoading } from './chart-parts'
import { type DataTone, formatNumber, seriesConfig } from './chart-utils'

export interface RadialChartProps extends ChartCardProps {
  value?: number
  total?: number
  caption?: string
  tone?: DataTone
  height?: number
  /** Names the chart for screen readers, e.g. "Students consolidated". */
  label?: string
  emptyLabel?: string
  loading?: boolean
  className?: string
}

export function RadialChart({ value, total, caption, tone = 'teal', height = 250, label = 'Radial chart', emptyLabel = 'No data yet', loading, className, title, description, footer }: RadialChartProps) {
  const ok = value !== undefined && total !== undefined && Number.isFinite(value) && Number.isFinite(total) && total > 0
  let body
  if (loading) body = <ChartLoading height={height} label={label} />
  else if (!ok) body = <ChartEmpty height={height} text={emptyLabel} label={label} />
  else {
    const config = seriesConfig(label, tone)
    const v = Math.min(Math.max(value, 0), total)
    const share = v / total
    const size = Math.min(height, 250)
    const outer = size * 0.36
    body = (
      <div data-slot="radial-chart" role="img" aria-label={`${label}: ${formatNumber(v)} of ${formatNumber(total)}${caption ? ` ${caption}` : ''}`}>
        <ChartFrame config={config} height={height} width={height} className="mx-auto aspect-square max-w-full">
          <RadialBarChart data={[{ key: 'value', value: v, fill: 'var(--color-value)' }]} startAngle={90} endAngle={90 - 360 * share} outerRadius={outer + 10} innerRadius={outer}>
            <PolarGrid gridType="circle" radialLines={false} stroke="none" className="first:fill-muted last:fill-surface-2" polarRadius={[outer + 10, outer]} />
            <RadialBar dataKey="value" background cornerRadius={10} isAnimationActive={false} />
            <PolarRadiusAxis tick={false} tickLine={false} axisLine={false}>
              <Label
                content={({ viewBox }) =>
                  viewBox && 'cx' in viewBox && 'cy' in viewBox ? (
                    <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                      <tspan x={viewBox.cx} y={viewBox.cy} className="tabular fill-foreground text-3xl font-semibold">
                        {formatNumber(v)}
                      </tspan>
                      <tspan x={viewBox.cx} y={(viewBox.cy ?? 0) + 22} className="fill-muted-foreground text-sm">
                        {`of ${formatNumber(total)}${caption ? ` ${caption}` : ''}`}
                      </tspan>
                    </text>
                  ) : null
                }
              />
            </PolarRadiusAxis>
          </RadialBarChart>
        </ChartFrame>
      </div>
    )
  }
  return (
    <ChartCard title={title} description={description} footer={footer} className={className} centered>
      {body}
    </ChartCard>
  )
}
