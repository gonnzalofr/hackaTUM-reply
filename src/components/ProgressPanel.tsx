/** Mastery per concept, Kai's mistakes spotted, confidence calibration. OWNER: Teammate B. */
import { calibrationGap, calibrationLabel, mistakesSpotted } from '../lib/learning'
import type { LearnerState, PublicQuestion } from '../types/contracts'

const CAL_TEXT = {
  overconfident: 'You tend to feel surer than your first answers show.',
  underconfident: 'You know more than you think.',
  calibrated: 'Your confidence matches your answers.',
}

export function ProgressPanel({ state, questions, onReset }: { state: LearnerState; questions: PublicQuestion[]; onReset: () => void }) {
  const concepts = [...new Map(questions.map((q) => [q.conceptId, q.conceptName])).entries()]
  const gap = calibrationGap(state.attempts)
  const spotted = mistakesSpotted(state.attempts)
  return (
    <aside className="space-y-5 rounded-xl border border-slate-200 bg-white p-4" aria-label="Progress">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your progress</h2>
      <div className="space-y-3">
        {concepts.map(([id, name]) => {
          const m = state.mastery[id]
          const pct = Math.round((m ?? 0) * 100)
          return (
            <div key={id}>
              <div className="flex justify-between text-sm">
                <span className="font-medium text-slate-800">{name}</span>
                <span className="tabular-nums text-slate-500">{m === undefined ? 'not started' : `${pct}%`}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${name} mastery`}>
                <div className="h-2 rounded-full bg-indigo-500 transition-all" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )
        })}
      </div>
      <div className="border-t border-slate-100 pt-4">
        <h3 className="text-sm font-medium text-slate-800">Kai’s mistakes you spotted on your own</h3>
        <p className="mt-1 text-sm text-slate-700">
          {spotted.total === 0 ? (
            <span className="text-slate-500">Finish a round to see this.</span>
          ) : (
            <>
              <span className="font-semibold tabular-nums">{spotted.spotted}/{spotted.total}</span> rounds, in your first reply
            </>
          )}
        </p>
      </div>
      <div className="border-t border-slate-100 pt-4">
        <h3 className="text-sm font-medium text-slate-800">Do you know when you know?</h3>
        {gap === null ? (
          <p className="mt-1 text-sm text-slate-500">Answer a question to see your calibration.</p>
        ) : (
          <p className="mt-1 text-sm text-slate-700">
            <span className="font-semibold capitalize">{calibrationLabel(gap)}</span> ({gap > 0 ? '+' : ''}
            {Math.round(gap * 100)} pts). {CAL_TEXT[calibrationLabel(gap)]}
          </p>
        )}
        <p className="mt-2 text-xs text-slate-500">{state.attempts.length} question{state.attempts.length === 1 ? '' : 's'} answered</p>
      </div>
      <button type="button" onClick={onReset} className="text-xs text-slate-500 underline hover:text-slate-800">
        Reset progress
      </button>
    </aside>
  )
}
