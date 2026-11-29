/** /teacher : the professor's lessons, one box each, and a "New lesson" box at the top right. Each lesson has its own page. */
import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { DEMO_LECTURE_ID } from '@/features/teacher/professor/format'
import { listCoursesWithLectures } from '@/lib/api'
import { useAsync } from '@/lib/use-async'
import { useUser } from '@/lib/user-state'

export function ProfessorLessonsPage() {
  const { user } = useUser()
  const { data, error, loading } = useAsync(() => listCoursesWithLectures(), user?.id)
  // Only the demo lesson on this page (Bart's call for the demo); every lecture is still in /teacher/full.
  const lessons = (data ?? []).flatMap((c) => (c.lectures ?? []).map((l) => ({ ...l, course: c.title }))).filter((l) => l.id === DEMO_LECTURE_ID)
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-semibold text-2xl">Lessons</h1>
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
      {loading ? (
        <Skeleton className="mt-6 h-28 w-64" />
      ) : (
        <ul className="mt-6 flex flex-wrap items-stretch gap-3">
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
