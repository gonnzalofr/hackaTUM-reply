/**
 * The professor's Socratic report: class-level results on the lecture's foundational questions, a drill-down per
 * question (how the answers split, the most common misconception, what happened after a wrong answer),
 * class-level tutor signals (`lecturerSignals`), and an on-demand suggestion for adapting the lecture.
 * Class level only (#55): no student is ever named or identified.
 * Data: GET /api/lectures/:id/socratic-report, POST .../questions/:questionId/suggestion (server/socratic/report.ts).
 */
import { AlertTriangle, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import type {
  LecturerSignal,
  QuestionStats,
  QuestionSuggestion,
  ReportCohort,
  SocraticReport as Report,
  TopicStats,
} from '@shared/modes/socratic'
import { BarChart, BarList, ChartFooter, StatTile } from '@/components/data'
import { rehypeKatexPlugins } from '@/components/katex-options'
import { Markdown } from '@/components/Markdown'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api'
import { useAsync } from '@/lib/use-async'
import { cn } from '@/lib/utils'

/** Markdown + KaTeX as phrasing content (spans only), for text inside sentences, rows and buttons. */
export function Inline({ children, className }: { children: string; className?: string }) {
  return (
    <span className={cn('vit-md', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={rehypeKatexPlugins}
        components={{
          p: ({ children: c }) => <>{c}</>,
          img: ({ alt }) => <span className="text-muted-foreground">[image: {alt}]</span>,
          a: ({ children: c }) => <>{c}</>,
        }}
      >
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

export interface SocraticReportViewProps {
  lectureId: string
  report?: Report | null
  loading?: boolean
  error?: string | null
  onCohortChange?: (cohort: ReportCohort) => void
  initialSelectedQuestionId?: string | null
}

/** Pure presentational Socratic report (testable in isolation across cohorts, signals, and themes). */
export function SocraticReportView({
  lectureId,
  report,
  loading,
  error,
  onCohortChange,
  initialSelectedQuestionId = null,
}: SocraticReportViewProps) {
  const [selected, setSelected] = useState<string | null>(initialSelectedQuestionId)

  if (loading) {
    return (
      <section aria-label="Socratic insights" className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="First-try accuracy" loading />
          <StatTile label="Finished" loading />
          <StatTile label="In progress" loading />
          <StatTile label="Not started" loading />
        </div>
        <Card className="gap-3 p-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-24 w-full" />
        </Card>
      </section>
    )
  }

  if (error || !report) {
    return (
      <Card className="gap-2 p-5">
        <h2 className="text-base font-semibold text-foreground">Socratic insights</h2>
        <p className="text-sm text-muted-foreground">No Socratic results for this lecture yet.</p>
      </Card>
    )
  }

  const question = report.questions.find((q) => q.questionId === selected) ?? null
  const noQuestions = report.participation.foundationalQuestions === 0
  const topicTitle = (nodeId: string) => report.topics.find((t) => t.nodeId === nodeId)?.title ?? nodeId

  return (
    <section aria-label="Socratic insights" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-lg font-semibold text-foreground">Socratic insights</h2>
          <p className="text-sm text-muted-foreground">
            How the class did on your foundational questions before the lecture. Class level only: no student is named.
          </p>
        </div>
        {report.demoClassAvailable && onCohortChange && (
          <Segmented
            aria-label="Whose answers to show"
            layoutId={`socratic-cohort-${lectureId}`}
            size="xs"
            value={report.cohort}
            onValueChange={(next) => {
              setSelected(null)
              onCohortChange(next as ReportCohort)
            }}
            items={[
              { value: 'simulated', label: 'Demo class (simulated)' },
              { value: 'students', label: 'Your students' },
            ]}
          />
        )}
      </div>

      {report.cohort === 'simulated' && (
        <div
          role="note"
          className="flex flex-wrap items-center gap-2 rounded-lg bg-warning/8 px-3 py-2 text-xs text-warning-foreground surface-ring dark:bg-warning/16"
        >
          <Badge variant="warning" size="sm">
            Simulated
          </Badge>
          <span>
            A simulated demo class of {report.simulatedStudents} students, not real data. Your students' answers are shown separately.
          </span>
        </div>
      )}

      {noQuestions ? (
        <Card className="gap-1 p-4" role="status">
          <p className="text-sm font-medium text-foreground">No foundational questions for this lecture</p>
          <p className="text-xs text-muted-foreground">
            Add them in the lesson plan to see how the class does on them here. What the tutor flags for you appears below.
          </p>
        </Card>
      ) : (
        <Overview report={report} />
      )}

      {report.lecturerSignals && report.lecturerSignals.length > 0 && <LecturerSignalsSection signals={report.lecturerSignals} />}

      {!noQuestions && (
      <>
      <Topics topics={report.topics} />

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="gap-3 p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">Most challenging questions</h3>
            <span className="text-xs text-muted-foreground">Lowest first-try rate</span>
          </div>
          {report.hardest.length === 0 ? (
            <p className="py-4 text-xs text-muted-foreground">Shown once at least 3 students have answered a question.</p>
          ) : (
            <ol className="space-y-1.5">
              {report.hardest.map((id, i) => {
                const q = report.questions.find((x) => x.questionId === id)
                if (!q) return null
                return (
                  <li key={id}>
                    <QuestionRow index={i + 1} q={q} topic={topicTitle(q.nodeId)} active={selected === id} onClick={() => setSelected(id)} />
                  </li>
                )
              })}
            </ol>
          )}
        </Card>

        <Card className="gap-3 p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">All foundational questions</h3>
            <span className="tabular text-xs text-muted-foreground">{report.questions.length} total</span>
          </div>
          <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
            {report.questions.map((q) => (
              <li key={q.questionId}>
                <QuestionRow q={q} topic={topicTitle(q.nodeId)} active={selected === q.questionId} onClick={() => setSelected(q.questionId)} />
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {question && (
        <QuestionDetail
          lectureId={lectureId}
          cohort={report.cohort}
          q={question}
          topic={topicTitle(question.nodeId)}
          onClose={() => setSelected(null)}
        />
      )}
      </>
      )}
    </section>
  )
}

export function SocraticReport({ lectureId }: { lectureId: string }) {
  const [cohort, setCohort] = useState<ReportCohort | null>(null) // null = the server's default
  const { data, error, loading } = useAsync((signal) => getReport(lectureId, cohort, signal), `${lectureId}:${cohort ?? ''}`)
  return <SocraticReportView lectureId={lectureId} report={data} loading={loading} error={error} onCohortChange={setCohort} />
}

function Overview({ report }: { report: Report }) {
  const p = report.participation
  const dist = report.firstTry.distribution
  const total = dist.reduce((s, d) => s + d.students, 0)
  const countsHidden = report.roster === null
  const avgPct = report.firstTry.classAverage === null ? null : Math.round(report.firstTry.classAverage * 100)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="First-try accuracy" value={avgPct} unit={avgPct !== null ? '%' : undefined} />
        <StatTile
          label="Finished"
          value={p.completed}
          unit={!countsHidden && p.completed !== null ? `/ ${report.roster}` : undefined}
        />
        <StatTile label="In progress" value={p.started} />
        <StatTile label="Not started" value={p.notStarted} />
      </div>

      {countsHidden && (
        <p className="text-xs text-muted-foreground">
          Participation counts are hidden while fewer than 3 students have answered foundational questions.
        </p>
      )}

      {total > 0 && (
        <BarChart
          data={dist.map((d) => ({ label: d.band, value: d.students }))}
          label="Students by first-try accuracy"
          title="First-try score distribution"
          description="Foundational questions only, before follow-ups"
          valueFormat={(n) => `${n} students`}
          height={180}
          tone="teal"
          footer={
            <ChartFooter note={`${total} students`}>
              {dist.map((d) => `${d.students} ${d.band}`).join(' · ')}
            </ChartFooter>
          }
        />
      )}
    </div>
  )
}

function LecturerSignalsSection({ signals }: { signals: readonly LecturerSignal[] }) {
  return (
    <Card className="gap-3 p-4" aria-label="Class tutor signals">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Class tutor signals</h3>
          <p className="text-xs text-muted-foreground">
            Aggregated tutor flags and check-in misconceptions per concept (shown only with 3 or more students).
          </p>
        </div>
        <Badge variant="outline" size="sm">
          Class level only
        </Badge>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {signals.map((signal) => {
          const misconceptions = signal.misconceptions ?? []
          const hasVisible = signal.flaggedStudents !== null || misconceptions.length > 0 || signal.unknownIdeas !== undefined
          return (
            <div key={signal.nodeId} className="space-y-2.5 rounded-lg bg-card p-3 surface-ring">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-medium text-foreground">{signal.title}</h4>
                {signal.flaggedStudents !== null && (
                  <Badge variant="warning" size="sm">
                    <AlertTriangle aria-hidden />
                    {signal.flaggedStudents} flagged stuck
                  </Badge>
                )}
              </div>
              {misconceptions.length > 0 ? (
                <BarList
                  label={`${signal.title} check-in misconceptions`}
                  items={misconceptions.map((m) => ({
                    id: m.id,
                    label: m.text ?? m.id,
                    value: m.students,
                  }))}
                  tone="bad"
                  valueFormat={(n) => `${n} students`}
                  maxRows={5}
                />
              ) : signal.unknownIdeas ? null : !hasVisible ? (
                <p className="text-xs text-muted-foreground">Hidden while fewer than 3 students per signal.</p>
              ) : (
                <p className="text-xs text-muted-foreground">No check-in misconception reached the 3-student threshold yet.</p>
              )}
              {signal.unknownIdeas && (
                <p className="text-xs text-muted-foreground">
                  {signal.unknownIdeas.students} students explained a wrong idea that is not on your list{signal.unknownIdeas.ideas.length > 0 ? `: ${signal.unknownIdeas.ideas.join('; ')}` : '.'}
                </p>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

function Topics({ topics }: { topics: TopicStats[] }) {
  return (
    <Card className="gap-3 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">Performance by topic</h3>
        <span className="text-xs text-muted-foreground">First-try accuracy &amp; pacing</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-muted-foreground">
            <tr>
              <th className="py-2 pr-3 font-medium">Topic</th>
              <th className="py-2 pr-3 font-medium">First try</th>
              <th className="py-2 pr-3 font-medium">Struggled*</th>
              <th className="py-2 pr-3 font-medium">Found it easy*</th>
              <th className="py-2 pr-3 font-medium">"I don't know"</th>
              <th className="py-2 font-medium">Median time</th>
            </tr>
          </thead>
          <tbody>
            {topics.map((t) => (
              <tr key={t.nodeId} className="border-t border-border text-foreground transition-colors hover:bg-accent">
                <td className="py-2 pr-3 font-medium">{t.title}</td>
                {t.hidden ? (
                  <td colSpan={5} className="py-2 text-xs text-muted-foreground">
                    Fewer than 3 students so far
                  </td>
                ) : (
                  <>
                    <td className="tabular py-2 pr-3 font-medium">{pct(t.firstTryCorrectRate)}</td>
                    <td className="tabular py-2 pr-3 text-text-secondary">{pct(t.struggled)}</td>
                    <td className="tabular py-2 pr-3 text-text-secondary">{pct(t.foundEasy)}</td>
                    <td className="tabular py-2 pr-3 text-text-secondary">{pct(t.dontKnowRate)}</td>
                    <td className="tabular py-2 text-text-secondary">{t.medianMinutes === null ? '—' : `${t.medianMinutes.toFixed(1)} min`}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        * Estimated from answers, not emotions. Struggled: a run of wrong answers (the accuracy-based engagement estimate reached moderate or high frustration). Found it easy: every first try on the topic right.
      </p>
    </Card>
  )
}

function QuestionRow({ q, topic, active, onClick, index }: { q: QuestionStats; topic: string; active: boolean; onClick: () => void; index?: number }) {
  const lowRate = q.correctRate !== null && q.correctRate < 0.6
  return (
    <Card
      interactive
      render={<button type="button" onClick={onClick} aria-pressed={active} />}
      className={cn(
        'w-full flex-row items-start gap-2.5 px-3 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active ? 'bg-selected text-foreground' : 'bg-card text-foreground',
      )}
    >
      {index !== undefined && <span className="tabular mt-0.5 font-mono text-xs font-medium text-muted-foreground">{index}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">{topic}</span>
        <Inline className="line-clamp-2 block text-foreground">{q.stem}</Inline>
      </span>
      <span className="shrink-0 text-right">
        <span className={cn('tabular block font-semibold', lowRate ? 'text-destructive-foreground' : 'text-foreground')}>
          {q.hidden ? '—' : pct(q.correctRate)}
        </span>
        <span className="block text-xs text-muted-foreground">
          {q.hidden || q.answered === null ? 'Fewer than 3 students' : `${q.answered} answered${q.fewAnswers ? ' · few' : ''}`}
        </span>
      </span>
    </Card>
  )
}

/** The AI (or template) suggestion for one question. */
export function SuggestionCard({ suggestion }: { suggestion: QuestionSuggestion }) {
  return (
    <div className="space-y-2.5 rounded-lg bg-card p-3.5 text-sm surface-ring">
      <p className="text-xs text-muted-foreground">
        {suggestion.source === 'ai' ? 'AI suggestion, from these results and your slides' : 'From your correction text (the AI was unavailable)'}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {suggestion.reviseConcepts.map((c) => (
          <Chip key={c}>
            <Inline>{c}</Inline>
          </Chip>
        ))}
      </div>
      <Markdown className="text-text-secondary">{suggestion.adaptLesson}</Markdown>
      {suggestion.slideHint && (
        <div className="flex flex-wrap items-baseline gap-1 text-xs text-muted-foreground">
          <span>Slide:</span>
          <Markdown className="min-w-0 text-muted-foreground">{suggestion.slideHint}</Markdown>
        </div>
      )}
    </div>
  )
}

function QuestionDetail({
  lectureId,
  cohort,
  q,
  topic,
  onClose,
}: {
  lectureId: string
  cohort: ReportCohort
  q: QuestionStats
  topic: string
  onClose: () => void
}) {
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
    <Card className="gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-xs text-muted-foreground">
            {q.hidden || q.answered === null ? 'Fewer than 3 students answered' : `${topic} · ${q.answered} students answered`}
          </p>
          <Markdown className="font-medium text-foreground">{q.stem}</Markdown>
        </div>
        <Button variant="ghost" size="xs" onClick={onClose} aria-label="Close question detail">
          <X aria-hidden />
          Close
        </Button>
      </div>

      {q.hidden ? (
        <p className="text-sm text-muted-foreground">
          Fewer than 3 students have answered, so the breakdown is hidden to keep answers anonymous.
        </p>
      ) : (
        <>
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-foreground">How the class answered (first try)</h4>
            {q.options!.map((o) => (
              <div key={o.optionId} className="space-y-1">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2 text-foreground">
                    <Badge variant={o.correct ? 'success' : 'secondary'} size="sm">
                      {o.correct ? 'correct' : o.optionId}
                    </Badge>
                    <Inline>{o.label}</Inline>
                  </span>
                  <span className="tabular shrink-0 font-medium text-foreground">{pct(o.share)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${o.label}: ${pct(o.share)}`}>
                  <div
                    className={cn('h-full rounded-full', o.correct ? 'bg-state-consolidated' : 'bg-state-struggling')}
                    style={{ width: `${Math.round(o.share * 100)}%` }}
                  />
                </div>
                {o.belief && o.share > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Belief: <Inline>{o.belief}</Inline>
                  </p>
                )}
              </div>
            ))}
            {(q.dontKnowShare ?? 0) > 0 && <p className="text-xs text-muted-foreground">"I don't know": {pct(q.dontKnowShare)}</p>}
          </div>

          {q.topMisconception && (
            <div className="space-y-1 rounded-lg bg-destructive/8 p-3.5 text-sm surface-ring dark:bg-destructive/16">
              <p className="font-semibold text-destructive-foreground">
                Most common misconception: {pct(q.topMisconception.share)} of the class
              </p>
              <Markdown className="text-foreground">{q.topMisconception.belief}</Markdown>
              <p className="text-xs text-text-secondary">
                Your correction: <Inline>{q.topMisconception.correction}</Inline>
              </p>
            </div>
          )}

          {q.afterWrong && (
            <div className="space-y-1.5">
              <h4 className="text-sm font-semibold text-foreground">After a wrong first try ({q.afterWrong.wrong} students)</h4>
              <div
                className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={`${pct(q.afterWrong.resolved)} fixed in follow-ups, ${pct(q.afterWrong.revealed)} needed the answer after 3 follow-ups, ${pct(q.afterWrong.inProgress)} still working`}
              >
                {q.afterWrong.resolved > 0 && (
                  <div
                    className="rounded-full bg-state-consolidated"
                    style={{ width: `${q.afterWrong.resolved * 100}%` }}
                    title="Fixed it in the follow-ups"
                  />
                )}
                {q.afterWrong.revealed > 0 && (
                  <div
                    className="rounded-full bg-state-struggling"
                    style={{ width: `${q.afterWrong.revealed * 100}%` }}
                    title="Needed the answer after 3 follow-ups"
                  />
                )}
                {q.afterWrong.inProgress > 0 && (
                  <div
                    className="rounded-full bg-state-upcoming"
                    style={{ width: `${q.afterWrong.inProgress * 100}%` }}
                    title="Still working on it"
                  />
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {pct(q.afterWrong.resolved)} fixed it in the follow-ups · {pct(q.afterWrong.revealed)} needed the answer after 3 follow-ups
                {q.afterWrong.inProgress > 0 ? ` · ${pct(q.afterWrong.inProgress)} still working on it` : ''}
              </p>
            </div>
          )}

          <div className="space-y-3 border-t border-border pt-3">
            {/* One suggestion per question: it is cached per answer count on the server, so a second click would only repeat it. */}
            {!suggestion && (
              <Button variant="secondary" size="md" onClick={() => void ask()} loading={asking}>
                <Sparkles aria-hidden />
                {asking ? 'Thinking…' : 'Suggest how to adapt the lecture'}
              </Button>
            )}
            {failed && (
              <p role="alert" className="text-sm text-destructive-foreground">
                Could not get a suggestion right now. Try again.
              </p>
            )}
            {suggestion && <SuggestionCard suggestion={suggestion} />}
          </div>
        </>
      )}
    </Card>
  )
}
