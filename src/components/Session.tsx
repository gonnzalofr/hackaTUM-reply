/**
 * One round of "Teach Kai": Kai opens with a wrong take → the learner rates confidence and
 * explains → Kai reacts and asks a confused follow-up (max 2) → Kai's notes are revealed → reflection.
 * OWNER: Teammate B (flow) / D (demo affordances like example answers).
 */
import { Fragment, useState, type ReactNode } from 'react'
import { ApiFailure, api } from '../lib/api'
import { MAX_ANSWER_CHARS, type Assessment, type AttemptRecord, type PublicQuestion, type Turn } from '../types/contracts'
import { ConfidencePicker } from './ConfidencePicker'
import { KaiAvatar, KaiNotes } from './KaiNotes'

type Phase = 'answer' | 'followup' | 'reflect'

const SOURCE_NOTE: Record<Assessment['source'], string | null> = {
  live: null,
  demo: 'Offline demo grading (keyword-based).',
  fallback: 'The AI was unavailable, so this was graded offline (keyword-based).',
}

/** Kai's in-character reaction. Derived in code from the assessment, so it can never leak an answer. */
function kaiReaction(a: Assessment, prev: Assessment | undefined): string {
  if (a.final && a.score === 1) return 'Ohh, that actually makes sense now. Thanks!'
  if (a.final) return 'Okay… I’ll ask the tutor about the rest. Here’s what I wrote down.'
  if (a.belief.status === 'reinforced') return 'Yes! I knew it.'
  if (a.belief.status === 'corrected' && prev?.belief.status !== 'corrected') return 'Wait, really? So I had that wrong…'
  if (a.score >= 0.5) return 'Okay, I think I’m getting there, but…'
  return 'Hmm, I’m not sure I follow yet.'
}

export function Session({ question, onDone }: { question: PublicQuestion; onDone: (a: AttemptRecord) => void }) {
  const [phase, setPhase] = useState<Phase>('answer')
  const [confidence, setConfidence] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [firstAnswer, setFirstAnswer] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  /** One assessment per learner message, oldest first. */
  const [history, setHistory] = useState<Assessment[]>([])
  const [reflection, setReflection] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const result = history.at(-1) ?? null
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
      if (isFirst) setFirstAnswer(answer)
      setTurns(nextTurns)
      setHistory((h) => [...h, a])
      setDraft('')
      setPhase(a.final ? 'reflect' : 'followup')
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : 'Something went wrong. Try again.')
    } finally {
      setLoading(false)
    }
  }

  function finish() {
    const first = history[0]
    if (!result || !first || confidence === null) return
    const firstClaims = new Map(first.claims.map((c) => [c.claimId, c.status]))
    onDone({
      questionId: question.id,
      conceptId: question.conceptId,
      difficulty: question.difficulty,
      firstScore: first.score,
      finalScore: result.score,
      confidence,
      spottedMistake: first.belief.status === 'corrected',
      // Every misconception agreed with at any point this round, so the next question can confront it.
      misconceptionIds: [...new Set(history.flatMap((a) => a.misconceptions.map((m) => m.id)))],
      claimOutcomes: result.claims.map((c) => ({
        claimId: c.claimId,
        firstStatus: firstClaims.get(c.claimId) ?? 'missing',
        finalStatus: c.status,
        evidence: c.evidence,
      })),
      plantedBelief: {
        misconceptionId: result.belief.misconceptionId,
        firstStatus: first.belief.status,
        finalStatus: result.belief.status,
      },
      finalMisconceptionIds: result.misconceptions.map((m) => m.id),
      reflection: reflection.trim() || null,
      ts: Date.now(),
    })
  }

  const learnerMessages = [firstAnswer, ...turns.map((t) => t.answer)]
  const first = history[0]

  return (
    <section className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
          {question.conceptName} · Level {question.difficulty}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          <span className="font-medium text-slate-800">Exam question:</span> {question.prompt}
        </p>
        <p className="mt-2 text-sm text-slate-500">
          Kai, your study buddy, has this one wrong. Set Kai straight in your own words. Kai will ask about whatever still doesn’t
          make sense, but Kai doesn’t know the answer, so you have to do the thinking.
        </p>
      </div>

      <ol className="space-y-3" aria-label="Conversation with Kai" aria-live="polite">
        <KaiBubble>{question.opening}</KaiBubble>
        {history.map((a, i) => (
          <Fragment key={i}>
            <YouBubble>{learnerMessages[i]}</YouBubble>
            <KaiBubble>
              <span>{kaiReaction(a, history[i - 1])}</span>
              {a.followUp && <span className="mt-1 block font-medium">{a.followUp}</span>}
            </KaiBubble>
          </Fragment>
        ))}
      </ol>

      {phase === 'answer' && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <ConfidencePicker value={confidence} onChange={setConfidence} />
          <AnswerBox value={draft} onChange={setDraft} label="Your reply to Kai" disabled={loading} />
          {question.examples.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Try an example:</span>
              {question.examples.map((ex) => (
                <button key={ex.label} type="button" onClick={() => setDraft(ex.text)} className="rounded-full border border-slate-300 px-2.5 py-1 hover:border-indigo-400 hover:text-indigo-700">
                  {ex.label} reply
                </button>
              ))}
            </div>
          )}
          <SubmitRow canSubmit={canSubmit} loading={loading} onSubmit={submit} hint={confidence === null ? 'Pick a confidence level first.' : draft.trim() ? null : 'Write at least one sentence.'} />
        </div>
      )}

      {phase === 'followup' && (
        <div className="space-y-4 rounded-xl border border-indigo-200 bg-indigo-50 p-5">
          <AnswerBox value={draft} onChange={setDraft} label={`Answer Kai (question ${turns.length + 1} of 2)`} disabled={loading} />
          <SubmitRow canSubmit={canSubmit} loading={loading} onSubmit={submit} hint={draft.trim() ? null : 'Write at least one sentence.'} />
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <span>{error}</span>
          <button type="button" onClick={submit} className="shrink-0 font-semibold underline">Retry</button>
        </div>
      )}

      {result && (
        <div className="space-y-2">
          <KaiNotes assessment={result} />
          {SOURCE_NOTE[result.source] && <p className="text-xs text-slate-500">{SOURCE_NOTE[result.source]}</p>}
        </div>
      )}

      {phase === 'reflect' && result && first && (
        <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
          <p className="font-semibold text-emerald-900">
            Kai understood {Math.round(first.score * 100)}% after your first explanation → {Math.round(result.score * 100)}% now.
          </p>
          <p className="text-sm text-emerald-900">
            {first.belief.status === 'corrected'
              ? 'You spotted Kai’s mistake on your own.'
              : first.belief.status === 'reinforced'
                ? 'Your first reply went along with Kai’s mistake.'
                : 'Your first reply didn’t address Kai’s mistake yet.'}
          </p>
          <label className="block text-sm text-emerald-900" htmlFor="reflection">
            Reflection: what did Kai’s questions make you realise was missing from your first explanation?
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

function KaiBubble({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <KaiAvatar />
      <div className="min-w-0 max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-4 py-2.5 text-sm text-slate-800 shadow-sm ring-1 ring-slate-200">
        <span className="sr-only">Kai: </span>
        {children}
      </div>
    </li>
  )
}

function YouBubble({ children }: { children: ReactNode }) {
  return (
    <li className="flex justify-end">
      <p className="min-w-0 max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-indigo-600 px-4 py-2.5 text-sm text-white">
        <span className="sr-only">You: </span>
        {children}
      </p>
    </li>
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
        className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm focus:border-indigo-500 focus:outline-none disabled:bg-slate-50"
      />
    </div>
  )
}

function SubmitRow({ canSubmit, loading, onSubmit, hint }: { canSubmit: boolean; loading: boolean; onSubmit: () => void; hint: string | null }) {
  return (
    <div className="flex items-center gap-3">
      <button type="button" onClick={onSubmit} disabled={!canSubmit} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300">
        {loading ? 'Kai is thinking…' : 'Send to Kai'}
      </button>
      {hint && !loading && <span className="text-xs text-slate-500">{hint}</span>}
    </div>
  )
}
