/**
 * Pieces shared by the chart wrappers (LineChart, AreaChart, BarChart, RadarChart, Sparkline): the loading and
 * empty frames, the screen-reader table, the chart frame on shadcn's ChartContainer, and the card chrome.
 */
import type { ReactNode } from 'react'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, type ChartConfig } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { truncate } from './chart-series'

/**
 * The chart itself, hidden from screen readers (the ChartTable beside it carries every value) and so not focusable:
 * Recharts' accessibility layer is off on every chart. `initialDimension` makes the first paint (and a server
 * render) a real chart at that width until the container is measured.
 */
export function ChartFrame({ config, height, width = 480, className, legend, children }: { config: ChartConfig; height: number; width?: number; className?: string; legend?: ReactNode; children: React.ComponentProps<typeof ChartContainer>['children'] }) {
  return (
    <div aria-hidden="true" className="w-full">
      <ChartContainer config={config} initialDimension={{ width, height }} className={cn('aspect-auto w-full', className)} style={{ height }}>
        {children}
      </ChartContainer>
      {legend}
    </div>
  )
}

/** Same footprint as the chart, so nothing jumps when data arrives. */
export function ChartLoading({ height, label }: { height: number; label: string }) {
  return (
    <div aria-busy="true" aria-label={`${label}: loading`} role="status" data-slot="chart-loading">
      <Skeleton className="w-full rounded-md" style={{ height }} />
    </div>
  )
}

export function ChartEmpty({ height, text, label }: { height: number; text: string; label: string }) {
  return (
    <div
      className="flex items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground"
      style={{ height }}
      role="img"
      aria-label={`${label}: ${text}`}
      data-slot="chart-empty"
    >
      {text}
    </div>
  )
}

/** Legend of the shadcn examples (square swatch, muted `text-sm` name), in HTML so it serves every chart type. Part of the aria-hidden frame: the sr-only table names the series. */
export function ChartKey({ items }: { items: { label: string; color: string }[] }) {
  if (items.length === 0) return null
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-3 text-sm text-muted-foreground" data-slot="chart-legend">
      {items.map((it, i) => (
        <div key={`${it.label}-${i}`} className="flex items-center gap-1.5">
          <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: it.color }} />
          {it.label}
        </div>
      ))}
    </div>
  )
}

/** Screen-reader table of the plotted values (one column per series): tooltips enhance, they never gate. */
export function ChartTable({ label, categoryName = 'Category', columns, rows }: { label: string; categoryName?: string; columns: string[]; rows: { label: string; cells: string[] }[] }) {
  return (
    <table className="sr-only">
      <caption>{label}</caption>
      <thead>
        <tr>
          <th scope="col">{categoryName}</th>
          {columns.map((c, i) => (
            <th key={`${c}-${i}`} scope="col">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={`${r.label}-${i}`}>
            <th scope="row">{r.label}</th>
            {r.cells.map((c, j) => (
              <td key={j}>{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The card chrome of shadcn's chart examples: any of these makes the chart a Card with a header and a footer. */
export interface ChartCardProps {
  title?: string
  description?: string
  /** Footer line(s), e.g. `<ChartFooter trend="up">Up 5.2% this week</ChartFooter>`. */
  footer?: ReactNode
  /** Controls at the right of the header (shadcn's interactive charts: the series toggle). Always makes the chart a Card. */
  toolbar?: ReactNode
}

/** shadcn's example layout: Card, CardHeader (title + description), CardContent (the chart), CardFooter. Bare without any of them. */
export function ChartCard({ title, description, footer, toolbar, className, centered, children }: ChartCardProps & { className?: string; centered?: boolean; children: ReactNode }) {
  if (!title && !description && !footer && !toolbar) return <div className={cn('w-full', className)}>{children}</div>
  return (
    <Card className={cn('w-full gap-0 py-0', className)} data-slot="chart-card">
      {(title || description || toolbar) && (
        <div className={cn(toolbar && 'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between')}>
          <CardHeader className={cn('gap-1.5 px-5 pt-5 pb-3', centered && 'items-center text-center')}>
            {title && <CardTitle className="text-base">{title}</CardTitle>}
            {description && <CardDescription>{description}</CardDescription>}
          </CardHeader>
          {toolbar && <div className="flex gap-2 px-5 sm:pt-5 sm:pr-5 sm:pl-0">{toolbar}</div>}
        </div>
      )}
      <CardContent className="px-5 pt-1 pb-5 in-[[data-slot=card]:has(>[data-slot=card-footer])]:pb-2">{children}</CardContent>
      {footer && <CardFooter className="flex-col items-start gap-1.5 px-5 pt-0 pb-5 text-sm">{footer}</CardFooter>}
    </Card>
  )
}

/** shadcn's footer line: a medium-weight headline with a trend arrow, then an optional muted note. */
export function ChartFooter({ trend, note, children }: { trend?: 'up' | 'down'; note?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="flex items-center gap-2 leading-snug font-medium text-foreground">
        {children}
        {trend === 'up' && <TrendingUp className="size-4" aria-hidden />}
        {trend === 'down' && <TrendingDown className="size-4" aria-hidden />}
      </div>
      {note && <div className="leading-none text-muted-foreground">{note}</div>}
    </>
  )
}

/**
 * Category tick of a bar chart: the label truncated to what fits (`maxChars`, or the width the axis gives each of
 * its ticks), the full text in an SVG `<title>`. Recharts clones it with the tick props.
 */
export function CategoryTick({
  x = 0,
  y = 0,
  payload,
  width,
  visibleTicksCount,
  maxChars,
  side,
  textAnchor,
}: {
  x?: number
  y?: number
  payload?: { value?: string | number }
  width?: number
  visibleTicksCount?: number
  maxChars?: number
  side?: 'bottom' | 'left'
  textAnchor?: 'start' | 'middle' | 'end' | 'inherit'
}) {
  const full = String(payload?.value ?? '')
  const budget = maxChars ?? Math.max(4, Math.floor((width ?? 480) / Math.max(1, visibleTicksCount ?? 1) / 6.6))
  const left = side === 'left'
  return (
    <text x={x} y={y} dy={left ? '0.32em' : '0.71em'} textAnchor={left ? 'end' : (textAnchor ?? 'middle')} className="fill-muted-foreground text-xs">
      <title>{full}</title>
      {truncate(full, budget)}
    </text>
  )
}
