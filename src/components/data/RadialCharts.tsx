/**
 * Radial charts beyond RadialChart ("17 of 72"): shadcn's radial examples (https://ui.shadcn.com/charts/radial) on
 * `@/components/ui/chart` (Recharts).
 *
 * - `RadialProgress`: one ring, `value` of `max` (default 100), the centre label in the middle ("72%" by default,
 *   `centerLabel` and `caption` override). `tone` is a series tone or a concept state.
 * - `StackedRadialChart`: one half ring split into `items` (`{ key, label, value, tone? }`), the total in the centre:
 *   the parts of one whole (answers: correct, partly, wrong). `max` leaves the ring partly empty.
 * - `RadialBarList`: one concentric ring per item (`{ key, label, value, tone? }`), each against `max` (default 100):
 *   several shares of the same kind side by side (mastery per concept). At most 5 rings.
 * - Tones: series tones in order (`--chart-n`), or concept states for state shares; items have no other colour.
 * - The ring is aria-hidden; `RadialProgress` states its value in an aria-label, the others in one sr-only table.
 *   Card chrome (centred), `emptyLabel`, `loading`, `height` (square, at most 250px; the half ring is 2:1) as elsewhere.
 */
import { Label, PolarAngleAxis, PolarGrid, PolarRadiusAxis, RadialBar, RadialBarChart } from 'recharts'
import { ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { ChartCard, type ChartCardProps, ChartEmpty, ChartFrame, ChartKey, ChartLoading, ChartTable } from './chart-parts'
import { isNum } from './chart-series'
import { distinctColors, formatNumber, MAX_SERIES, type SeriesTone, type StateKey, toneColor, tooManySeries } from './chart-utils'

export interface RadialItem {
  key: string
  label: string
  value: number
  tone?: SeriesTone | StateKey
}

interface Common extends ChartCardProps {
  height?: number
  valueFormat?: (n: number) => string
  label?: string
  emptyLabel?: string
  loading?: boolean
  className?: string
}

const prep = (items: readonly RadialItem[] | undefined) =>
  (items ?? [])
    .filter((it) => isNum(it.value) && it.value >= 0)
    .slice(0, MAX_SERIES)
    // `id` is the internal safe key (CSS variable, Recharts data key): `key` may be any string, even a duplicate
    .map((it, i, kept) => ({ ...it, id: `r${i}`, fill: distinctColors(kept.map((k) => k.tone))[i] }))

const swatch = (color: string | undefined) => <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: color }} />

function centreText(main: string, sub: string | undefined, dy = 0) {
  return (
    <Label
      content={({ viewBox }) =>
        viewBox && 'cx' in viewBox && 'cy' in viewBox ? (
          <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
            <tspan x={viewBox.cx} y={(viewBox.cy ?? 0) + dy - (sub ? 6 : 0)} className="tabular fill-foreground text-3xl font-semibold">
              {main}
            </tspan>
            {sub && (
              <tspan x={viewBox.cx} y={(viewBox.cy ?? 0) + dy + 16} className="fill-muted-foreground text-sm">
                {sub}
              </tspan>
            )}
          </text>
        ) : null
      }
    />
  )
}

export interface RadialProgressProps extends Common {
  value?: number
  max?: number
  tone?: SeriesTone | StateKey
  /** Text in the middle; default the value as a percentage of `max`. */
  centerLabel?: string
  caption?: string
}

/** A progress ring with its label in the middle: "72%" ready, a score, a completion. */
export function RadialProgress({ value, max = 100, tone = 'teal', centerLabel, caption, height = 250, valueFormat = formatNumber, label = 'Progress', emptyLabel = 'No data yet', loading, className, title, description, footer }: RadialProgressProps) {
  const ok = isNum(value) && isNum(max) && max > 0
  let body
  if (loading) body = <ChartLoading height={height} label={label} />
  else if (!ok) body = <ChartEmpty height={height} text={emptyLabel} label={label} />
  else {
    const v = Math.min(Math.max(value, 0), max)
    const size = Math.min(height, 250)
    const outer = size * 0.4
    const color = toneColor(tone, 0)
    const text = centerLabel ?? `${Math.round((v / max) * 100)}%`
    body = (
      <div data-slot="radial-progress" role="img" aria-label={`${label}: ${valueFormat(v)} of ${valueFormat(max)}${caption ? ` ${caption}` : ''}`}>
        <ChartFrame config={{ value: { label, color } }} height={height} width={height} className="mx-auto aspect-square max-w-full">
          <RadialBarChart data={[{ key: 'value', value: v, fill: 'var(--color-value)' }]} startAngle={90} endAngle={90 - 360 * (v / max)} outerRadius={outer + 12} innerRadius={outer - 4}>
            <PolarGrid gridType="circle" radialLines={false} stroke="none" className="first:fill-muted last:fill-surface-2" polarRadius={[outer + 12, outer - 4]} />
            <RadialBar dataKey="value" background cornerRadius={12} isAnimationActive={false} />
            <PolarRadiusAxis tick={false} tickLine={false} axisLine={false}>
              {centreText(text, caption)}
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

export interface StackedRadialChartProps extends Common {
  items?: readonly RadialItem[]
  /** Whole of the ring; default (and for 0, negative or non-finite) the sum of the items (the ring is full). */
  max?: number
  /** Small text under the total in the middle; default "Total". */
  totalLabel?: string
  legend?: boolean
}

/** One half ring split into parts, the total in the middle. */
export function StackedRadialChart({ items, max, totalLabel = 'Total', legend = true, height = 160, valueFormat = formatNumber, label = 'Stacked radial chart', emptyLabel = 'No data yet', loading, className, title, description, footer }: StackedRadialChartProps) {
  const parts = prep(items)
  const total = parts.reduce((s, p) => s + p.value, 0)
  let body
  if (loading) body = <ChartLoading height={height} label={label} />
  else if (tooManySeries((items ?? []).length)) body = <ChartEmpty height={height} text={tooManySeries((items ?? []).length)!} label={label} />
  else if (parts.length === 0 || total <= 0) body = <ChartEmpty height={height} text={emptyLabel} label={label} />
  else {
    const config = Object.fromEntries(parts.map((p) => [p.id, { label: p.label, color: p.fill }]))
    const row = Object.fromEntries(parts.map((p) => [p.id, p.value]))
    const outer = Math.min(height * 0.9, 150)
    body = (
      <div data-slot="stacked-radial-chart">
        <ChartFrame config={config} height={height} width={outer * 2} className="mx-auto max-w-full" legend={legend ? <ChartKey items={parts.map((p) => ({ label: p.label, color: p.fill }))} /> : undefined}>
          <RadialBarChart data={[row]} startAngle={180} endAngle={0} cy="92%" innerRadius={outer * 0.68} outerRadius={outer}>
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  hideLabel
                  formatter={(value, name) => (
                    <>
                      {swatch(`var(--color-${String(name)})`)}
                      <span className="flex flex-1 items-center justify-between gap-4 leading-none">
                        <span className="text-muted-foreground">{config[String(name)]?.label ?? String(name)}</span>
                        <span className="tabular font-medium text-foreground">{valueFormat(Number(value))}</span>
                      </span>
                    </>
                  )}
                />
              }
            />
            <PolarAngleAxis type="number" domain={[0, isNum(max) && max > 0 ? max : total]} tick={false} />
            <PolarRadiusAxis tick={false} tickLine={false} axisLine={false}>
              {centreText(valueFormat(total), totalLabel, -22)}
            </PolarRadiusAxis>
            {parts.map((p) => (
              <RadialBar key={p.id} dataKey={p.id} stackId="a" cornerRadius={5} fill={`var(--color-${p.id})`} stroke="var(--card)" strokeWidth={2} isAnimationActive={false} />
            ))}
          </RadialBarChart>
        </ChartFrame>
        <ChartTable label={label} categoryName="Part" columns={[label]} rows={parts.map((p) => ({ label: p.label, cells: [valueFormat(p.value)] }))} />
      </div>
    )
  }
  return (
    <ChartCard title={title} description={description} footer={footer} className={className} centered>
      {body}
    </ChartCard>
  )
}

export interface RadialBarListProps extends Common {
  items?: readonly RadialItem[]
  /** What a full ring is; default 100 (values are percentages). 0, negative or non-finite: the largest value. */
  max?: number
  legend?: boolean
}

/** One concentric ring per item, each against the same `max`: several shares of one kind. */
export function RadialBarList({ items, max = 100, legend = true, height = 250, valueFormat = (n) => `${formatNumber(n)}%`, label = 'Radial bars', emptyLabel = 'No data yet', loading, className, title, description, footer }: RadialBarListProps) {
  const rings = prep(items)
  // max <= 0 or non-finite: a full ring is the largest value
  const cap = isNum(max) && max > 0 ? max : Math.max(0, ...rings.map((r) => r.value))
  let body
  if (loading) body = <ChartLoading height={height} label={label} />
  else if (tooManySeries((items ?? []).length)) body = <ChartEmpty height={height} text={tooManySeries((items ?? []).length)!} label={label} />
  else if (rings.length === 0 || cap <= 0) body = <ChartEmpty height={height} text={emptyLabel} label={label} />
  else {
    const size = Math.min(height, 250)
    const outer = size * 0.44
    const data = rings.map((r) => ({ ...r, value: Math.min(r.value, cap) }))
    body = (
      <div data-slot="radial-bar-list">
        <ChartFrame config={{ value: { label } }} height={height} width={height} className="mx-auto aspect-square max-w-full" legend={legend ? <ChartKey items={rings.map((r) => ({ label: r.label, color: r.fill }))} /> : undefined}>
          <RadialBarChart data={data} startAngle={90} endAngle={-270} innerRadius={outer * 0.32} outerRadius={outer}>
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  hideLabel
                  formatter={(value, _name, item) => (
                    <>
                      {swatch(item?.payload?.fill)}
                      <span className="flex flex-1 items-center justify-between gap-4 leading-none">
                        <span className="text-muted-foreground">{item?.payload?.label}</span>
                        <span className="tabular font-medium text-foreground">{valueFormat(Number(value))}</span>
                      </span>
                    </>
                  )}
                />
              }
            />
            <PolarAngleAxis type="number" domain={[0, cap]} tick={false} />
            <RadialBar dataKey="value" background cornerRadius={8} isAnimationActive={false} />
          </RadialBarChart>
        </ChartFrame>
        <ChartTable label={label} categoryName="Item" columns={[label]} rows={rings.map((r) => ({ label: r.label, cells: [valueFormat(r.value)] }))} />
      </div>
    )
  }
  return (
    <ChartCard title={title} description={description} footer={footer} className={className} centered>
      {body}
    </ChartCard>
  )
}
