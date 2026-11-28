/**
 * The professor's Socratic report: class-level results on the lecture's foundational questions, a drill-down per
 * question (how the answers split, the most common misconception, what happened after a wrong answer)
 * and an on-demand suggestion for adapting the lecture. Class level only: no student is ever named.
 * Data: GET /api/lectures/:id/socratic-report, POST .../questions/:questionId/suggestion (server/socratic/report.ts).
 */
import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import type { QuestionStats, QuestionSuggestion, ReportCohort, SocraticReport as Report, TopicStats } from '@shared/modes/socratic'
import { Markdown } from '../../components/Markdown'
import { apiFetch } from '../../lib/api'
import { useAsync } from '../../lib/use-async'

/** Markdown + KaTeX as phrasing content (spans only), for text inside sentences, rows and buttons. */
function Inline({ children, className }: { children: string; className?: string }) {
  return (
    <span className={`vit-md ${className ?? ''}`}>
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]} components={{ p: ({ children: c }) => <>{c}</> }}>
        {children}
      </ReactMarkdown>
    </span>
  )
}

const pct = (x: number | null | undefined) => (x === null || x === undefined ? '—' : `${Math.round(x * 100)}%`)

const query = (cohort: ReportCohort | null) => (cohort ? `?cohort=${cohort}` : '')
const getReport = (lectureId: string, cohort: ReportCohort | null, signal: AbortSignal) =>
  apiFetch<Report>(`/lectures/${encodeURIComponent(lectureId)}/socratic-report${query(cohort)}`, { signal })
const getSuggestion = (lectureId: string, questionId: string, cohort: ReportCohort) =>
  apiFetch<QuestionSuggestion>(
    `/lectures/${encodeURIComponent(lectureId)}/socratic-report/questions/${encodeURIComponent(questionId)}/suggestion${query(cohort)}`,
    { method: 'POST', body: {} },
  )

export function SocraticReport({ lectureId }: { lectureId: string }) {
  const [cohort, setCohort] = useState<ReportCohort | null>(null) // null = the server's default
  const { data, error, loading } = useAsync((signal) => getReport(lectureId, cohort, signal), `${lectureId}:${cohort ?? ''}`)
  const [selected, setSelected] = useState<string | null>(null)

  if (loading) return <Card title="Socratic insights">Loading the class results…</Card>
  if (error || !data) return <Card title="Socratic insights">No Socratic results for this lecture yet.</Card>

  const question = data.questions.find((q) => q.questionId === selected) ?? null
  const topicTitle = (nodeId: string) => data.topics.find((t) => t.nodeId === nodeId)?.title ?? nodeId

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <header className="space-y-1">
        <h2 className="text-lg font-semibold">Socratic insights</h2>
        <p className="text-sm text-slate-500">How the class did on your foundational questions before the lecture. Class level only: no student is named.</p>
        {data.demoClassAvailable && (
          <div className="flex gap-1" role="group" aria-label="Whose answers to show">
            {(['simulated', 'students'] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={data.cohort === c}
                onClick={() => {
                  setSelected(null)
                  setCohort(c)
                }}
                className={`rounded-md border px-2 py-1 text-xs ${data.cohort === c ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-600'}`}
              >
                {c === 'simulated' ? 'Demo class (simulated)' : 'Your students'}
              </button>
            ))}
          </div>
        )}
        {data.cohort === 'simulated' && (
          <p className="inline-block rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-800">
            A simulated demo class of {data.simulatedStudents} students, not real data. Your students' answers are shown separately.
          </p>
        )}
      </header>

      <Overview report={data} />
      <Topics topics={data.topics} />

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Most challenging questions</h3>
          {data.hardest.length === 0 && <p className="text-xs text-slate-500">Shown once at least 3 students have answered a question.</p>}
          <ol className="space-y-1.5">
            {data.hardest.map((id, i) => {
              const q = data.questions.find((x) => x.questionId === id)!
              return (
                <li key={id}>
                  <QuestionRow index={i + 1} q={q} topic={topicTitle(q.nodeId)} active={selected === id} onClick={() => setSelected(id)} />
                </li>
              )
            })}
          </ol>
        </div>
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">All foundational questions</h3>
          <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
            {data.questions.map((q) => (
              <li key={q.questionId}>
                <QuestionRow q={q} topic={topicTitle(q.nodeId)} active={selected === q.questionId} onClick={() => setSelected(q.questionId)} />
              </li>
            ))}
          </ul>
        </div>
      </div>

      {question && (
        <QuestionDetail lectureId={lectureId} cohort={data.cohort} q={question} topic={topicTitle(question.nodeId)} onClose={() => setSelected(null)} />
      )}
    </section>
  )
}

function Card({ title, children }: { title: string; children: string }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">{children}</p>
    </section>
  )
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-2xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  )
}

function Overview({ report }: { report: Report }) {
  const p = report.participation
  const dist = report.firstTry.distribution
  const total = dist.reduce((s, d) => s + d.students, 0)
  const tone = ['bg-rose-400', 'bg-amber-300', 'bg-emerald-400']
  const countsHidden = report.roster === null // the server withholds counts below the privacy threshold
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile label="First-try accuracy" value={pct(report.firstTry.classAverage)} hint="foundational questions, no follow-ups" />
        <Tile label="Finished" value={p.completed === null ? 'Hidden' : `${p.completed}`} hint={countsHidden ? 'Below privacy threshold' : `of ${report.roster} students`} />
        <Tile label="In progress" value={p.started === null ? 'Hidden' : `${p.started}`} />
        <Tile label="Not started" value={p.notStarted === null ? 'Hidden' : `${p.notStarted}`} />
      </div>
      {total > 0 && (
        <div>
          <div className="flex h-3 overflow-hidden rounded-full bg-slate-100" aria-label="Students by first-try accuracy">
            {dist.map((d, i) => (
              <div key={d.band} className={tone[i]} style={{ width: `${(d.students / total) * 100}%` }} title={`${d.band}: ${d.students} students`} />
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">{dist.map((d) => `${d.students} students ${d.band}`).join(' · ')}</p>
        </div>
      )}
    </div>
  )
}

function Topics({ topics }: { topics: TopicStats[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <th className="py-1 pr-3 font-medium">Topic</th>
            <th className="py-1 pr-3 font-medium">First try</th>
            <th className="py-1 pr-3 font-medium">Struggled*</th>
            <th className="py-1 pr-3 font-medium">Found it easy*</th>
            <th className="py-1 pr-3 font-medium">"I don't know"</th>
            <th className="py-1 font-medium">Median time</th>
          </tr>
        </thead>
        <tbody>
          {topics.map((t) => (
            <tr key={t.nodeId} className="border-t border-slate-100">
              <td className="py-1.5 pr-3">{t.title}</td>
              {t.hidden ? (
                <td colSpan={5} className="py-1.5 text-xs text-slate-400">
                  Fewer than 3 students so far
                </td>
              ) : (
                <>
                  <td className="py-1.5 pr-3 font-medium">{pct(t.firstTryCorrectRate)}</td>
                  <td className="py-1.5 pr-3">{pct(t.struggled)}</td>
                  <td className="py-1.5 pr-3">{pct(t.foundEasy)}</td>
                  <td className="py-1.5 pr-3">{pct(t.dontKnowRate)}</td>
                  <td className="py-1.5">{t.medianMinutes === null ? '—' : `${t.medianMinutes.toFixed(1)} min`}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-xs text-slate-400">
        * Estimated from answers, not emotions. Struggled: a run of wrong answers (the accuracy-based engagement estimate reached moderate or high frustration). Found it easy: every first try on the topic right.
      </p>
    </div>
  )
}

function QuestionRow({ q, topic, active, onClick, index }: { q: QuestionStats; topic: string; active: boolean; onClick: () => void; index?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-start gap-2 rounded-md border px-3 py-2 text-left text-sm ${active ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:border-slate-400'}`}
    >
      {index !== undefined && <span className="mt-0.5 text-xs font-semibold text-slate-400">{index}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-slate-500">{topic}</span>
        <Inline className="line-clamp-2 block">{q.stem}</Inline>
      </span>
      <span className="shrink-0 text-right">
        <span className={`block font-semibold ${q.correctRate !== null && q.correctRate < 0.6 ? 'text-rose-700' : 'text-slate-900'}`}>{q.hidden ? '—' : pct(q.correctRate)}</span>
        <span className="block text-xs text-slate-400">
          {q.hidden || q.answered === null ? 'Fewer than 3 students answered' : `${q.answered} answered${q.fewAnswers ? ' · few' : ''}`}
        </span>
      </span>
    </button>
  )
}

function QuestionDetail({ lectureId, cohort, q, topic, onClose }: { lectureId: string; cohort: ReportCohort; q: QuestionStats; topic: string; onClose: () => void }) {
  const [suggestion, setSuggestion] = useState<QuestionSuggestion | null>(null)
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState(false)
  const [forQuestion, setForQuestion] = useState(q.questionId)
  if (forQuestion !== q.questionId) {
    setForQuestion(q.questionId)
    setSuggestion(null)
    setFailed(false)
  }

  async function ask() {
    setAsking(true)
    setFailed(false)
    try {
      setSuggestion(await getSuggestion(lectureId, q.questionId, cohort))
    } catch {
      setFailed(true)
    } finally {
      setAsking(false)
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-slate-300 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">
            {q.hidden || q.answered === null ? 'Fewer than 3 students answered' : `${topic} · ${q.answered} students answered`}
          </p>
          <Markdown className="font-medium text-slate-900">{q.stem}</Markdown>
        </div>
        <button type="button" onClick={onClose} className="text-xs text-slate-500 underline">
          Close
        </button>
      </div>

      {q.hidden ? (
        <p className="text-sm text-slate-500">Fewer than 3 students have answered, so the breakdown is hidden to keep answers anonymous.</p>
      ) : (
        <>
          <div className="space-y-1.5">
            <h4 className="text-sm font-semibold">How the class answered (first try)</h4>
            {q.options!.map((o) => (
              <div key={o.optionId} className="space-y-0.5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={`shrink-0 rounded px-1.5 text-xs ${o.correct ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{o.correct ? 'correct' : o.optionId}</span>
                    <Inline>{o.label}</Inline>
                  </span>
                  <span className="shrink-0 font-medium">{pct(o.share)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className={o.correct ? 'h-full bg-emerald-400' : 'h-full bg-rose-300'} style={{ width: `${o.share * 100}%` }} />
                </div>
                {o.belief && o.share > 0 && <p className="text-xs text-slate-500">Belief: <Inline>{o.belief}</Inline></p>}
              </div>
            ))}
            {(q.dontKnowShare ?? 0) > 0 && <p className="text-xs text-slate-500">"I don't know": {pct(q.dontKnowShare)}</p>}
          </div>

          {q.topMisconception && (
            <div className="rounded-md bg-rose-50 p-3 text-sm">
              <p className="font-semibold text-rose-900">Most common misconception: {pct(q.topMisconception.share)} of the class</p>
              <Markdown className="text-rose-900">{q.topMisconception.belief}</Markdown>
              <p className="mt-1 text-xs text-rose-800">
                Your correction: <Inline>{q.topMisconception.correction}</Inline>
              </p>
            </div>
          )}

          {q.afterWrong && (
            <div className="space-y-1">
              <h4 className="text-sm font-semibold">After a wrong first try ({q.afterWrong.wrong} students)</h4>
              <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
                <div className="bg-emerald-400" style={{ width: `${q.afterWrong.resolved * 100}%` }} title="fixed it in the follow-ups" />
                <div className="bg-rose-400" style={{ width: `${q.afterWrong.revealed * 100}%` }} title="needed the answer after 3 follow-ups" />
                <div className="bg-slate-300" style={{ width: `${q.afterWrong.inProgress * 100}%` }} title="still working on it" />
              </div>
              <p className="text-xs text-slate-500">
                {pct(q.afterWrong.resolved)} fixed it in the follow-ups · {pct(q.afterWrong.revealed)} needed the answer after 3 follow-ups
                {q.afterWrong.inProgress > 0 ? ` · ${pct(q.afterWrong.inProgress)} still working on it` : ''}
              </p>
            </div>
          )}

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={ask}
              disabled={asking}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {asking ? 'Thinking…' : suggestion ? 'Suggestion' : 'Suggest how to adapt the lecture'}
            </button>
            {failed && <p className="text-sm text-rose-700">Could not get a suggestion right now. Try again.</p>}
            {suggestion && (
              <div className="space-y-2 rounded-md bg-slate-50 p-3 text-sm">
                <p className="text-xs text-slate-500">{suggestion.source === 'ai' ? 'AI suggestion, from these results and your slides' : 'From your correction text (the AI was unavailable)'}</p>
                <div className="flex flex-wrap gap-1.5">
                  {suggestion.reviseConcepts.map((c) => (
                    <span key={c} className="rounded-full bg-white px-2 py-0.5 text-xs ring-1 ring-slate-200">
                      <Inline>{c}</Inline>
                    </span>
                  ))}
                </div>
                <Markdown className="text-slate-800">{suggestion.adaptLesson}</Markdown>
                {suggestion.slideHint && <p className="text-xs text-slate-600">Slide: {suggestion.slideHint}</p>}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
