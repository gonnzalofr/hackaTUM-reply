/** 1-5 confidence, asked BEFORE grading so we can measure calibration. OWNER: Teammate B. */
const LABELS = ['Guessing', 'Unsure', 'Partly', 'Fairly sure', 'Certain']

export function ConfidencePicker({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-slate-700">How sure are you that you can set Kai straight?</legend>
      <div className="mt-2 grid grid-cols-5 gap-1">
        {LABELS.map((label, i) => {
          const v = i + 1
          const active = value === v
          return (
            <button
              key={v}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(v)}
              className={`min-w-0 rounded-md border px-0.5 py-2 text-[11px] leading-tight transition sm:text-xs ${active ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-indigo-400'}`}
            >
              <span className="block text-base font-semibold">{v}</span>
              {label}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
