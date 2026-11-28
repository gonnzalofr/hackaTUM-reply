/**
 * PieChart: how a whole splits into parts (time spent per mode, which misconception was picked). Shadcn's pie
 * examples (https://ui.shadcn.com/charts/pie) on `@/components/ui/chart` (Recharts): pie, donut with the total in the
 * centre, slice labels, legend, and an interactive variant.
 *
 * - `data`: `{ label, value, tone? }[]`; non-finite and negative values are dropped, as are slices of zero. A slice
 *   takes its colour from `tone`: a series tone (`teal`, `blue`, `orange`, `violet`, `pink`, `bad`) or a concept
 *   STATE (`consolidated`, `introduced`, `struggling`, `upcoming`: the state colours, for shares of concept states);
 *   without it the n-th slice wears `--chart-n`. More than 5 slices: the 4 largest stay, the rest fold into "Other".
 *   A pie reads at 2 to 5 parts; use BarChart or BarList beyond that.
 * - `donut` (a ring) with the total and `totalLabel` ("answers") in the middle; `labels`: `none`, `value` or `name`
 *   printed outside each slice; `legend` (default on) under the chart.
 * - `interactive`: pick a slice (click it, or its button under the chart, which is keyboard reachable): it grows and
 *   its name, value and share show in the middle of a donut, or in a caption under a plain pie.
 * - Slices are separated by a 2px card-coloured stroke. The chart is aria-hidden; one sr-only table lists value and
 *   share per slice. Card chrome, `emptyLabel`, `loading` as in the other charts. Square, at most 250px tall.
 */
import { useState } from 'react'
import { Label, Pie, type PieLabelRenderProps, PieChart as RechartsPieChart, Sector } from 'recharts'
import { ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { cn } from '@/lib/utils'
import { ChartCard, type ChartCardProps, ChartEmpty, ChartFrame, ChartKey, ChartLoading, ChartTable } from './chart-parts'
import { isNum } from './chart-series'
import { formatNumber, type SeriesTone, type StateKey, toneColor } from './chart-utils'

export interface PieSlice {
  label: string
  value: number
  tone?: SeriesTone | StateKey
}

export interface PieChartProps extends ChartCardProps {
  data?: readonly PieSlice[]
  donut?: boolean
  /** Small text under the total in the middle of a donut, e.g. "answers". Default "Total". */
  totalLabel?: string
  labels?: 'none' | 'value' | 'name'
  legend?: boolean
  interactive?: boolean
  /** Slice selected first (index); interactive only. */
  defaultIndex?: number
  height?: number
  valueFormat?: (n: number) => string
  label?: string
  emptyLabel?: string
  loading?: boolean
  className?: string
}

const MAX_SLICES = 5
interface Slice extends PieSlice {
  key: string
  fill: string
  /** The folded remainder of a pie of more than 5 slices (set by `prepare`, never matched by label). */
  other?: boolean
}
/** Valid slices with colours; beyond 5 the smallest fold into one muted "Other". */
function prepare(data: readonly PieSlice[] | undefined): Slice[] {
  let slices = (data ?? []).filter((d) => isNum(d.value) && d.value > 0)
  if (slices.length > MAX_SLICES) {
    const keep = new Set([...slices].sort((a, b) => b.value - a.value).slice(0, MAX_SLICES - 1))
    const rest = slices.filter((s) => !keep.has(s)).reduce((sum, s) => sum + s.value, 0)
    const kept = slices.filter((s) => keep.has(s)).map((s, i) => ({ ...s, key: `s${i}`, fill: toneColor(s.tone, i) }))
    return [...kept, { label: 'Other', value: rest, key: `s${kept.length}`, fill: 'var(--muted-foreground)', other: true }]
  }
  return slices.map((s, i) => ({ ...s, key: `s${i}`, fill: toneColor(s.tone, i) }))
}

export function PieChart({
  data,
  donut = false,
  totalLabel = 'Total',
  labels = 'none',
  legend = true,
  interactive = false,
  defaultIndex = 0,
  height = 250,
  valueFormat = formatNumber,
  label = 'Pie chart',
  emptyLabel = 'No data yet',
  loading,
  className,
  title,
  description,
  footer,
}: PieChartProps) {
  const slices = prepare(data)
  const [picked, setPicked] = useState(Math.max(defaultIndex, 0))
  // data can shrink under a pick: clamp once and use it for the centre, the grown sector and aria-pressed
  const sel = Math.max(Math.min(picked, slices.length - 1), 0)
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  const share = (v: number) => `${Math.round((v / total) * 100)}%`
  let body
  if (loading) body = <ChartLoading height={height} label={label} />
  else if (slices.length === 0) body = <ChartEmpty height={height} text={emptyLabel} label={label} />
  else {
    const size = Math.min(height, 250)
    const outer = size * (labels === 'none' ? 0.4 : 0.32)
    const inner = donut ? outer * 0.62 : 0
    const active = interactive ? slices[sel] : undefined
    const config = Object.fromEntries(slices.map((s) => [s.key, { label: s.label, color: s.fill }]))
    const centre = (
      <Label
        content={({ viewBox }) =>
          viewBox && 'cx' in viewBox && 'cy' in viewBox ? (
            <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
              <tspan x={viewBox.cx} y={(viewBox.cy ?? 0) - 6} className="tabular fill-foreground text-3xl font-semibold">
                {valueFormat(active ? active.value : total)}
              </tspan>
              <tspan x={viewBox.cx} y={(viewBox.cy ?? 0) + 16} className="fill-muted-foreground text-sm">
                {active ? `${active.label} · ${share(active.value)}` : totalLabel}
              </tspan>
            </text>
          ) : null
        }
      />
    )
    body = (
      <div data-slot={interactive ? 'interactive-pie-chart' : 'pie-chart'}>
        <ChartFrame
          config={config}
          height={height}
          width={height}
          className="mx-auto aspect-square max-w-full"
          legend={legend && !interactive ? <ChartKey items={slices.map((s) => ({ label: s.label, color: s.fill }))} /> : undefined}
        >
          <RechartsPieChart accessibilityLayer={false} margin={{ top: 16, right: 16, bottom: 16, left: 16 }}>
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  hideLabel
                  formatter={(value, name, item) => (
                    <>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: item?.payload?.fill }} />
                      <span className="flex flex-1 items-center justify-between gap-4 leading-none">
                        <span className="text-muted-foreground">{String(name)}</span>
                        <span className="tabular font-medium text-foreground">
                          {valueFormat(Number(value))} · {share(Number(value))}
                        </span>
                      </span>
                    </>
                  )}
                />
              }
            />
            <Pie
              data={slices}
              dataKey="value"
              nameKey="label"
              innerRadius={inner}
              outerRadius={outer}
              stroke="var(--card)"
              strokeWidth={2}
              isAnimationActive={false}
              onClick={interactive ? (_, i) => setPicked(i) : undefined}
              shape={interactive ? (props, i) => <Sector {...props} outerRadius={(props.outerRadius ?? outer) + (i === sel ? 8 : 0)} className="cursor-pointer" /> : undefined}
              label={
                labels === 'none'
                  ? false
                  : (p: PieLabelRenderProps) => (
                      <text x={p.x} y={p.y} textAnchor={p.textAnchor} dominantBaseline="central" className="tabular fill-foreground text-xs">
                        {labels === 'name' ? String(p.name ?? '') : valueFormat(Number(p.value))}
                      </text>
                    )
              }
              labelLine={false}
            >
              {donut ? centre : null}
            </Pie>
          </RechartsPieChart>
        </ChartFrame>
        {interactive && !donut && active && (
          <p className="pt-2 text-center text-sm text-muted-foreground" aria-live="polite">
            <span className="font-medium text-foreground">{active.label}</span> · <span className="tabular">{valueFormat(active.value)}</span> · {share(active.value)}
          </p>
        )}
        {interactive && (
          <div role="group" aria-label={`${label}: pick a slice`} className="flex flex-wrap justify-center gap-1.5 pt-3">
            {slices.map((s, i) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={i === sel}
                onClick={() => setPicked(i)}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
                  i === sel && 'bg-accent text-foreground',
                )}
              >
                <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: s.fill }} />
                {s.label}
              </button>
            ))}
          </div>
        )}
        <ChartTable label={label} categoryName="Slice" columns={[label, 'Share']} rows={slices.map((s) => ({ label: s.label, cells: [valueFormat(s.value), share(s.value)] }))} />
      </div>
    )
  }
  return (
    <ChartCard title={title} description={description} footer={footer} className={className} centered>
      {body}
    </ChartCard>
  )
}
