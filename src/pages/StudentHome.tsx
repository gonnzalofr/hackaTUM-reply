/** /student : the dashboard. The next lecture as a hero, its deadlines and to-dos, then this quartile's courses. */
import { ChevronRight, Clock } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { NodeState } from '@shared/core'
import type { EffectiveRoadmap } from '@shared/roadmap'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Chip, Tag } from '@/components/ui/chip'
import { StatusIcon } from '@/components/ui/status-icon'
import { cn } from '@/lib/utils'
import { CourseCard } from '../features/student/CourseCard'
import { deriveTodos, formatDay, homeSummary, inLabel, lectureHref, nextLecture, shortCourseName, splitCourses, type TodoSource } from '../features/student/courses'
import { ReadyPie } from '../features/student/ReadyPie'
import { PageBar } from '../features/student/PageBar'
import { orderNodes, readyCount } from '../features/student/roadmap-utils'
import { useShell } from '../features/student/shell-context'
import { useUser } from '../lib/user-state'

const STATE_WORD: Record<NodeState, string> = { consolidated: 'Consolidated', introduced: 'Introduced', struggling: 'Struggling', upcoming: 'Upcoming' }
const SHOWN_CONCEPTS = 6
const SHOWN_ROWS = 2

export function StudentHome() {
  const { user } = useUser()
  const { courses, roadmaps, now, lecturesLoading, lecturesError } = useShell()
  const { active, earlier } = useMemo(() => splitCourses(courses, now), [courses, now])
  const next = useMemo(() => nextLecture(active, now), [active, now])
  const upcoming = useMemo(
    () =>
      active
        .flatMap((course) => (course.lectures ?? []).map((lecture) => ({ course, lecture })))
        .filter(({ lecture }) => lecture.scheduledAt !== null && Date.parse(lecture.scheduledAt) >= now)
        .sort((a, b) => Date.parse(a.lecture.scheduledAt!) - Date.parse(b.lecture.scheduledAt!)),
    [active, now],
  )
  const todos = useMemo(() => deriveTodos(upcoming.map<TodoSource>(({ course, lecture }) => ({ course, lecture, roadmap: roadmaps[lecture.id] })), now), [upcoming, roadmaps, now])
  const lectureCount = active.reduce((n, c) => n + (c.lectures?.length ?? 0), 0)
  const [earlierOpen, setEarlierOpen] = useState(false)

  return (
    <div className="flex h-full flex-col">
      <PageBar title="Home" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-10 pb-4 pt-5">
          <h1 className="text-2xl font-semibold text-foreground">{user ? `Hi ${user.name.split(' ')[0]}` : 'Your lectures'}</h1>
          {lecturesError ? (
            <p role="alert" className="mt-3 text-sm text-destructive-foreground">Could not load your courses: {lecturesError}</p>
          ) : lecturesLoading && courses.length === 0 ? (
            <p role="status" className="mt-3 text-sm text-muted-foreground">Loading your courses…</p>
          ) : courses.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No courses yet.</p>
          ) : (
            <>
              <p className="mt-1 text-base text-muted-foreground">{homeSummary(active, now)}</p>
              <div className="mt-4 grid items-stretch gap-3 lg:grid-cols-12">
                <div className="lg:col-span-8">{next ? <NextLectureHero course={next.course} lecture={next.lecture} roadmap={roadmaps[next.lecture.id]} /> : <NoNextLecture />}</div>
                <div className="flex flex-col gap-3 lg:col-span-4">
                  <Deadlines items={upcoming} />
                  <Todos todos={todos} />
                </div>
              </div>
              <div className="mb-2 mt-5 flex items-baseline justify-between gap-3">
                <h2 className="text-base font-semibold text-foreground">Your courses</h2>
                <span className="text-xs text-muted-foreground">
                  This quartile · {active.length} {active.length === 1 ? 'course' : 'courses'} · {lectureCount} {lectureCount === 1 ? 'lecture' : 'lectures'}
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {active.map((c) => (
                  <CourseCard key={c.id} course={c} />
                ))}
              </div>
              {earlier.length > 0 && (
                <div className="mt-3">
                  <button
                    type="button"
                    aria-expanded={earlierOpen}
                    onClick={() => setEarlierOpen((o) => !o)}
                    className="flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-card bg-surface-2 px-4 text-left text-sm font-medium text-text-secondary surface-ring outline-none transition-colors hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <ChevronRight className={cn('size-3.5 text-muted-foreground transition-transform duration-160', earlierOpen && 'rotate-90')} />
                    <span className="text-foreground">Earlier courses</span>
                    <span className="truncate text-xs font-normal text-muted-foreground">
                      {earlier.map((c) => shortCourseName(c.title)).join(', ')} · {earlier.reduce((n, c) => n + (c.lectures?.length ?? 0), 0)} lectures
                    </span>
                  </button>
                  {earlierOpen && (
                    <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {earlier.map((c) => (
                        <CourseCard key={c.id} course={c} />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function NoNextLecture() {
  return (
    <Card className="h-full justify-center p-5">
      <p className="text-sm text-muted-foreground">Nothing to prepare for: no lecture is coming up.</p>
    </Card>
  )
}

function NextLectureHero({ course, lecture, roadmap }: { course: { title: string }; lecture: { id: string; title: string; orderIndex: number; scheduledAt: string | null }; roadmap: EffectiveRoadmap | undefined }) {
  const { now } = useShell()
  const concepts = roadmap ? orderNodes(roadmap).filter((n) => n.origin === 'base') : []
  const { done, total } = readyCount(roadmap ?? null)
  const started = concepts.some((n) => n.state !== 'upcoming')
  const when = inLabel(lecture.scheduledAt, now)
  const day = formatDay(lecture.scheduledAt)
  return (
    <Card className="h-full p-5">
      <p className="text-sm text-muted-foreground">Next lecture</p>
      <h2 className="mt-1.5 text-2xl font-semibold text-foreground">{lecture.title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {course.title} · Lecture {lecture.orderIndex}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {(when || day) && <Chip icon={<Clock className="text-yellow" />}>{[when, day].filter(Boolean).join(' · ')}</Chip>}
        {roadmap && <Chip icon={<ReadyPie done={done} total={total} />}>{done} of {total} ready</Chip>}
      </div>
      {concepts.length > 0 && (
        <ul className="mt-4 flex flex-col">
          {concepts.slice(0, SHOWN_CONCEPTS).map((n) => (
            <li key={n.id} className="flex h-9 items-center gap-2.5 text-sm">
              <StatusIcon state={n.state} />
              <span className="min-w-0 flex-1 truncate text-foreground">{n.title}</span>
              {n.isKey && <Tag>Key</Tag>}
              <span className="w-24 text-right text-muted-foreground">{STATE_WORD[n.state]}</span>
            </li>
          ))}
          {concepts.length > SHOWN_CONCEPTS && <li className="pt-1 text-xs text-muted-foreground">+ {concepts.length - SHOWN_CONCEPTS} more concepts</li>}
        </ul>
      )}
      <div className="mt-auto flex items-center gap-2 pt-5">
        <Button variant="primary" size="md" render={<Link to={lectureHref(lecture.id)} />}>
          {started ? 'Continue preparing' : 'Start preparing'}
        </Button>
        <Button variant="ghost" size="md" render={<Link to={lectureHref(lecture.id)} />}>
          Open the roadmap
        </Button>
      </div>
    </Card>
  )
}

function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <Card className="gap-1 p-4">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </div>
      {children}
    </Card>
  )
}

function Deadlines({ items }: { items: { course: { title: string }; lecture: { id: string; title: string; orderIndex: number; scheduledAt: string | null } }[] }) {
  const { now } = useShell()
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, SHOWN_ROWS)
  return (
    <Panel title="Deadlines" note="the lecture date">
      {items.length === 0 && <p className="py-1 text-sm text-muted-foreground">No lecture is coming up.</p>}
      <ul className="flex flex-col divide-y divide-border">
        {shown.map(({ course, lecture }) => {
          const d = new Date(lecture.scheduledAt!)
          return (
            <li key={lecture.id}>
              <Link to={lectureHref(lecture.id)} className="flex items-center gap-3 rounded-md py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="w-12 shrink-0 text-center text-xs leading-tight text-muted-foreground">
                  {d.toLocaleDateString('en-GB', { weekday: 'short' })}
                  <span className="block text-sm font-medium text-foreground">{d.toLocaleDateString('en-GB', { day: 'numeric' })} {d.toLocaleDateString('en-GB', { month: 'short' })}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{lecture.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{shortCourseName(course.title)} · L{lecture.orderIndex}</span>
                </span>
                <Chip icon={<Clock className="text-yellow" />}>{inLabel(lecture.scheduledAt, now)}</Chip>
              </Link>
            </li>
          )
        })}
      </ul>
      <MoreToggle count={items.length} all={all} onToggle={() => setAll((a) => !a)} />
    </Panel>
  )
}

function Todos({ todos }: { todos: ReturnType<typeof deriveTodos> }) {
  const [all, setAll] = useState(false)
  const shown = all ? todos : todos.slice(0, SHOWN_ROWS)
  return (
    <Panel title="To do" note={todos.length > 0 ? `${todos.length} open` : undefined}>
      {todos.length === 0 && <p className="py-1 text-sm text-muted-foreground">Nothing left to prepare.</p>}
      <ul className="flex flex-col divide-y divide-border">
        {shown.map((t) => (
          <li key={t.id}>
            <Link to={lectureHref(t.lectureId)} className="flex items-start gap-2.5 rounded-md py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <StatusIcon state={t.state} className="mt-0.5" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">{t.title}</span>
                <span className="block text-xs text-muted-foreground">{t.detail}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <MoreToggle count={todos.length} all={all} onToggle={() => setAll((a) => !a)} />
    </Panel>
  )
}

function MoreToggle({ count, all, onToggle }: { count: number; all: boolean; onToggle: () => void }) {
  if (count <= SHOWN_ROWS) return null
  return (
    <button type="button" onClick={onToggle} aria-expanded={all} className="mt-1 w-fit cursor-pointer rounded-md py-1 text-xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
      {all ? 'Show fewer' : `+ ${count - SHOWN_ROWS} more`}
    </button>
  )
}
