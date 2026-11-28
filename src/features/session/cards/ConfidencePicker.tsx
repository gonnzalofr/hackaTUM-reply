/** The six confidence stops (probability that the chosen answer is right). Nothing is preselected on purpose. */
import { CONFIDENCE_STOPS } from '@shared/core'

export function ConfidencePicker({ value, onChange, disabled }: { value: number | null; onChange: (v: number) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label="How confident are you?" className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="mr-1 text-slate-500">How sure are you?</span>
      {CONFIDENCE_STOPS.map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={value === s}
          disabled={disabled}
          onClick={() => onChange(s)}
          className={`rounded-full border px-2.5 py-1 font-medium ${
            value === s ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-500'
          } disabled:opacity-50`}
        >
          {s}%
        </button>
      ))}
    </div>
  )
}
