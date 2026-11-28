/**
 * StateHeatmap: who is where. A grid of students (rows) by concepts (columns), one cell per pair, coloured by the
 * concept state (consolidated, introduced, struggling, upcoming; the state tokens, never the chart set). Plain divs, no
 * Recharts. Use it for "which students are stuck on which concept" on the teacher dashboard.
 *
 * - `columns`: `{ key, label }[]` (the concepts, in lecture order); `rows`: `{ label, states }[]` where `states` maps a
 *   column key to a state (a missing key is `upcoming`). Pass what the readiness payload gives per student.
 * - Colour is never alone: each cell has a text label (`Student, Concept: Struggling`) and a different mark (check,
 *   dot, cross, empty ring) at the same place; a legend names the four states.
 * - The grid is `role="img"` with a summary label; one sr-only table lists every cell. Empty: `emptyLabel`; `loading`:
 *   a skeleton. `maxRows` (default 12) caps the rows, the rest says "+ n more students".
 * - A state that is not one of the four reads as `upcoming`. Column headers wrap to two lines (columns are at least
 *   4.5rem wide, the grid scrolls sideways) and carry the full name in `title`, also on keyboard focus.
 * - No card chrome: it takes no `title`, `description`, `footer`, `height` or `valueFormat`; wrap it in a Card.
 */
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { ChartTable } from './chart-parts'
import { STATE_ORDER, type StateKey } from './chart-utils'

const META: Record<StateKey, { name: string; cell: string; mark: string }> = {
  consolidated: { name: 'Consolidated', cell: 'bg-state-consolidated', mark: '✓' },
  introduced: { name: 'Introduced', cell: 'bg-state-introduced', mark: '•' },
  struggling: { name: 'Struggling', cell: 'bg-state-struggling', mark: '×' },
  upcoming: { name: 'Upcoming', cell: 'bg-muted', mark: '' },
}

export interface HeatmapRow {
  label: string
  states: Record<string, StateKey | undefined>
}

export interface StateHeatmapProps {
  columns?: readonly { key: string; label: string }[]
  rows?: readonly HeatmapRow[]
  maxRows?: number
  emptyLabel?: string
  loading?: boolean
  /** Names the grid, e.g. "Students by concept". */
  label?: string
  className?: string
}

export function StateHeatmap({ columns = [], rows = [], maxRows = 12, emptyLabel = 'No students yet', loading, label = 'Students by concept', className }: StateHeatmapProps) {
  if (loading) return <Skeleton className={cn('h-40 w-full rounded-md', className)} aria-busy="true" role="status" aria-label={`${label}: loading`} />
  if (rows.length === 0 || columns.length === 0) {
    return (
      <div className={cn('flex h-24 items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground', className)} role="img" aria-label={`${label}: ${emptyLabel}`} data-slot="chart-empty">
        {emptyLabel}
      </div>
    )
  }
  const shown = maxRows > 0 ? rows.slice(0, maxRows) : rows
  // a missing or unknown state (not one of the four) reads as upcoming
  const stateOf = (r: HeatmapRow, key: string): StateKey => {
    const v = r.states[key]
    return v && v in META ? v : 'upcoming'
  }
  const counts = Object.fromEntries(STATE_ORDER.map((s) => [s, 0])) as Record<StateKey, number>
  for (const r of rows) for (const c of columns) counts[stateOf(r, c.key)]++
  const summary = STATE_ORDER.filter((s) => counts[s] > 0).map((s) => `${counts[s]} ${META[s].name.toLowerCase()}`).join(', ')
  return (
    <div className={cn('flex flex-col gap-3', className)} data-slot="state-heatmap">
      <div role="img" aria-label={`${label}: ${rows.length} students, ${columns.length} concepts, ${summary}`} className="overflow-x-auto">
        <div className="grid items-center gap-1" style={{ gridTemplateColumns: `minmax(5rem, 9rem) repeat(${columns.length}, minmax(4.5rem, 1fr))` }}>
          <span />
          {columns.map((c, ci) => (
            <span key={`${ci}-${c.key}`} tabIndex={0} className="line-clamp-2 rounded-sm text-center text-xs break-words text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" title={c.label}>
              {c.label}
            </span>
          ))}
          {shown.map((r, ri) => (
            <div key={`${ri}-${r.label}`} className="contents">
              <span className="truncate text-sm text-foreground" title={r.label}>
                {r.label}
              </span>
              {columns.map((c, ci) => {
                const st = stateOf(r, c.key)
                return (
                  <span key={`${ci}-${c.key}`} title={`${r.label}, ${c.label}: ${META[st].name}`} className={cn('flex h-6 items-center justify-center rounded-sm text-xs font-semibold text-background', META[st].cell)}>
                    {META[st].mark}
                  </span>
                )
              })}
            </div>
          ))}
        </div>
        {rows.length > shown.length && <p className="pt-2 text-xs text-muted-foreground">+ {rows.length - shown.length} more students</p>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
        {STATE_ORDER.map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={cn('flex size-3.5 items-center justify-center rounded-[3px] text-[10px] font-semibold text-background', META[s].cell)}>{META[s].mark}</span>
            {META[s].name}
          </span>
        ))}
      </div>
      <ChartTable label={label} categoryName="Student" columns={columns.map((c) => c.label)} rows={rows.map((r) => ({ label: r.label, cells: columns.map((c) => META[stateOf(r, c.key)].name) }))} />
    </div>
  )
}
