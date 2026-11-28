/**
 * StatTile: one headline number with its label, an optional delta and an optional sparkline. Use it for "a number".
 *
 *   <StatTile label="Students ready" value={17} unit="/ 24" delta={{ value: 12, unit: '%', goodDirection: 'up', label: 'vs last lecture' }} trend={[...]} />
 *
 * - `value`: a number (formatted: 1,284 / 12.9K) or a ready string; null, undefined, NaN or "" shows "—" (empty state).
 * - `delta`: signed, with an arrow so colour is never the only cue. The CALLER says which direction is good:
 *   good is green, bad is red, a delta that rounds to 0 is muted with no sign and no arrow. Red is only ever for bad.
 * - `trend`: the sparkline, in `trendTone` (default teal; never indigo).
 * - `loading`: skeletons in the same footprint. The big number uses tabular figures so a live count does not jiggle.
 * The tile is a Card; the group's aria-label reads "Students ready: 17 / 24, up 12% vs last lecture".
 */
import { ArrowDown, ArrowUp } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { formatNumber, type DataTone } from './chart-utils'
import { Sparkline } from './Sparkline'

export interface StatDelta {
  /** Signed change, e.g. 12 or -3.5. */
  value: number
  /** Appended to the number: '%', ' pts'. */
  unit?: string
  /** Which direction is an improvement; the colour follows it. */
  goodDirection: 'up' | 'down'
  /** The comparison period, e.g. 'vs last lecture'. */
  label?: string
}

export interface StatTileProps {
  label: string
  value?: number | string | null
  unit?: string
  delta?: StatDelta
  trend?: readonly number[]
  trendTone?: DataTone
  loading?: boolean
  className?: string
}

const magnitude = (d: StatDelta) => `${formatNumber(Math.abs(d.value))}${d.unit ?? ''}`
/** A delta that prints as 0 (0, 0.004) is "no change": no sign, no arrow, muted. */
const isFlat = (d: StatDelta) => formatNumber(Math.abs(d.value)) === '0'
const deltaText = (d: StatDelta) => `${isFlat(d) ? '' : d.value > 0 ? '+' : '−'}${magnitude(d)}`

export function StatTile({ label, value, unit, delta, trend, trendTone = 'teal', loading, className }: StatTileProps) {
  const empty = value === null || value === undefined || (typeof value === 'number' && !Number.isFinite(value)) || (typeof value === 'string' && value.trim() === '')
  const shown = empty ? '—' : typeof value === 'number' ? formatNumber(value) : value
  const showDelta = delta && Number.isFinite(delta.value)

  let tone = 'text-muted-foreground'
  let Arrow: typeof ArrowUp | null = null
  if (showDelta && !isFlat(delta)) {
    const up = delta.value > 0
    Arrow = up ? ArrowUp : ArrowDown
    tone = up === (delta.goodDirection === 'up') ? 'text-success-foreground' : 'text-destructive-foreground'
  }

  const summary = loading
    ? `${label}: loading`
    : empty
      ? `${label}: no data`
      : [
          `${label}: ${shown}${unit ? ` ${unit}` : ''}`,
          showDelta && `${isFlat(delta) ? 'no change' : `${delta.value > 0 ? 'up' : 'down'} ${magnitude(delta)}`}${delta.label ? ` ${delta.label}` : ''}`,
        ]
          .filter(Boolean)
          .join(', ')

  return (
    <Card className={cn('gap-2 px-4 py-3', className)} role="group" aria-label={summary} aria-busy={loading || undefined} data-slot="stat-tile">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      {loading ? (
        <div className="flex items-end justify-between gap-3">
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-6 w-16" />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-end justify-between gap-3">
            <div className="flex items-baseline gap-1">
              <span className={cn('tabular text-3xl font-semibold leading-none', empty ? 'text-text-quaternary' : 'text-foreground')}>{shown}</span>
              {unit && !empty && <span className="tabular text-sm text-muted-foreground">{unit}</span>}
            </div>
            {trend && !empty && <Sparkline data={trend} tone={trendTone} />}
          </div>
          {showDelta && !empty && (
            <div className="flex items-center gap-1 whitespace-nowrap text-xs">
              <span className={cn('tabular inline-flex items-center gap-0.5 font-medium', tone)}>
                {Arrow && <Arrow className="size-3" aria-hidden />}
                {deltaText(delta)}
              </span>
              {delta.label && <span className="text-muted-foreground">{delta.label}</span>}
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
