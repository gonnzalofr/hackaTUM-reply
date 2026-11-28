import { cn } from '@/lib/utils'

/**
 * Concept state icon, drawn on Linear's status-icon geometry (our own SVG): 14px box, ring r=6 stroke 1.5,
 * progress as a pie wedge (a stroke-4 dash on an r=2 circle) that animates when the state changes.
 *   upcoming     → empty ring (Linear "todo"), grey
 *   introduced   → ring + half wedge (Linear "in progress"), yellow: seen with the tutor, not yet shown understood
 *   struggling   → ring + quarter wedge, coral
 *   consolidated → filled disc with a check cut out (Linear "done"), green
 *   locked       → dashed ring (Linear "backlog"), for remedial concepts not yet reached
 */
export type ConceptState = 'upcoming' | 'introduced' | 'struggling' | 'consolidated' | 'locked'

const COLOR: Record<ConceptState, string> = {
  upcoming: 'text-state-upcoming',
  introduced: 'text-state-introduced',
  struggling: 'text-state-struggling',
  consolidated: 'text-state-consolidated',
  locked: 'text-text-quaternary',
}
const FILL: Record<ConceptState, number> = { upcoming: 0, locked: 0, introduced: 0.5, struggling: 0.25, consolidated: 1 }
const C = 2 * Math.PI * 2 // circumference of the r=2 wedge circle

export function StatusIcon({ state, size = 14, className, label }: { state: ConceptState; size?: number; className?: string; label?: string }) {
  const fill = FILL[state]
  return (
    <svg
      viewBox="0 0 14 14"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('shrink-0 transition-colors duration-[250ms]', COLOR[state], className)}
    >
      {state === 'consolidated' ? (
        <>
          <circle cx="7" cy="7" r="6.75" fill="currentColor" />
          <path d="M4.4 7.2 6.2 9l3.4-3.6" fill="none" stroke="var(--card)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <circle
            cx="7"
            cy="7"
            r="6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray={state === 'locked' ? '1.4 1.74' : undefined}
          />
          <circle
            cx="7"
            cy="7"
            r="2"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeDasharray={`${fill * C} ${C}`}
            transform="rotate(-90 7 7)"
            style={{ transition: 'stroke-dasharray 250ms cubic-bezier(.25,.46,.45,.94)' }}
          />
        </>
      )}
    </svg>
  )
}

/** Progress pie (Linear project progress): same wedge trick for any fraction, e.g. "0/4 ready". */
export function ProgressPie({ value, size = 14, className }: { value: number; size?: number; className?: string }) {
  const v = Math.max(0, Math.min(1, value))
  return (
    <svg viewBox="0 0 14 14" width={size} height={size} aria-hidden className={cn('shrink-0', className)}>
      <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.5" />
      <circle
        cx="7"
        cy="7"
        r="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeDasharray={`${v * C} ${C}`}
        transform="rotate(-90 7 7)"
        style={{ transition: 'stroke-dasharray 250ms cubic-bezier(.25,.46,.45,.94)' }}
      />
    </svg>
  )
}
