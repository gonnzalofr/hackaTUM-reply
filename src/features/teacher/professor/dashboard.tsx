/**
 * The professor's dashboard panels, after the student dashboard: next lecture, deadlines and a to-do list.
 * Suggested to-dos come from the class-level report; the professor's own are kept in this browser only.
 */
import { useState, type ReactNode } from 'react'
import { Clock, Plus, X } from 'lucide-react'
import { Link } from 'react-router'
import type { SocraticReport as Report } from '@shared/modes/socratic'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { apiFetch } from '@/lib/api'
import { useAsync } from '@/lib/use-async'
import { hardestOf, pct } from './format'
import { Inline } from './shared'

export interface Lesson {
  id: string
  title: string
  course: string
  scheduledAt: string | null
}

const lessonHref = (id: string, tab?: string) => `/teacher/lesson/${encodeURIComponent(id)}${tab ? `?tab=${tab}` : ''}`

export function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <Card className="gap-2 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold text-sm">{title}</h2>
        {note && <span className="text-muted-foreground text-xs">{note}</span>}
      </div>
      {children}
    </Card>
  )
}

/** The next-lecture card and the to-do list share one load of this report. */
function Prepare({ lesson, children }: { lesson: Lesson; children: ReactNode }) {
  const report = useAsync((signal) => apiFetch<Report>(`/lectures/${encodeURIComponent(lesson.id)}/socratic-report`, { signal }), lesson.id).data
  return (
    <div className="mt-5 grid items-start gap-3 lg:grid-cols-12">
      <div className="self-stretch lg:col-span-7">
        <NextLecture lesson={lesson} report={report} />
      </div>
      <div className="flex flex-col gap-3 lg:col-span-5">
        <Todos lesson={lesson} report={report} />
        {children}
      </div>
    </div>
  )
}

export { Prepare }

function NextLecture({ lesson, report }: { lesson: Lesson; report: Report | null }) {
  const hardest = report ? hardestOf(report)[0] : undefined
  const done = report?.participation.completed
  return (
    <Card className="h-full gap-4 p-5">
      <div>
        <p className="text-muted-foreground text-sm">Your lecture</p>
        <h2 className="mt-1 font-semibold text-2xl">{lesson.title}</h2>
        <p className="text-muted-foreground text-sm">{lesson.course}</p>
      </div>
      {report && (
        <>
          {report.cohort === 'simulated' && <p className="text-warning-foreground text-xs">Numbers from a simulated demo class, not real students.</p>}
          <dl className="grid grid-cols-2 gap-3">
            <div>
              <dd className="tabular font-semibold text-3xl">{done === null || done === undefined ? 'Hidden' : `${done}/${report.roster}`}</dd>
              <dt className="text-muted-foreground text-xs">finished preparing</dt>
            </div>
            <div>
              <dd className="tabular font-semibold text-3xl">{pct(report.firstTry.classAverage)}</dd>
              <dt className="text-muted-foreground text-xs">right on the first try</dt>
            </div>
          </dl>
          {hardest?.topMisconception && (
            <p className="text-sm text-text-secondary">
              Most to fix: <Inline>{hardest.topMisconception.belief}</Inline>
            </p>
          )}
        </>
      )}
      <div className="mt-auto flex gap-2">
        <Button variant="primary" size="md" render={<Link to={lessonHref(lesson.id)} />}>
          Open the report
        </Button>
        <Button variant="ghost" size="md" render={<Link to={lessonHref(lesson.id, 'briefing')} />}>
          Briefing
        </Button>
      </div>
    </Card>
  )
}

export function Deadlines({ lessons, now }: { lessons: Lesson[]; now: number }) {
  const upcoming = lessons
    .filter((l) => l.scheduledAt !== null && Date.parse(l.scheduledAt) >= now)
    .sort((a, b) => Date.parse(a.scheduledAt!) - Date.parse(b.scheduledAt!))
    .slice(0, 3)
  return (
    <Panel title="Deadlines" note="the lecture date">
      {upcoming.length === 0 && <p className="text-muted-foreground text-sm">No lecture is coming up.</p>}
      <ul className="divide-y divide-border">
        {upcoming.map((l) => (
          <li key={l.id} className="flex items-center gap-3 py-2">
            <Clock aria-hidden className="size-3.5 shrink-0 text-yellow" />
            <Link to={lessonHref(l.id)} className="min-w-0 flex-1 truncate font-medium text-sm hover:underline">
              {l.title}
            </Link>
            <span className="shrink-0 text-muted-foreground text-xs">
              {new Date(l.scheduledAt!).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

interface Todo {
  id: string
  text: string
  done: boolean
}
const KEY = 'vitruvian:professor-todos'
function load(): Todo[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(value) ? (value as Todo[]) : []
  } catch {
    return []
  }
}

function Todos({ lesson, report }: { lesson: Lesson; report: Report | null }) {
  const [own, setOwn] = useState<Todo[]>(load)
  const [text, setText] = useState('')
  const save = (next: Todo[]) => {
    setOwn(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // private window: the list lasts until the page is closed
    }
  }
  const hardest = report ? hardestOf(report)[0] : undefined
  const notStarted = report?.participation.notStarted ?? 0
  const suggested = [
    hardest && { id: 'fix', text: `Fix in class: the question ${pct(hardest.correctRate)} got right`, to: lessonHref(lesson.id, 'focus') },
    notStarted > 0 && { id: 'remind', text: `Remind the ${notStarted} students who have not started`, to: lessonHref(lesson.id) },
    { id: 'check', text: 'Review the lesson plan questions', to: '/teacher/new' },
  ].filter((x): x is { id: string; text: string; to: string } => Boolean(x))
  return (
    <Panel title="To do" note={`${suggested.length + own.filter((t) => !t.done).length} open`}>
      <ul className="divide-y divide-border">
        {suggested.map((s) => (
          <li key={s.id}>
            <Link to={s.to} className="flex items-center gap-2.5 py-2 text-sm hover:underline">
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-yellow" />
              {s.text}
            </Link>
          </li>
        ))}
        {own.map((t) => (
          <li key={t.id} className="flex items-center gap-2.5 py-2 text-sm">
            <input type="checkbox" aria-label={t.text} checked={t.done} onChange={() => save(own.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))} />
            <span className={t.done ? 'min-w-0 flex-1 text-muted-foreground line-through' : 'min-w-0 flex-1'}>{t.text}</span>
            <Button size="icon-sm" variant="ghost" aria-label={`Remove ${t.text}`} onClick={() => save(own.filter((x) => x.id !== t.id))}>
              <X aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          save([...own, { id: `${Date.now()}`, text: text.trim(), done: false }])
          setText('')
        }}
      >
        <Input aria-label="New to-do" placeholder="Add a to-do" value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" size="md" aria-label="Add">
          <Plus aria-hidden />
        </Button>
      </form>
    </Panel>
  )
}
