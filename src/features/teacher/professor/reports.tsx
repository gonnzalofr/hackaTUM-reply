/** The professor report: Overview (two rings), Briefing (what to fix in class) and Focus (one question at a time). */
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import type { QuestionStats, SocraticReport as Report } from '@shared/modes/socratic'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { hardestOf, pct } from './format'
import { Answers, Inline, Suggest } from './shared'
import { StatRing } from './StatRing'

const ZONES = {
  frustration: { name: 'Frustrated', color: 'bg-red' },
  sweet_spot: { name: 'Sweet spot', color: 'bg-green' },
  boredom: { name: 'Bored', color: 'bg-blue' },
} as const

/** The class on one spectrum, frustrated to bored. Estimated from right and wrong answers, never from emotions. */
function Engagement({ report }: { report: Report }) {
  const still = useReducedMotion()
  const zones = report.engagement ?? []
  const total = zones.reduce((s, z) => s + z.students, 0)
  return (
    <Card className="justify-between gap-3 p-4">
      <div>
        <h2 className="font-medium text-sm text-text-secondary">How hard it likely felt</h2>
        <p className="text-muted-foreground text-xs">Estimated from right and wrong answers, not from emotions. Untuned.</p>
      </div>
      {total === 0 ? (
        <p className="text-muted-foreground text-sm">Hidden until each group is large enough to stay anonymous.</p>
      ) : (
        <>
          <div aria-hidden className="h-3 overflow-hidden rounded-full bg-muted">
            {/* Uncovered from left to right, in step with the rings beside it. */}
            <motion.div
              className="flex h-full gap-0.5 overflow-hidden rounded-full"
              initial={still ? false : { clipPath: 'inset(0 100% 0 0)' }}
              animate={{ clipPath: 'inset(0 0% 0 0)' }}
              transition={{ duration: 1.4, delay: 0.4, ease: [0.455, 0.03, 0.515, 0.955] }}
            >
              {zones.map((z) => z.students > 0 && <div key={z.zone} className={ZONES[z.zone].color} style={{ flexGrow: z.students, flexBasis: 0 }} />)}
            </motion.div>
          </div>
          <ul className="space-y-1">
            {zones.map((z) => (
              <li key={z.zone} className="flex items-center justify-between gap-2">
                <span className="tabular block font-semibold text-xl">{z.students}</span>
                <span className={cn('inline-flex items-center gap-1.5 text-muted-foreground text-xs')}>
                  <span aria-hidden className={cn('size-2 rounded-full', ZONES[z.zone].color)} />
                  {ZONES[z.zone].name}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  )
}

/** More of the class in little space: what follow-ups fixed, and each topic's first-try accuracy. */
function Figures({ report }: { report: Report }) {
  const after = report.questions.flatMap((q) => (q.afterWrong ? [q.afterWrong] : []))
  const wrong = after.reduce((n, a) => n + a.wrong, 0)
  const share = (key: 'resolved' | 'revealed') => (wrong ? after.reduce((n, a) => n + a[key] * a.wrong, 0) / wrong : null)
  const topics = report.topics.filter((t) => !t.hidden)
  const figures = [
    { label: 'Fixed in the follow-ups', value: pct(share('resolved')) },
    { label: 'Needed the answer after 3', value: pct(share('revealed')) },
    { label: 'Questions under 60% right', value: `${report.questions.filter((q) => q.correctRate !== null && q.correctRate < 0.6).length}` },
    { label: 'Foundational questions', value: `${report.questions.length}` },
  ]
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {figures.map((f) => (
          <Card key={f.label} className="gap-0.5 p-3">
            <dd className="tabular font-semibold text-2xl">{f.value}</dd>
            <dt className="text-muted-foreground text-xs">{f.label}</dt>
          </Card>
        ))}
      </dl>
      {topics.length > 0 && (
        <Card className="gap-2 p-4">
          <h2 className="font-medium text-sm text-text-secondary">First-try accuracy per topic</h2>
          <ul className="space-y-2">
            {topics.map((t) => (
              <li key={t.nodeId} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_3rem] items-center gap-3 text-sm">
                <span className="truncate">{t.title}</span>
                <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(t.firstTryCorrectRate ?? 0) * 100}%` }} />
                </span>
                <span className="tabular text-right font-medium">{pct(t.firstTryCorrectRate)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}

export function Overview({ report }: { report: Report }) {
  const p = report.participation
  const bands = { 'below 50%': ['stroke-red', 'bg-red'], '50–79%': ['stroke-yellow', 'bg-yellow'], '80% and above': ['stroke-green', 'bg-green'] } as const
  return (
    <div className="space-y-3">
    <div className="grid gap-3 md:grid-cols-3">
      <StatRing
        title="First-try accuracy"
        main={pct(report.firstTry.classAverage)}
        sub="before any follow-up"
        parts={report.firstTry.distribution.map((d) => ({ name: d.band, value: d.students, stroke: bands[d.band][0], dot: bands[d.band][1] }))}
      />
      <StatRing
        title="Finished preparing"
        delay={0.2}
        main={p.completed === null ? 'Hidden' : `${p.completed}`}
        sub={p.completed !== null && report.roster !== null ? `of ${report.roster} students` : 'students'}
        parts={
          p.completed !== null && p.started !== null && p.notStarted !== null
            ? [
                { name: 'Finished', value: p.completed, stroke: 'stroke-primary', dot: 'bg-primary' },
                { name: 'In progress', value: p.started, stroke: 'stroke-primary/40', dot: 'bg-primary/40' },
                { name: 'Not started', value: p.notStarted, stroke: 'stroke-input', dot: 'bg-input' },
              ]
            : []
        }
      />
      <Engagement report={report} />
    </div>
    <Figures report={report} />
    </div>
  )
}

function Correction({ q }: { q: QuestionStats }) {
  if (!q.topMisconception) return null
  return (
    <div className="space-y-1 rounded-lg bg-destructive/8 p-3 dark:bg-destructive/16">
      <p className="text-destructive-foreground text-xs">{pct(q.topMisconception.share)} of the class believe</p>
      <p className="text-base">
        <Inline>{q.topMisconception.belief}</Inline>
      </p>
      <p className="text-text-secondary text-xs">
        Your correction: <Inline>{q.topMisconception.correction}</Inline>
      </p>
    </div>
  )
}

/** Briefing: one calm page that reads like a note before class. What to fix, nothing else. */
export function Briefing({ report }: { report: Report }) {
  // Three different things to fix: a misconception behind two questions is listed once, at its hardest question.
  const top = hardestOf(report)
    .filter((q, i, all) => !q.topMisconception || all.findIndex((x) => x.topMisconception?.id === q.topMisconception?.id) === i)
    .slice(0, 3)
  return (
    <div className="space-y-12">
      <p className="text-3xl font-semibold">
        {report.participation.completed === null || report.roster === null ? 'Your class is preparing.' : `${report.participation.completed} of ${report.roster} students are prepared.`}{' '}
        <span className="text-muted-foreground">
          {report.firstTry.classAverage === null ? '' : `They got ${pct(report.firstTry.classAverage)} right on the first try.`}
        </span>
      </p>
      <section className="space-y-2">
        <h2 className="text-muted-foreground text-sm">Fix these in class</h2>
        {top.length === 0 && <p className="text-muted-foreground text-sm">Shown once at least 3 students have answered.</p>}
        <ol>
          {top.map((q, i) => (
            <li key={q.questionId} className="grid grid-cols-[2rem_1fr] gap-3 border-border border-t py-6">
              <span className="font-mono text-muted-foreground text-sm">{i + 1}</span>
              <div className="space-y-3">
                <p className="text-xl">
                  <Inline>{q.topMisconception?.belief ?? q.stem}</Inline>
                </p>
                <p className="text-muted-foreground text-sm">
                  {pct(q.correctRate)} got this right: <Inline>{q.stem}</Inline>
                </p>
                {q.topMisconception && (
                  <p className="text-base text-text-secondary">
                    <Inline>{q.topMisconception.correction}</Inline>
                  </p>
                )}
                <Suggest report={report} questionId={q.questionId} />
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

/** Focus: one question at a time, large, with arrows. Could be projected in the lecture: it names no student. */
export function Focus({ report }: { report: Report }) {
  const list = hardestOf(report)
  const [i, setI] = useState(0)
  const q = list[i]
  if (!q) return <p className="text-muted-foreground text-sm">Shown once at least 3 students have answered.</p>
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-1.5">
          {list.map((x, n) => (
            <button
              key={x.questionId}
              type="button"
              aria-label={`Question ${n + 1}`}
              aria-current={n === i}
              onClick={() => setI(n)}
              className={cn('h-1.5 w-8 cursor-pointer rounded-full transition-colors', n === i ? 'bg-primary' : 'bg-input')}
            />
          ))}
        </div>
        <div className="flex gap-1">
          <Button size="icon" variant="ghost" aria-label="Previous question" disabled={i === 0} onClick={() => setI(i - 1)}>
            <ChevronLeft aria-hidden />
          </Button>
          <Button size="icon" variant="ghost" aria-label="Next question" disabled={i === list.length - 1} onClick={() => setI(i + 1)}>
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </div>
      <Card key={q.questionId} className="gap-8 p-8">
        <p className="text-2xl leading-relaxed">
          <Inline>{q.stem}</Inline>
        </p>
        <p className="text-muted-foreground text-sm">
          <span className="mr-2 font-semibold text-5xl text-foreground">{pct(q.correctRate)}</span>
          right on the first try, {q.answered} students
        </p>
        <Answers q={q} />
        <Correction q={q} />
        <Suggest key={q.questionId} report={report} questionId={q.questionId} />
        <div className="flex items-center justify-between border-border border-t pt-4">
          <Button variant="secondary" size="md" disabled={i === 0} onClick={() => setI(i - 1)}>
            <ChevronLeft aria-hidden />
            Back
          </Button>
          <Button variant="secondary" size="md" disabled={i === list.length - 1} onClick={() => setI(i + 1)}>
            Next
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </Card>
    </div>
  )
}
