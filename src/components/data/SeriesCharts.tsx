/**
 * Multi-series cartesian charts on shadcn's chart (Recharts), the variety behind LineChart, AreaChart and BarChart:
 * SeriesAreaChart (default, stacked, 100%, step, gradient), SeriesBarChart (vertical, horizontal, grouped, stacked,
 * value labels, negatives), InteractiveBarChart (series toggle in the card header), SeriesLineChart (multiple series,
 * dots, step, value labels) and ComposedChart (bars, lines and areas on ONE shared axis).
 *
 * Input, the same for all of them:
 * - `series`: `{ key, label, tone? }[]` (see SeriesDef); the n-th series wears `--chart-n` unless `tone` says otherwise;
 *   at most 5 are drawn (never cycled: fold the rest into "Other").
 * - `data`: `Record<string, string | number>[]`, one row per x category, the category under `xKey` (default `label`)
 *   and one number per series key. A non-finite value is a gap; a row with no finite value is dropped.
 * - The y axis starts at zero and extends below it for negative values (a zero line is drawn then). Ticks take their
 *   decimals from the tick step. `valueFormat` formats the ticks, tooltip, value labels and table; omit it unless
 *   you need a unit ("%"): a format that rounds (`Math.round`) also rounds fractional ticks.
 * - One axis only: a ComposedChart line must share the bars' unit (a 7-day average, a target), never another scale.
 * - `legend` (default: on for 2 or more series) is HTML under the chart. Card chrome (`title`, `description`,
 *   `footer`) as in the other charts. The chart is aria-hidden; one sr-only table lists every series value.
 *   Empty: `emptyLabel`; `loading`: a skeleton of the same height.
 */
import { useId, useState } from 'react'
import { Area, Bar, CartesianGrid, ComposedChart as RechartsComposedChart, Line, LabelList, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { cn } from '@/lib/utils'
import { CategoryTick, ChartCard, type ChartCardProps, ChartEmpty, ChartFrame, ChartKey, ChartLoading, ChartTable } from './chart-parts'
import { cleanRows, isNum, type ResolvedSeries, resolveSeries, type SeriesDef, type SeriesRow, seriesConfigOf } from './chart-series'
import { formatNumber, niceScale, type Scale, tickFormat, tooManySeries } from './chart-utils'

export interface SeriesChartProps extends ChartCardProps {
  data?: readonly SeriesRow[]
  series: readonly SeriesDef[]
  /** The row field that holds the x category; default `label`. */
  xKey?: string
  height?: number
  /** Show the value axis (hidden by default, as in shadcn's examples). */
  yAxis?: boolean
  valueFormat?: (n: number) => string
  /** Names the chart for screen readers and the table, e.g. "Answers per day". */
  label?: string
  emptyLabel?: string
  loading?: boolean
  /** Default: shown for two or more series. */
  legend?: boolean
  className?: string
}

type Curve = 'monotone' | 'linear' | 'step'
type Mode = 'area' | 'line' | 'bar' | 'composed'

interface EngineProps extends SeriesChartProps {
  mode: Mode
  slot: string
  curve?: Curve
  stacked?: boolean
  expand?: boolean
  gradient?: boolean
  dots?: boolean
  valueLabels?: boolean
  horizontal?: boolean
  /** Internal ids of the series drawn; the table always lists every series (InteractiveBarChart). */
  visible?: readonly string[]
}

const percent = (n: number) => `${Math.round(n * 100)}%`

/** Value range of the rows: stacked series add up (positives and negatives apart), others are plain min/max. */
function extent(rows: readonly SeriesRow[], series: readonly ResolvedSeries[], stacked: boolean): [number, number] {
  let lo = 0
  let hi = 0
  for (const r of rows) {
    let pos = 0
    let neg = 0
    for (const s of series) {
      const v = r[s.id]
      if (!isNum(v)) continue
      if (stacked) {
        if (v >= 0) pos += v
        else neg += v
      } else {
        pos = Math.max(pos, v)
        neg = Math.min(neg, v)
      }
    }
    hi = Math.max(hi, pos)
    lo = Math.min(lo, neg)
  }
  return [lo, hi]
}

/** Tooltip row: swatch, series name (muted), value (tabular). Built here so a gap reads "—". */
function row(format: (n: number) => string, config: Record<string, { label?: React.ReactNode }>) {
  return function Row(value: unknown, name: unknown) {
    const key = String(name)
    const n = typeof value === 'number' ? value : Number(value)
    return (
      <>
        <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: `var(--color-${key})` }} />
        <span className="flex flex-1 items-center justify-between gap-4 leading-none">
          <span className="text-muted-foreground">{config[key]?.label ?? key}</span>
          <span className="tabular font-medium text-foreground">{Number.isFinite(n) ? format(n) : '—'}</span>
        </span>
      </>
    )
  }
}

function SeriesEngine({
  mode,
  slot,
  data,
  series: seriesIn,
  xKey = 'label',
  height: heightIn,
  yAxis = false,
  valueFormat,
  label = 'Chart',
  emptyLabel = 'No data yet',
  loading,
  legend,
  className,
  title,
  description,
  footer,
  toolbar,
  curve = 'monotone',
  stacked = false,
  expand = false,
  gradient = false,
  dots,
  valueLabels = false,
  horizontal = false,
  visible,
}: EngineProps) {
  const gradId = useId().replace(/:/g, '')
  const all = resolveSeries(seriesIn)
  const drawn = visible ? all.filter((s) => visible.includes(s.id)) : all
  const rows = cleanRows(data, all, xKey)
  const bars = mode === 'bar' || horizontal
  const height = heightIn ?? (horizontal ? Math.max(160, rows.length * (drawn.length > 1 ? 44 : 34) + 24) : 200)
  const stack = stacked || expand
  let body
  if (loading) body = <ChartLoading height={height} label={label} />
  else if (tooManySeries(seriesIn.length)) body = <ChartEmpty height={height} text={tooManySeries(seriesIn.length)!} label={label} />
  else if (rows.length === 0 || all.length === 0) body = <ChartEmpty height={height} text={emptyLabel} label={label} />
  else {
    const config = seriesConfigOf(all)
    const [lo, hi] = extent(rows, drawn, stack)
    const scale: Scale = expand ? { ticks: [0, 0.25, 0.5, 0.75, 1], step: 0.25, decimals: 2, domain: [0, 1] } : niceScale(lo, hi)
    const fmt = valueFormat ?? formatNumber
    const axisFmt = expand ? percent : (valueFormat ?? tickFormat(scale.decimals))
    const showLegend = legend ?? all.length > 1
    // categories are never hidden: bars always, lines and areas up to 12 rows (more: Recharts thins the ticks, the table keeps all)
    const few = bars || rows.length <= 12
    const kindOf = (s: ResolvedSeries) => (mode === 'composed' ? (s.kind ?? 'bar') : mode)
    const showDots = (n: number) => dots ?? n <= 14
    const valueAxis = { ticks: scale.ticks, domain: scale.domain, tickFormatter: axisFmt, tickLine: false, axisLine: false, tickMargin: 8, className: 'tabular' }
    const barCount = drawn.filter((s) => kindOf(s) === 'bar').length
    const labelPos = horizontal ? 'right' : 'top'
    const margin = horizontal ? { top: 4, right: valueLabels ? 36 : 8, bottom: 4, left: 4 } : { top: valueLabels ? 22 : 8, right: 12, left: yAxis ? 8 : 12 }
    const labels = (s: ResolvedSeries, inside: boolean) =>
      valueLabels ? <LabelList dataKey={s.id} position={inside ? 'center' : labelPos} offset={8} className={inside ? 'fill-background' : 'fill-foreground'} fontSize={12} formatter={(v: unknown) => (isNum(v) ? fmt(v) : '')} /> : null
    const nodes = drawn.map((s, i) => {
      const kind = kindOf(s)
      const color = `var(--color-${s.id})`
      if (kind === 'area') {
        return (
          <Area
            key={s.id}
            dataKey={s.id}
            type={curve}
            fill={gradient ? `url(#${gradId}-${s.id})` : color}
            fillOpacity={gradient ? 1 : 0.4}
            stroke={color}
            strokeWidth={2}
            stackId={stack ? 'a' : undefined}
            dot={dots || rows.length === 1 ? { fill: color } : false}
            activeDot={{ r: 5 }}
            connectNulls
            isAnimationActive={false}
          />
        )
      }
      if (kind === 'line') {
        return (
          <Line key={s.id} dataKey={s.id} type={curve} stroke={color} strokeWidth={2} dot={showDots(rows.length) ? { fill: color } : false} activeDot={{ r: 6 }} isAnimationActive={false}>
            {labels(s, false)}
          </Line>
        )
      }
      // bar: a stacked bar has its radius on the outer ends only; the 2px card-coloured stroke is the gap between segments
      const radius: number | [number, number, number, number] = stack ? (i === drawn.length - 1 ? (horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]) : 0) : barCount > 1 ? 4 : horizontal ? [0, 8, 8, 0] : 8
      return (
        <Bar
          key={s.id}
          dataKey={s.id}
          fill={color}
          radius={radius}
          maxBarSize={barCount > 1 && !stack ? 20 : 32}
          stackId={stack ? 'a' : undefined}
          stroke={stack ? 'var(--card)' : undefined}
          strokeWidth={stack ? 2 : 0}
          isAnimationActive={false}
        >
          {labels(s, stack)}
        </Bar>
      )
    })
    const zero = scale.domain[0] < 0 ? <ReferenceLine {...(horizontal ? { x: 0 } : { y: 0 })} stroke="var(--muted-foreground)" strokeOpacity={0.6} /> : null
    const tooltip = (
      <ChartTooltip
        cursor={false}
        content={<ChartTooltipContent indicator="dot" labelFormatter={(_, payload) => String(payload?.[0]?.payload?.[xKey] ?? '')} formatter={row(fmt, config)} />}
      />
    )
    body = (
      <div data-slot={slot}>
        <ChartFrame config={config} height={height} legend={showLegend ? <ChartKey items={all.map((s) => ({ label: s.label, color: s.color }))} /> : undefined}>
          <RechartsComposedChart
            data={rows}
            layout={horizontal ? 'vertical' : 'horizontal'}
            stackOffset={expand ? 'expand' : undefined}
            accessibilityLayer={false}
            margin={margin}
            barCategoryGap={bars ? '20%' : undefined}
          >
            {gradient && (
              <defs>
                {drawn.map((s) => (
                  <linearGradient key={s.id} id={`${gradId}-${s.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={`var(--color-${s.id})`} stopOpacity={0.8} />
                    <stop offset="95%" stopColor={`var(--color-${s.id})`} stopOpacity={0.1} />
                  </linearGradient>
                ))}
              </defs>
            )}
            <CartesianGrid vertical={horizontal} horizontal={!horizontal} />
            {horizontal ? (
              <>
                <XAxis type="number" hide={!yAxis} {...valueAxis} />
                <YAxis type="category" dataKey={xKey} width={176} tickLine={false} axisLine={false} interval={0} tick={<CategoryTick side="left" maxChars={27} />} />
              </>
            ) : (
              <>
                <XAxis
                  dataKey={xKey}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={bars ? 4 : 8}
                  {...(few
                    ? { interval: 0, tick: <CategoryTick /> }
                    : { interval: 'preserveStartEnd' as const, minTickGap: 16 })}
                  {...(mode === 'line' && few ? { padding: { left: 24, right: 24 } } : {})}
                />
                <YAxis hide={!yAxis} width="auto" {...valueAxis} />
              </>
            )}
            {tooltip}
            {nodes}
            {zero}
          </RechartsComposedChart>
        </ChartFrame>
        <ChartTable
          label={label}
          columns={all.map((s) => s.label)}
          rows={rows.map((r) => ({ label: String(r[xKey]), cells: all.map((s) => (isNum(r[s.id]) ? fmt(r[s.id] as number) : '—')) }))}
        />
      </div>
    )
  }
  return (
    <ChartCard title={title} description={description} footer={footer} toolbar={toolbar} className={className}>
      {body}
    </ChartCard>
  )
}

export interface SeriesAreaChartProps extends SeriesChartProps {
  /** `stacked` adds the series up; `expand` shows each series' share of the row total (100%). */
  variant?: 'default' | 'stacked' | 'expand'
  curve?: Curve
  /** Fade each fill from the line down (shadcn's gradient area). */
  gradient?: boolean
  /** Dots on the line; default off, and always on for a single row (an area of one point is a dot). */
  dots?: boolean
}

/** "How much, over time" for one or several series: default, stacked, 100% (expand), step, gradient. */
export function SeriesAreaChart({ variant = 'default', ...props }: SeriesAreaChartProps) {
  return <SeriesEngine {...props} mode="area" slot="series-area-chart" stacked={variant === 'stacked'} expand={variant === 'expand'} label={props.label ?? 'Area chart'} />
}

export interface SeriesBarChartProps extends SeriesChartProps {
  /** Bars lying down, categories on the left: for long concept names and rankings. */
  horizontal?: boolean
  /** Series stacked on one bar instead of grouped side by side. */
  stacked?: boolean
  /** The value on every bar: for a handful of bars only. */
  valueLabels?: boolean
}

/** "A comparison across categories": vertical or horizontal, grouped or stacked, with value labels, negatives. */
export function SeriesBarChart({ horizontal, ...props }: SeriesBarChartProps) {
  return <SeriesEngine {...props} mode="bar" horizontal={horizontal} slot="series-bar-chart" label={props.label ?? 'Bar chart'} />
}

export interface SeriesLineChartProps extends SeriesChartProps {
  curve?: Curve
  dots?: boolean
  valueLabels?: boolean
}

/** "A trend": one or several lines, with dots, stepped or curved, with value labels. */
export function SeriesLineChart(props: SeriesLineChartProps) {
  return <SeriesEngine {...props} mode="line" slot="series-line-chart" label={props.label ?? 'Line chart'} />
}

export interface ComposedChartProps extends SeriesChartProps {
  /** Per series `kind` ('bar' default, 'line', 'area') decides how it is drawn; all share ONE value axis. */
  curve?: Curve
  dots?: boolean
}

/** Bars plus a line (or area) on shared axes: answers per day with their 7-day average. Never two scales. */
export function ComposedChart(props: ComposedChartProps) {
  return <SeriesEngine {...props} mode="composed" slot="composed-chart" label={props.label ?? 'Composed chart'} />
}

export interface InteractiveBarChartProps extends SeriesChartProps {
  /** The series shown first; default the first. */
  defaultKey?: string
}

/**
 * shadcn's interactive bar chart: the card header holds one button per series (name and total); the chart draws the
 * selected one. Needs `title` or `description` to look right; the table still lists every series.
 */
export function InteractiveBarChart({ defaultKey, valueFormat, ...props }: InteractiveBarChartProps) {
  const all = resolveSeries(props.series)
  const [picked, setActive] = useState(all.find((s) => s.key === defaultKey)?.id)
  // a defaultKey that matches nothing, a series that arrives late or one that is dropped: fall back to the first series
  const active = all.some((s) => s.id === picked) ? picked : all[0]?.id
  const fmt = valueFormat ?? formatNumber
  const xKey = props.xKey ?? 'label'
  const rows = cleanRows(props.data, all, xKey)
  const toolbar = (
    <div role="group" aria-label="Series" className="flex divide-x divide-border overflow-hidden rounded-lg border border-border">
      {all.map((s) => {
        const total = rows.reduce((sum, r) => sum + (isNum(r[s.id]) ? (r[s.id] as number) : 0), 0)
        const on = s.id === active
        return (
          <button
            key={s.id}
            type="button"
            aria-pressed={on}
            data-active={on}
            onClick={() => setActive(s.id)}
            className={cn('flex min-w-28 flex-col items-start gap-0.5 px-4 py-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring', on ? 'bg-accent' : 'hover:bg-accent/50')}
          >
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="h-2 w-2 rounded-[2px]" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
            <span className="tabular text-lg leading-none font-semibold text-foreground">{fmt(total)}</span>
          </button>
        )
      })}
    </div>
  )
  return <SeriesEngine {...props} valueFormat={valueFormat} mode="bar" slot="interactive-bar-chart" label={props.label ?? 'Interactive bar chart'} visible={active ? [active] : []} legend={false} toolbar={toolbar} />
}
