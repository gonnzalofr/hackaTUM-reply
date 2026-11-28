/**
 * BarList: ranked rows, Linear-style. Use it for "a ranking": the most-missed concepts, the most common
 * misconceptions. Each row is a label (with an optional icon or concept state), a value bar behind the label and the
 * value right-aligned in tabular figures.
 *
 * - `items` are drawn in the order given (sort them largest first); the bar is the value over the largest value
 *   (or `max`). One accent at a time through `tone` (default teal, never indigo, `bad` (red) only when the ranking is
 *   bad and the screen carries no other red).
 * - `maxRows` (default 5, 0 or less means no limit) limits the rows; the rest sit behind a "Show all (N)" button that toggles.
 * - `icon` is any node; `state` draws the concept's StatusIcon. `valueFormat` formats the figure (default `formatNumber`: in full under 10,000, compact from there).
 * - Empty: `emptyLabel`. `loading`: skeleton rows. The list carries an aria-label and each row reads
 *   "label: value".
 */
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusIcon, type ConceptState } from '@/components/ui/status-icon'
import { cn } from '@/lib/utils'
import { formatNumber, TONE, type DataTone } from './chart-utils'

export interface BarListItem {
  label: string
  value: number
  icon?: ReactNode
  state?: ConceptState
  id?: string
}

export interface BarListProps {
  items?: readonly BarListItem[]
  tone?: DataTone
  maxRows?: number
  max?: number
  valueFormat?: (n: number) => string
  emptyLabel?: string
  loading?: boolean
  /** Names the list for screen readers, e.g. "Most-missed concepts". */
  label?: string
  className?: string
}

export function BarList({
  items,
  tone = 'teal',
  maxRows = 5,
  max,
  valueFormat = formatNumber,
  emptyLabel = 'Nothing to rank yet',
  loading,
  label = 'Ranking',
  className,
}: BarListProps) {
  const [all, setAll] = useState(false)
  const limit = maxRows > 0 ? maxRows : Number.POSITIVE_INFINITY

  if (loading) {
    return (
      <div className={cn('flex flex-col gap-1', className)} role="status" aria-busy="true" aria-label={`${label}: loading`} data-slot="bar-list">
        {Array.from({ length: Math.min(limit, 4) }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full rounded-sm" />
        ))}
      </div>
    )
  }

  const rows = (items ?? []).filter((i) => Number.isFinite(i.value))
  if (rows.length === 0) {
    return (
      <div className={cn('flex h-20 items-center justify-center text-sm text-muted-foreground', className)} role="img" aria-label={`${label}: ${emptyLabel}`} data-slot="bar-list">
        {emptyLabel}
      </div>
    )
  }

  const scale = Math.max(max ?? Math.max(...rows.map((r) => r.value)), 1e-9)
  const shown = all ? rows : rows.slice(0, limit)
  const hidden = rows.length - shown.length

  return (
    <div className={cn('flex flex-col', className)} data-slot="bar-list">
      <ul className="flex flex-col gap-0.5" aria-label={label}>
        {shown.map((r, i) => {
          const pct = r.value > 0 ? Math.max((r.value / scale) * 100, 1.5) : 0
          return (
            <li
              key={r.id ?? `${r.label}-${i}`}
              className="relative flex h-8 items-center gap-2 rounded-sm px-2 text-sm"
              aria-label={`${r.label}: ${valueFormat(r.value)}`}
            >
              <span className={cn('absolute inset-y-1 left-0 rounded-sm', TONE[tone].wash)} style={{ width: `${Math.min(pct, 100)}%` }} aria-hidden />
              {r.state ? <StatusIcon state={r.state} className="relative" /> : r.icon && <span className="relative text-muted-foreground [&_svg]:size-3.5">{r.icon}</span>}
              <span className="relative min-w-0 flex-1 truncate text-foreground" title={r.label}>{r.label}</span>
              <span className="tabular relative font-medium text-text-secondary">{valueFormat(r.value)}</span>
            </li>
          )
        })}
      </ul>
      {(hidden > 0 || (all && rows.length > limit)) && (
        <Button variant="ghost" size="xs" className="mt-1 self-start text-muted-foreground" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? 'Show less' : `Show all (${rows.length})`}
        </Button>
      )}
    </div>
  )
}
