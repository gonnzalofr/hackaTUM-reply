/**
 * SeriesRadarChart: several profiles on the same concept axes (one student against the class average). Same look as
 * RadarChart (shadcn's radar examples) with one `Radar` per series.
 *
 * - `data`: one row per axis, the axis name under `xKey` (default `label`) and one number per series key;
 *   `series`: `{ key, label, tone? }[]` (at most 5; `--chart-n` in order). Three or more rows are needed, fewer show
 *   the empty state with the reason.
 * - `max` is the radius of the outer ring (default 100): values are drawn on 0..max, clamped to it. A `max` of 0 or
 *   less, or a non-finite one, falls back to the largest value.
 * - `grid`: `polygon` rings (default), `circle` rings, or `lines` (spokes only). `filled` (default true) fills each
 *   profile (30% for several series so they stay readable); false draws outlines only. `dots` (default true).
 * - `legend` defaults to on for two or more series. Card chrome, empty and loading states, the sr-only table (with the
 *   real, unclamped values) as in the other charts. Square, at most 250px tall, centred.
 */
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart as RechartsRadarChart } from 'recharts'
import { ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { ChartCard, type ChartCardProps, ChartEmpty, ChartFrame, ChartKey, ChartLoading, ChartTable } from './chart-parts'
import { tooManySeries } from './chart-utils'
import { cleanRows, isNum, resolveSeries, type SeriesDef, type SeriesRow, seriesConfigOf } from './chart-series'

/** Break a concept title into lines of at most `max` characters (a single longer word is cut with an ellipsis). */
function wrapLabel(text: string, max = 10): string[] {
  const lines: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const w = word.length > max + 2 ? `${word.slice(0, max + 1)}…` : word
    const last = lines[lines.length - 1]
    if (last !== undefined && last.length + 1 + w.length <= max) lines[lines.length - 1] = `${last} ${w}`
    else lines.push(w)
  }
  return lines.slice(0, 3)
}

/** Axis label: wrapped so the left and right ones are not clipped by the chart edge, the full title in an SVG tooltip. */
function AxisTick({ x = 0, y = 0, textAnchor, payload }: { x?: number; y?: number; textAnchor?: 'start' | 'middle' | 'end' | 'inherit'; payload?: { value?: string } }) {
  const full = String(payload?.value ?? '')
  const lines = wrapLabel(full)
  return (
    <text x={x} y={y} textAnchor={textAnchor} className="fill-muted-foreground text-xs">
      <title>{full}</title>
      {lines.map((line, i) => (
        <tspan key={i} x={x} dy={i === 0 ? `${0.35 - (lines.length - 1) * 0.6}em` : '1.2em'}>
          {line}
        </tspan>
      ))}
    </text>
  )
}

const percent = (n: number) => `${Math.round(n)}%`

export interface SeriesRadarChartProps extends ChartCardProps {
  data?: readonly SeriesRow[]
  series: readonly SeriesDef[]
  xKey?: string
  height?: number
  max?: number
  grid?: 'polygon' | 'circle' | 'lines'
  filled?: boolean
  dots?: boolean
  valueFormat?: (n: number) => string
  label?: string
  emptyLabel?: string
  loading?: boolean
  legend?: boolean
  className?: string
}

/** Fewer axes than this is not a shape. */
export const MIN_RADAR_AXES = 3

export function SeriesRadarChart({
  data,
  series: seriesIn,
  xKey = 'label',
  height = 250,
  max = 100,
  grid = 'polygon',
  filled = true,
  dots = true,
  valueFormat = percent,
  label = 'Radar chart',
  emptyLabel = 'No data yet',
  loading,
  legend,
  className,
  title,
  description,
  footer,
}: SeriesRadarChartProps) {
  const series = resolveSeries(seriesIn)
  const rows = cleanRows(data, series, xKey)
  let body
  if (loading) body = <ChartLoading height={height} label={label} />
  else if (tooManySeries(seriesIn.length)) body = <ChartEmpty height={height} text={tooManySeries(seriesIn.length)!} label={label} />
  else if (rows.length === 0 || series.length === 0) body = <ChartEmpty height={height} text={emptyLabel} label={label} />
  else if (rows.length < MIN_RADAR_AXES) body = <ChartEmpty height={height} text={`Needs ${MIN_RADAR_AXES} or more concepts for a profile`} label={label} />
  else {
    const config = seriesConfigOf(series)
    // max <= 0 or non-finite: fall back to the largest value (100 when there is none)
    const top = isNum(max) && max > 0 ? max : Math.max(0, ...rows.flatMap((r) => series.map((s) => r[s.id]).filter(isNum))) || 100
    const drawn = rows.map((r) => ({ ...r, ...Object.fromEntries(series.map((s) => [s.id, isNum(r[s.id]) ? Math.min(Math.max(r[s.id] as number, 0), top) : null])) }))
    const showLegend = legend ?? series.length > 1
    body = (
      <div data-slot="radar-chart">
        <ChartFrame config={config} height={height} width={height} className="mx-auto aspect-square max-w-full" legend={showLegend ? <ChartKey items={series.map((s) => ({ label: s.label, color: s.color }))} /> : undefined}>
          <RechartsRadarChart data={drawn} accessibilityLayer={false} margin={{ top: 24, right: 56, bottom: 24, left: 56 }}>
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  indicator="dot"
                  labelFormatter={(_, payload) => String(payload?.[0]?.payload?.[xKey] ?? '')}
                  formatter={(value, name) => (
                    <>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: `var(--color-${String(name)})` }} />
                      <span className="flex flex-1 items-center justify-between gap-4 leading-none">
                        <span className="text-muted-foreground">{config[String(name)]?.label ?? String(name)}</span>
                        <span className="tabular font-medium text-foreground">{isNum(Number(value)) ? valueFormat(Number(value)) : '—'}</span>
                      </span>
                    </>
                  )}
                />
              }
            />
            <PolarAngleAxis dataKey={xKey} tick={<AxisTick />} />
            {grid === 'lines' ? <PolarGrid polarRadius={[]} /> : <PolarGrid gridType={grid === 'circle' ? 'circle' : 'polygon'} />}
            <PolarRadiusAxis domain={[0, top]} tick={false} tickLine={false} axisLine={false} />
            {series.map((s) => (
              <Radar
                key={s.id}
                dataKey={s.id}
                fill={`var(--color-${s.id})`}
                fillOpacity={filled ? (series.length > 1 ? 0.3 : 0.6) : 0}
                stroke={`var(--color-${s.id})`}
                strokeWidth={2}
                dot={dots ? { r: 4, fillOpacity: 1 } : false}
                isAnimationActive={false}
              />
            ))}
          </RechartsRadarChart>
        </ChartFrame>
        <ChartTable
          label={label}
          columns={series.map((s) => s.label)}
          rows={rows.map((r) => ({ label: String(r[xKey]), cells: series.map((s) => (isNum(r[s.id]) ? valueFormat(r[s.id] as number) : '—')) }))}
        />
      </div>
    )
  }
  return (
    <ChartCard title={title} description={description} footer={footer} className={className} centered>
      {body}
    </ChartCard>
  )
}
