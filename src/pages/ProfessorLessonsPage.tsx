/** /teacher : the professor's dashboard (after the student one): the lecture, deadlines, to-dos, then the lessons. */
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Deadlines, Prepare } from '@/features/teacher/professor/dashboard'
import { DEMO_LECTURE_ID } from '@/features/teacher/professor/format'
import { listCoursesWithLectures } from '@/lib/api'
import { useAsync } from '@/lib/use-async'
import { useUser } from '@/lib/user-state'

export function ProfessorLessonsPage() {
  const { user } = useUser()
  const { data, error, loading } = useAsync(() => listCoursesWithLectures(), user?.id)
  // Only the pre-calculus course on this page (Bart's call for the demo); every lecture is still in /teacher/full.
  const lessons = (data ?? []).flatMap((c) => (c.lectures ?? []).map((l) => ({ ...l, course: c.title }))).filter((l) => l.id === DEMO_LECTURE_ID || l.id === 'lecture-precalc-2')
  const [now] = useState(() => Date.now())
  const every = (data ?? []).flatMap((c) => (c.lectures ?? []).map((l) => ({ id: l.id, title: l.title, course: c.title, scheduledAt: l.scheduledAt })))
  const main = every.find((l) => l.id === 'lecture-precalc-1')
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-semibold text-2xl">{user ? `Hi ${user.name}` : 'Lessons'}</h1>
        <Card interactive className="h-10 shrink-0 flex-row items-center gap-2 px-4 font-medium text-sm" render={<Link to="/teacher/new" />}>
          <Plus aria-hidden className="size-4" />
          New lesson
        </Card>
      </div>
      {error && (
        <p role="alert" className="mt-4 text-destructive-foreground text-sm">
          Could not load your lessons: {error}
        </p>
      )}
      {main && (
        <Prepare lesson={main}>
          <Deadlines lessons={every} now={now} />
        </Prepare>
      )}
      <h2 className="mt-6 font-semibold text-base">Your lessons</h2>
      {loading ? (
        <Skeleton className="mt-6 h-28 w-64" />
      ) : (
        <ul className="mt-2 flex flex-wrap items-stretch gap-3">
          {lessons.map((l) => (
            <li key={l.id} className="w-full sm:w-72">
              <Card interactive className="h-full min-h-28 justify-between gap-4 p-4" render={<Link to={`/teacher/lesson/${encodeURIComponent(l.id)}`} />}>
                <span className="font-semibold text-base">{l.title}</span>
                <span className="text-muted-foreground text-xs">{l.course}</span>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
