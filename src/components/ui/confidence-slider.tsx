import { CONFIDENCE_STOPS, nearestStop, stepStop, isStopKey } from '@/lib/confidence'
import { cn } from '@/lib/utils'

/** Fill and thumb colour per stop: red at 0, green at 100, our status tokens and mixes of them in between. */
const STOP_COLOUR = [
  'var(--red)',
  'var(--orange)',
  'var(--yellow)',
  'color-mix(in oklab, var(--yellow) 50%, var(--green))',
  'color-mix(in oklab, var(--yellow) 20%, var(--green))',
  'var(--green)',
] as const

const THUMB = 14 // px; the native thumb is sized to match so clicks land where the drawn thumb is

export function ConfidenceSlider({
  index,
  onIndexChange,
  dontKnow = false,
  className,
}: {
  index: number
  onIndexChange: (index: number) => void
  dontKnow?: boolean
  className?: string
}) {
  const value = CONFIDENCE_STOPS[index]
  const colour = STOP_COLOUR[index]
  // x position of a value on the track, matching where the native thumb of a THUMB-wide thumb sits
  const at = (v: number) => `calc(${THUMB / 2}px + (100% - ${THUMB}px) * ${v / 100})`

  return (
    <div className={cn('flex items-center gap-3 transition-[opacity,filter] duration-[250ms]', dontKnow && 'opacity-40 grayscale', className)}>
      <span className="w-[72px] shrink-0 text-xs text-muted-foreground">Confidence</span>
      <div className="relative h-5 flex-1">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent">
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-[160ms] ease-out"
            style={{ width: at(value), backgroundColor: colour }}
          />
          {CONFIDENCE_STOPS.slice(1, -1).map((v) =>
            v > value ? (
              <span key={v} className="absolute top-1/2 h-1.5 w-px -translate-y-1/2 bg-text-quaternary" style={{ left: at(v) }} aria-hidden />
            ) : null,
          )}
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          disabled={dontKnow}
          aria-label="Confidence"
          aria-valuetext={dontKnow ? "I don't know" : `${value} percent sure`}
          onChange={(e) => onIndexChange(nearestStop(Number(e.target.value)))}
          onKeyDown={(e) => {
            if (!isStopKey(e.key)) return
            e.preventDefault()
            onIndexChange(stepStop(index, e.key))
          }}
          className={cn(
            'peer absolute inset-0 m-0 h-full w-full cursor-pointer appearance-none bg-transparent opacity-0 disabled:cursor-not-allowed',
            '[&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-moz-range-thumb]:size-3.5 [&::-moz-range-thumb]:border-0',
          )}
        />
        <span
          className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-sm ring-2 ring-[var(--card)] transition-[left,background-color,box-shadow] duration-[160ms] ease-out peer-focus-visible:ring-[var(--ring)]"
          style={{ left: at(value), backgroundColor: colour }}
          aria-hidden
        />
      </div>
      <span className="w-9 shrink-0 text-right font-mono text-xs tabular-nums text-text-secondary">{dontKnow ? '—' : `${value}%`}</span>
    </div>
  )
}
