/**
 * Shared control-panel parts for the Pre-Calculus labs, on Vitruvian's coss/Linear primitives.
 * The panel sits on the themed surface (dark and light) below the always-dark obsidian stage (E24).
 * Restraint: presets and toggles show selection with the neutral `selected` tint; indigo stays for focus.
 */
import { Eye, EyeOff, Pause, Play } from 'lucide-react'
import type * as React from 'react'
import { Button } from '../../components/ui/button'
import { Toggle } from '../../components/ui/toggle'
import { cn } from '../../lib/utils'

/** Panel under the stage: recessed `bg-card` panel with hairline ring so it separates cleanly inside `VisualCard` (`bg-surface-2`) and above `bg-background` in `/visuals`. */
export function LabControls({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('space-y-3 rounded-card bg-card p-3 surface-ring', className)} data-slot="lab-controls">
      {children}
    </div>
  )
}

/** Top row: presets on the left, actions and overlay toggles on the right. */
export function LabToolbar({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-2">{children}</div>
}

export function LabGroup({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={label}>
      {children}
    </div>
  )
}

/** Function / scenario preset: 24px, mono label, selected = neutral tint + strong hairline. */
export function PresetButton({
  selected = false,
  mono = true,
  className,
  ...props
}: React.ComponentProps<typeof Button> & { selected?: boolean; mono?: boolean }) {
  return (
    <Button
      variant={selected ? 'secondary' : 'ghost'}
      size="xs"
      aria-pressed={selected}
      className={cn(
        mono && 'font-mono',
        selected && 'bg-selected text-foreground shadow-[inset_0_0_0_1px_var(--hairline-strong)]',
        className,
      )}
      {...props}
    />
  )
}

/** ▶ Animate / ■ Pause sweep control. Keeps the `data-viz-animate` hook the tests and tutor rely on. */
export function AnimateButton({
  animating,
  onToggle,
  labId,
  label,
}: {
  animating: boolean
  onToggle: () => void
  labId: string
  label: string
}) {
  return (
    <Button
      variant="secondary"
      size="xs"
      onClick={onToggle}
      aria-pressed={animating}
      data-viz-animate={labId}
      className={cn('tabular-nums', animating && 'bg-selected text-foreground')}
    >
      {animating ? <Pause aria-hidden className="size-3" /> : <Play aria-hidden className="size-3" />}
      {animating ? 'Pause' : label}
    </Button>
  )
}

/** Overlay switch (formerly a bare checkbox): coss Toggle with an eye glyph for state. */
export function LabToggle({
  pressed,
  onPressedChange,
  children,
}: {
  pressed: boolean
  onPressedChange: (v: boolean) => void
  children: React.ReactNode
}) {
  return (
    <Toggle
      variant="default"
      size="sm"
      pressed={pressed}
      onPressedChange={onPressedChange}
      className={cn(
        'h-6 min-w-0 gap-1.5 rounded-md px-2 text-xs sm:h-6 sm:min-w-0 sm:text-xs [&_svg]:size-3 sm:[&_svg]:size-3',
        pressed ? 'text-foreground' : 'text-muted-foreground',
      )}
    >
      {pressed ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
      {children}
    </Toggle>
  )
}

/**
 * Labelled range input. `accent` ties the thumb to the stage colour it drives (e.g. a = yellow, b = red);
 * native range stays for keyboard + touch support (no slider primitive is installed).
 */
export function LabSlider({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
  accent = 'primary',
}: {
  label: React.ReactNode
  value: number
  display: string
  min: number
  max: number
  step: number
  onChange: (v: number) => void
  accent?: 'primary' | 'yellow' | 'red' | 'teal'
}) {
  const accentClass = {
    primary: 'accent-primary',
    yellow: 'accent-yellow',
    red: 'accent-red',
    teal: 'accent-teal',
  }[accent]
  return (
    <label className="block space-y-1">
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-sm text-text-secondary">{label}</span>
        <span className="min-w-12 text-right font-mono text-muted-foreground text-xs tabular-nums">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={cn('h-4 w-full cursor-pointer', accentClass)}
      />
    </label>
  )
}
