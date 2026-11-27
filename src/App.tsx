/** App shell: loads questions, owns progress, picks the next question. OWNER: Teammate B. */
import { useEffect, useState } from 'react'
import { ProgressPanel } from './components/ProgressPanel'
import { Session } from './components/Session'
import { useLearnerState } from './hooks/useLearnerState'
import { ApiFailure, api } from './lib/api'
import { NEXT_REASON_TEXT, recordAttempt, selectNext, type NextPick } from './lib/learning'
import type { AttemptRecord, Health, PublicQuestion } from './types/contracts'

export default function App() {
  const [questions, setQuestions] = useState<PublicQuestion[] | null>(null)
  const [health, setHealth] = useState<Health | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [pick, setPick] = useState<NextPick | null>(null)
  const [round, setRound] = useState(0)
  const { state, add, reset } = useLearnerState()

  const [reloadKey, setReloadKey] = useState(0)
  useEffect(() => {
    let alive = true
    Promise.all([api.questions(), api.health()])
      .then(([qs, h]) => {
        if (!alive) return
        setQuestions(qs)
        setHealth(h)
      })
      .catch((e: unknown) => {
        if (alive) setLoadError(e instanceof ApiFailure ? e.message : 'Could not load questions.')
      })
    return () => {
      alive = false
    }
  }, [reloadKey])

  const current = questions && (pick ?? selectNext(state, questions))
  const question = current ? questions?.find((q) => q.id === current.questionId) : undefined

  function done(a: AttemptRecord) {
    add(a)
    // Compute from the post-attempt state; useLearnerState updates asynchronously.
    setPick(questions ? selectNext(recordAttempt(state, a), questions) : null)
    setRound((r) => r + 1)
  }

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div>
            <h1 className="text-lg font-bold">Prove It</h1>
            <p className="text-xs text-slate-500">Explain it. Get challenged. Know what you actually know.</p>
          </div>
          {health && (
            <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${health.demoMode ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'}`}>
              {health.demoMode ? 'Demo mode' : 'Live AI examiner'}
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-6 md:grid-cols-[1fr_17rem]">
        <div className="min-w-0 space-y-3">
          {loadError && (
            <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
              {loadError}{' '}
              <button type="button" onClick={() => { setLoadError(null); setReloadKey((k) => k + 1) }} className="font-semibold underline">Retry</button>
            </div>
          )}
          {!questions && !loadError && <p className="text-sm text-slate-500">Loading questions…</p>}
          {questions && questions.length === 0 && <p className="text-sm text-slate-500">No questions available yet.</p>}
          {current && state.attempts.length > 0 && (
            <p className="text-sm text-slate-600">{NEXT_REASON_TEXT[current.reason]}</p>
          )}
          {question && <Session key={`${question.id}-${round}`} question={question} onDone={done} />}
        </div>
        {questions && (
          <ProgressPanel
            state={state}
            questions={questions}
            onReset={() => {
              reset()
              setPick(null)
              setRound((r) => r + 1)
            }}
          />
        )}
      </main>
    </div>
  )
}
