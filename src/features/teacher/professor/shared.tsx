/** What the professor report views share. Same API and privacy rules as the full report: class level only. */
import { useState, type ReactNode } from 'react'
import { ChevronRight, Sparkles } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import { useSearchParams } from 'react-router'
import remarkMath from 'remark-math'
import { REPORT_COHORTS, type QuestionStats, type QuestionSuggestion, type SocraticReport as Report } from '@shared/modes/socratic'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api'
import { useAsync } from '@/lib/use-async'
import { cn } from '@/lib/utils'
import { SuggestionCard } from '../SocraticReport'
import { pct } from './format'

export function Inline({ children, className }: { children: string; className?: string }) {
  return (
    <span className={cn('vit-md', className)}>
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]} components={{ p: ({ children: c }) => <>{c}</> }}>
        {children}
      </ReactMarkdown>
    </span>
  )
}

/** Loads the report for the cohort in the URL, offers the switch, and always says when the class is simulated. */
export function WithReport({ lectureId, children }: { lectureId: string; children: (report: Report) => ReactNode }) {
  const [params, setParams] = useSearchParams()
  const cohort = REPORT_COHORTS.find((c) => c === params.get('cohort')) ?? null // null = the server's default
  const { data, error, loading } = useAsync(
    (signal) => apiFetch<Report>(`/lectures/${encodeURIComponent(lectureId)}/socratic-report${cohort ? `?cohort=${cohort}` : ''}`, { signal }),
    `${lectureId}:${cohort ?? ''}`,
  )
  if (loading) return <Skeleton className="h-72" />
  if (error || !data) return <p className="text-muted-foreground text-sm">No Socratic results for this lecture yet.</p>
  return (
    <div className="space-y-6">
      {data.demoClassAvailable && (
        <Segmented
          size="xs"
          aria-label="Whose answers to show"
          layoutId="professor-cohort"
          value={data.cohort}
          onValueChange={(v) =>
            setParams(
              (p) => {
                p.set('cohort', v)
                return p
              },
              { replace: true },
            )
          }
          items={[
            { value: 'simulated', label: 'Demo class (simulated)' },
            { value: 'students', label: 'Your students' },
          ]}
        />
      )}
      {data.cohort === 'simulated' && (
        <p role="note" className="rounded-lg bg-warning/8 px-3 py-2 text-warning-foreground text-xs dark:bg-warning/16">
          A simulated demo class of {data.simulatedStudents} students, not real data.
        </p>
      )}
      {children(data)}
    </div>
  )
}

/** The one "Next" of a report view, in the bottom-right corner of the window. */
export function NextButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <Button variant="secondary" size="md" className="fixed right-6 bottom-6 z-10" disabled={disabled} onClick={onClick}>
      Next
      <ChevronRight aria-hidden />
    </Button>
  )
}

/** Share of the first-try picks per option, the correct one and the most picked mistake named. */
export function Answers({ q }: { q: QuestionStats }) {
  if (q.hidden || !q.options) return <p className="text-muted-foreground text-sm">Hidden: fewer than 3 students have answered.</p>
  return (
    <ul className="space-y-3">
      {q.options.map((o) => {
        const top = !o.correct && o.misconceptionId !== null && o.misconceptionId === q.topMisconception?.id
        return (
          <li key={o.optionId} className="space-y-1">
            <div className="flex justify-between gap-4 text-sm">
              <span>
                <Inline>{o.label}</Inline>
                {o.correct && <span className="ml-2 text-success-foreground text-xs">Correct</span>}
                {top && <span className="ml-2 text-destructive-foreground text-xs">Most picked mistake</span>}
              </span>
              <span className="tabular font-medium">{pct(o.share)}</span>
            </div>
            <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className={cn('h-full rounded-full', o.correct ? 'bg-green' : top ? 'bg-red' : 'bg-muted-foreground')} style={{ width: `${o.share * 100}%` }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function Suggest({ report, questionId }: { report: Report; questionId: string }) {
  const [suggestion, setSuggestion] = useState<QuestionSuggestion | null>(null)
  const [state, setState] = useState<'idle' | 'asking' | 'failed'>('idle')
  async function ask() {
    setState('asking')
    try {
      setSuggestion(
        await apiFetch<QuestionSuggestion>(
          `/lectures/${encodeURIComponent(report.lectureId)}/socratic-report/questions/${encodeURIComponent(questionId)}/suggestion?cohort=${report.cohort}`,
          { method: 'POST', body: {} },
        ),
      )
      setState('idle')
    } catch {
      setState('failed')
    }
  }
  if (suggestion) return <SuggestionCard suggestion={suggestion} />
  return (
    <div className="space-y-2">
      <Button variant="secondary" size="md" loading={state === 'asking'} onClick={() => void ask()}>
        <Sparkles aria-hidden />
        Suggest how to adapt the lecture
      </Button>
      {state === 'failed' && <p className="text-destructive-foreground text-sm">Could not get a suggestion. Try again.</p>}
    </div>
  )
}
