/** /teacher/new : the lesson plan in steps. There is no "create lecture" route yet, so it drafts on the first lecture that is not the demo one, and says so. */
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { LessonSteps } from '@/features/teacher/professor/create'
import { DEMO_LECTURE_ID } from '@/features/teacher/professor/format'
import { listCoursesWithLectures } from '@/lib/api'
import { useAsync } from '@/lib/use-async'
import { useUser } from '@/lib/user-state'

export function ProfessorNewLessonPage() {
  const { user, demo } = useUser()
  const { data } = useAsync(() => listCoursesWithLectures(), user?.id)
  const lecture = (data ?? []).flatMap((c) => c.lectures ?? []).find((l) => l.id !== DEMO_LECTURE_ID)
  const readOnly = demo?.tier === 'demo' // the presenter tier may edit
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <Link to="/teacher" className="inline-flex items-center gap-1.5 text-muted-foreground text-sm transition-colors hover:text-foreground">
        <ArrowLeft aria-hidden className="size-3.5" />
        Lessons
      </Link>
      <header>
        <h1 className="font-semibold text-2xl">New lesson</h1>
        <p className="text-muted-foreground text-sm">
          {lecture ? `Drafting on "${lecture.title}".` : ''} {readOnly ? 'Read-only in the public demo.' : ''}{' '}
          <Link to="/teacher/full" className="text-link hover:underline">
            Edit questions in the full editor
          </Link>
        </p>
      </header>
      {lecture && <LessonSteps lectureId={lecture.id} readOnly={readOnly} />}
    </main>
  )
}
