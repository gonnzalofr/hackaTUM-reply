/**
 * New lesson, one step per screen, on the lesson-plan API (#59). Editing a question and typing an own concept stay in
 * the full Lesson Plan editor (/teacher/full).
 */
import { useState, type ReactNode } from 'react'
import { Check, ChevronDown, ChevronRight, FileText, TriangleAlert } from 'lucide-react'
import { MAX_CONCEPTS, MIN_CONCEPTS, type LessonPlan, type LessonPlanResponse } from '@shared/modes/socratic-authoring'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api'
import { useAsync } from '@/lib/use-async'
import { cn } from '@/lib/utils'
import { approveLessonPlan, chooseLessonPlanConcepts, generateLessonPlanQuestions, getLessonPlan, suggestLessonPlan } from '../lessonPlanApi'
import { Inline } from './shared'

const STEPS = ['Material', 'Concepts', 'Questions', 'Approve'] as const

interface Flow {
  plan: LessonPlan | null
  blockers: string[]
  loading: boolean
  busy: string | null
  error: string | null
  readOnly: boolean
  lectureId: string
  run: (key: string, fn: () => Promise<LessonPlanResponse>) => void
}

function useFlow(lectureId: string, readOnly: boolean): Flow {
  const { data, error, loading } = useAsync((signal) => getLessonPlan(lectureId, signal), lectureId)
  const [changed, setChanged] = useState<LessonPlanResponse | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const current = changed ?? data
  return {
    lectureId,
    plan: current?.plan ?? null,
    blockers: current?.blockers ?? [],
    loading,
    busy,
    error: failure ?? error,
    readOnly,
    run: (key, fn) => {
      setBusy(key)
      setFailure(null)
      fn()
        .then(setChanged, (e: unknown) => setFailure(e instanceof Error ? e.message : String(e)))
        .finally(() => setBusy(null))
    },
  }
}

function Material({ flow }: { flow: Flow }) {
  const { data } = useAsync(
    () => apiFetch<{ documents: Array<{ id: string; filename: string; kind: string }> }>(`/lectures/${encodeURIComponent(flow.lectureId)}/documents`),
    flow.lectureId,
  )
  return (
    <div className="space-y-3">
      <ul className="space-y-1">
        {data?.documents.map((d) => (
          <li key={d.id} className="flex items-center gap-3 rounded-lg bg-accent px-3 py-2 text-sm">
            <FileText aria-hidden className="size-4 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{d.filename}</span>
            <span className="text-muted-foreground text-xs">{d.kind}</span>
          </li>
        ))}
      </ul>
      <div className="rounded-xl border border-line-strong border-dashed p-8 text-center text-muted-foreground text-sm">
        Drop slides or textbook pages here
        <span className="mt-1 block text-xs">Uploading from this screen is not connected yet.</span>
      </div>
    </div>
  )
}

/** Remount by key when the plan changes so the ticks follow the saved concepts. */
function Concepts({ flow }: { flow: Flow }) {
  const all = flow.plan ? [...flow.plan.concepts, ...flow.plan.suggestions.filter((s) => !flow.plan!.concepts.some((c) => c.id === s.id))] : []
  const [picked, setPicked] = useState<string[]>(() => flow.plan?.concepts.map((c) => c.id) ?? [])
  const valid = picked.length >= MIN_CONCEPTS && picked.length <= MAX_CONCEPTS
  return (
    <div className="space-y-3">
      <Button variant={all.length ? 'secondary' : 'primary'} size="md" loading={flow.busy === 'suggest'} disabled={flow.readOnly} onClick={() => flow.run('suggest', () => suggestLessonPlan(flow.lectureId))}>
        {all.length ? 'Read the material again' : 'Read my material and propose concepts'}
      </Button>
      <ul className="space-y-1.5">
        {all.map((c) => {
          const on = picked.includes(c.id)
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => setPicked(on ? picked.filter((x) => x !== c.id) : [...picked, c.id])}
                className={cn('flex w-full cursor-pointer items-start gap-3 rounded-lg p-3 text-left surface-ring transition-colors', on ? 'bg-selected' : 'hover:bg-accent')}
              >
                <span className={cn('mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm', on ? 'bg-primary text-primary-foreground' : 'surface-ring')}>
                  {on && <Check aria-hidden className="size-3" />}
                </span>
                <span>
                  <span className="block font-medium text-sm">{c.name}</span>
                  <span className="block text-muted-foreground text-xs">{c.keyIdea}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {all.length > 0 && (
        <div className="flex items-center gap-3">
          <Button
            variant="primary"
            size="md"
            loading={flow.busy === 'concepts'}
            disabled={flow.readOnly || !valid}
            onClick={() => flow.run('concepts', () => chooseLessonPlanConcepts(flow.lectureId, { concepts: picked.map((id) => all.find((c) => c.id === id)!) }))}
          >
            Use these {picked.length}
          </Button>
          <span className="text-muted-foreground text-xs">
            Choose {MIN_CONCEPTS} to {MAX_CONCEPTS}, in teaching order.
          </span>
        </div>
      )}
    </div>
  )
}

function PlanQuestions({ flow }: { flow: Flow }) {
  const questions = flow.plan?.questions ?? []
  return (
    <div className="space-y-3">
      <Button variant={questions.length ? 'secondary' : 'primary'} size="md" loading={flow.busy === 'questions'} disabled={flow.readOnly || !flow.plan?.concepts.length} onClick={() => flow.run('questions', () => generateLessonPlanQuestions(flow.lectureId))}>
        Write the missing questions
      </Button>
      <div className="space-y-1.5">
        {questions.map((q) => (
          // A shared `name` keeps one question open at a time.
          <details key={q.id} name="plan-question" className="group rounded-lg px-3 surface-ring">
            <summary className="flex cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
              <Inline className="min-w-0 flex-1 text-base">{q.stem}</Inline>
              {q.check.status === 'flagged' && (
                <span className="flex items-center gap-1 text-warning-foreground text-xs">
                  <TriangleAlert aria-hidden className="size-3.5" /> Check
                </span>
              )}
              <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-1.5 pb-3">
              {q.check.note && <p className="text-warning-foreground text-xs">{q.check.note}</p>}
              {q.options.map((o) => (
                <p key={o.id} className={cn('rounded-md px-2 py-1 text-sm', o.correct ? 'bg-success/8 text-success-foreground dark:bg-success/16' : 'bg-accent')}>
                  <Inline>{o.text}</Inline>
                  {o.correct && <span className="ml-2 text-xs">Correct</span>}
                </p>
              ))}
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}

function Approve({ flow }: { flow: Flow }) {
  const approved = flow.plan?.approvedAt && !flow.plan.dirty
  return (
    <div className="space-y-3">
      <p className="text-base">
        {flow.plan ? `${flow.plan.concepts.length} concepts, ${flow.plan.questions.length} questions.` : 'Nothing to approve yet.'}{' '}
        <span className="text-muted-foreground">Students see them only after you approve.</span>
      </p>
      {flow.blockers.length > 0 && (
        <ul className="list-disc pl-5 text-muted-foreground text-sm">
          {flow.blockers.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
      <Button variant="primary" size="md" loading={flow.busy === 'approve'} disabled={flow.readOnly || !flow.plan || flow.blockers.length > 0} onClick={() => flow.run('approve', () => approveLessonPlan(flow.lectureId))}>
        {approved ? 'Approved' : 'Approve and publish'}
      </Button>
    </div>
  )
}

const planKey = (flow: Flow) => (flow.plan ? flow.plan.concepts.map((c) => c.id).join() + flow.plan.suggestions.length : 'none')

function stepBody(flow: Flow, i: number): ReactNode {
  return [<Material key="m" flow={flow} />, <Concepts key={planKey(flow)} flow={flow} />, <PlanQuestions key="q" flow={flow} />, <Approve key="a" flow={flow} />][i]
}

const done = (flow: Flow) => [true, (flow.plan?.concepts.length ?? 0) >= MIN_CONCEPTS, (flow.plan?.questions.length ?? 0) > 0, !!flow.plan?.approvedAt && !flow.plan.dirty]
const summary = (flow: Flow) => [
  'Slides and textbook pages',
  flow.plan?.concepts.length ? `${flow.plan.concepts.length} chosen` : 'What the lecture builds on',
  flow.plan?.questions.length ? `${flow.plan.questions.length} written` : 'Written by AI, checked by a second AI',
  'You have the last word',
]

/** One thing on screen, a quiet rail on top, one primary action. */
export function LessonSteps({ lectureId, readOnly }: { lectureId: string; readOnly: boolean }) {
  const flow = useFlow(lectureId, readOnly)
  const [step, setStep] = useState(0)
  if (flow.loading) return <Skeleton className="h-72" />
  return (
    <div className="space-y-8">
      {flow.error && (
        <p role="alert" className="text-destructive-foreground text-sm">
          {flow.error}
        </p>
      )}
      <ol className="grid grid-cols-4 gap-2">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)} className="w-full cursor-pointer space-y-2 text-left">
              <span className={cn('block h-1 rounded-full transition-colors duration-250', i <= step ? 'bg-primary' : 'bg-input')} />
              <span className={cn('flex items-center gap-1.5 text-sm', i === step ? 'text-foreground' : 'text-muted-foreground')}>
                {done(flow)[i] && i !== step && <Check aria-hidden className="size-3.5" />}
                {s}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="space-y-1">
        <h2 className="font-semibold text-2xl">{STEPS[step]}</h2>
        <p className="text-muted-foreground text-sm">{summary(flow)[step]}</p>
      </div>
      {stepBody(flow, step)}
      {step < STEPS.length - 1 && (
        <div className="flex justify-end">
          <Button variant="ghost" size="md" onClick={() => setStep(step + 1)}>
            Next <ChevronRight aria-hidden />
          </Button>
        </div>
      )}
    </div>
  )
}
