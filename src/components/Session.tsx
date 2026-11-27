/**
 * One question round: CHALLENGE → ACTION → FEEDBACK → (follow-ups) → REFLECTION.
 * OWNER: Teammate B (flow) / D (demo affordances like example answers).
 */
import { useState } from 'react'
import { ApiFailure, api } from '../lib/api'
import { MAX_ANSWER_CHARS, type Assessment, type AttemptRecord, type PublicQuestion, type Turn } from '../types/contracts'
import { ClaimList } from './ClaimList'
import { ConfidencePicker } from './ConfidencePicker'

type Phase = 'answer' | 'followup' | 'reflect'

const SOURCE_NOTE: Record<Assessment['source'], string | null> = {
  live: null,
  demo: 'Offline demo grading (keyword-based).',
  fallback: 'The AI examiner was unavailable, so this was graded offline (keyword-based).',
}

export function Session({ question, onDone }: { question: PublicQuestion; onDone: (a: AttemptRecord) => void }) {
  const [phase, setPhase] = useState<Phase>('answer')
  const [confidence, setConfidence] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [firstAnswer, setFirstAnswer] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [result, setResult] = useState<Assessment | null>(null)
  const [firstScore, setFirstScore] = useState<number | null>(null)
  const [reflection, setReflection] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = draft.trim().length > 0 && confidence !== null && !loading

  async function submit() {
    if (!canSubmit || confidence === null) return
    setLoading(true)
    setError(null)
    const isFirst = phase === 'answer'
    const nextTurns = isFirst ? [] : [...turns, { followUp: result!.followUp!, answer: draft.trim() }]
    const answer = isFirst ? draft.trim() : firstAnswer
    try {
      const a = await api.assess({ questionId: question.id, answer, confidence, turns: nextTurns })
      if (isFirst) {
        setFirstAnswer(answer)
        setFirstScore(a.score)
      }
      setTurns(nextTurns)
      setResult(a)
      setDraft('')
      setPhase(a.final ? 'reflect' : 'followup')
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : 'Something went wrong. Try again.')
    } finally {
      setLoading(false)
    }
  }

  function finish() {
    if (!result || confidence === null || firstScore === null) return
    onDone({
      questionId: question.id,
      conceptId: question.conceptId,
      difficulty: question.difficulty,
      firstScore,
      finalScore: result.score,
      confidence,
      misconceptionIds: result.misconceptions.map((m) => m.id),
      reflection: reflection.trim() || null,
      ts: Date.now(),
    })
  }

  return (
    <section className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
          {question.conceptName} · Level {question.difficulty}
        </p>
        <h2 className="mt-1 text-lg font-semibold text-pretty text-slate-900">{question.prompt}</h2>
        <p className="mt-2 text-sm text-slate-500">
          Explain it in your own words, as you would in an oral exam. The examiner will push on the weakest part of your reasoning. It
          won’t give you the answer.
        </p>
      </div>

      {phase === 'answer' && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <ConfidencePicker value={confidence} onChange={setConfidence} />
          <AnswerBox value={draft} onChange={setDraft} label="Your explanation" disabled={loading} />
          {question.examples.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Try an example:</span>
              {question.examples.map((ex) => (
                <button key={ex.label} type="button" onClick={() => setDraft(ex.text)} className="rounded-full border border-slate-300 px-2.5 py-1 hover:border-indigo-400 hover:text-indigo-700">
                  {ex.label} answer
                </button>
              ))}
            </div>
          )}
          <SubmitRow canSubmit={canSubmit} loading={loading} onSubmit={submit} hint={confidence === null ? 'Pick a confidence level first.' : draft.trim() ? null : 'Write at least one sentence.'} />
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <span>{error}</span>
          <button type="button" onClick={submit} className="shrink-0 font-semibold underline">Retry</button>
        </div>
      )}

      {result && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5" aria-live="polite">
          <div className="flex items-baseline justify-between">
            <h3 className="font-semibold text-slate-900">Examiner’s read of your reasoning</h3>
            <span className="text-sm tabular-nums text-slate-500">
              {result.claims.filter((c) => c.status === 'covered').length}/{result.claims.length} key ideas
            </span>
          </div>
          <ClaimList claims={result.claims} />
          {result.misconceptions.map((m) => (
            <p key={m.id} className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-sm text-orange-900">
              <span className="font-semibold">Watch out:</span> {m.text}
            </p>
          ))}
          {SOURCE_NOTE[result.source] && <p className="text-xs text-slate-500">{SOURCE_NOTE[result.source]}</p>}
        </div>
      )}

      {phase === 'followup' && result?.followUp && (
        <div className="space-y-4 rounded-xl border border-indigo-200 bg-indigo-50 p-5">
          <p className="text-sm font-semibold text-indigo-900">
            Examiner · follow-up {turns.length + 1}
          </p>
          <p className="text-base text-indigo-950">{result.followUp}</p>
          <AnswerBox value={draft} onChange={setDraft} label="Your answer" disabled={loading} />
          <SubmitRow canSubmit={canSubmit} loading={loading} onSubmit={submit} hint={draft.trim() ? null : 'Write at least one sentence.'} />
        </div>
      )}

      {phase === 'reflect' && result && (
        <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
          <p className="font-semibold text-emerald-900">
            Round complete: {Math.round((firstScore ?? 0) * 100)}% on your first answer → {Math.round(result.score * 100)}% now.
          </p>
          <label className="block text-sm text-emerald-900" htmlFor="reflection">
            Reflection: what was missing or wrong in your first explanation?
          </label>
          <textarea id="reflection" value={reflection} onChange={(e) => setReflection(e.target.value)} rows={2} className="w-full rounded-lg border border-emerald-300 bg-white p-2 text-sm" />
          <button type="button" onClick={finish} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
            Next question
          </button>
        </div>
      )}
    </section>
  )
}

function AnswerBox({ value, onChange, label, disabled }: { value: string; onChange: (v: string) => void; label: string; disabled: boolean }) {
  return (
    <div>
      <label className="text-sm font-medium text-slate-700" htmlFor="answer">{label}</label>
      <textarea
        id="answer"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={MAX_ANSWER_CHARS}
        rows={5}
        disabled={disabled}
        className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none disabled:bg-slate-50"
      />
    </div>
  )
}

function SubmitRow({ canSubmit, loading, onSubmit, hint }: { canSubmit: boolean; loading: boolean; onSubmit: () => void; hint: string | null }) {
  return (
    <div className="flex items-center gap-3">
      <button type="button" onClick={onSubmit} disabled={!canSubmit} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300">
        {loading ? 'Examiner is reading…' : 'Submit'}
      </button>
      {hint && !loading && <span className="text-xs text-slate-500">{hint}</span>}
    </div>
  )
}
