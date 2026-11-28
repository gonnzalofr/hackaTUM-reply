/**
 * StateDistributionBar: how many students sit in each of the four concept states, as one stacked bar. Use it for
 * "a share of states" (a concept's class-wide picture, or one row of a table). It takes the `counts` of the
 * readiness API (`nodes[].counts`).
 *
 * Order, fixed and left to right: consolidated, introduced, struggling, upcoming (`STATE_ORDER`). It reads as
 * progress (done, in progress, stuck, not started) and keeps green and red apart, which colour-blind readers cannot
 * tell apart (ΔE 2.8 dark, 4.8 light under deutan). Yellow next to red is the weakest pair in light (ΔE 3.4), so
 * the bar never relies on colour alone: 2px gaps, StatusIcon shapes in the legend, counts and shares in the legend
 * and in the tooltip, and a text aria-label.
 *
 * - `variant="bar"`: the bar alone (8px, `size="sm"` is 4px for dense rows). `variant="legend"`: the bar with a
 *   legend below (icon, name, count, share). The legend is the only place with printed figures.
 * - One tab stop per bar: the bar is focusable (role group, aria-label lists the figures) and its tooltip, on hover or
 *   focus, lists every segment with count and share; each segment is an `img` with the same text. Shares use
 *   largest-remainder rounding so they add up to 100; a present state that rounds to 0 reads "<1%". A segment of
 *   zero draws nothing; a small one is at least 6px wide so it stays visible.
 * - Zero total: an empty track and `emptyLabel` ("No students yet"). `loading`: a skeleton.
 */
import { Skeleton } from '@/components/ui/skeleton'
import { StatusIcon } from '@/components/ui/status-icon'
import { Hint } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { formatNumber, STATE_ORDER, type StateCounts, type StateKey } from './chart-utils'

const META: Record<StateKey, { name: string; bg: string }> = {
  consolidated: { name: 'Consolidated', bg: 'bg-state-consolidated' },
  introduced: { name: 'Introduced', bg: 'bg-state-introduced' },
  struggling: { name: 'Struggling', bg: 'bg-state-struggling' },
  upcoming: { name: 'Upcoming', bg: 'bg-state-upcoming' },
}

export interface StateDistributionBarProps {
  counts?: StateCounts
  variant?: 'bar' | 'legend'
  size?: 'sm' | 'md'
  /** What is counted, for labels: "students" (default). */
  unit?: string
  /** Shown instead of the bar when the total is zero. */
  emptyLabel?: string
  loading?: boolean
  /** Names the subject in the aria-label, e.g. the concept title. */
  label?: string
  className?: string
}

const safe = (n: number | undefined) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0)

export function StateDistributionBar({
  counts,
  variant = 'bar',
  size = 'md',
  unit = 'students',
  emptyLabel = 'No students yet',
  loading,
  label,
  className,
}: StateDistributionBarProps) {
  const height = size === 'sm' ? 'h-1' : 'h-2'
  const prefix = label ? `${label}: ` : ''

  if (loading) {
    return (
      <div className={className} role="status" aria-busy="true" aria-label={`${prefix}loading`} data-slot="state-bar">
        <Skeleton className={cn('w-full rounded-full', height)} />
      </div>
    )
  }

  const values = STATE_ORDER.map((k) => ({ key: k, count: safe(counts?.[k]) }))
  const total = values.reduce((s, v) => s + v.count, 0)

  if (total === 0) {
    return (
      <div className={cn('flex flex-col gap-1.5', className)} role="img" aria-label={`${prefix}${emptyLabel}`} data-slot="state-bar">
        <div className={cn('w-full rounded-full bg-muted', height)} />
        {variant === 'legend' && <span className="text-xs text-muted-foreground">{emptyLabel}</span>}
      </div>
    )
  }

  // Largest-remainder rounding, so the printed shares add up to 100; a state that is present but rounds to 0 reads "<1%".
  const exact = values.map((v) => (v.count / total) * 100)
  const pcts = exact.map(Math.floor)
  const spare = 100 - pcts.reduce((a, b) => a + b, 0)
  exact
    .map((x, i) => [x - Math.floor(x), i] as const)
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .slice(0, spare)
    .forEach(([, i]) => pcts[i]++)
  const shareOf = new Map(values.map((v, i) => [v.key, v.count > 0 && pcts[i] === 0 ? '<1%' : `${pcts[i]}%`]))
  const share = (k: StateKey) => shareOf.get(k)!
  const segText = (v: { key: StateKey; count: number }) => `${META[v.key].name}: ${formatNumber(v.count)} of ${formatNumber(total)} ${unit} (${share(v.key)})`
  const drawn = values.filter((v) => v.count > 0)
  const summary = `${prefix}${values.map((v) => `${formatNumber(v.count)} ${META[v.key].name.toLowerCase()}`).join(', ')} of ${formatNumber(total)} ${unit}`

  return (
    <div className={cn('flex flex-col gap-2', className)} data-slot="state-bar">
      <Hint
        label={
          <span className="flex flex-col gap-0.5">
            {drawn.map((v) => (
              <span key={v.key}>{segText(v)}</span>
            ))}
          </span>
        }
      >
        <div
          tabIndex={0}
          role="group"
          aria-label={summary}
          className={cn('flex w-full gap-0.5 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card', height)}
        >
          {drawn.map((v) => (
            <div key={v.key} role="img" aria-label={segText(v)} className={cn('min-w-1.5 rounded-full', META[v.key].bg)} style={{ flexGrow: v.count, flexBasis: 0 }} />
          ))}
        </div>
      </Hint>
      {variant === 'legend' && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {values.map((v) => (
            <li key={v.key} className="flex items-center gap-1.5 text-text-secondary">
              <StatusIcon state={v.key} size={12} />
              <span>{META[v.key].name}</span>
              <span className="tabular font-medium text-foreground">{formatNumber(v.count)}</span>
              <span className="tabular text-muted-foreground">{share(v.key)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
