/** /student/course/:id : one course, its lectures and progress (the card the home page shows, on its own). */
import { useParams } from 'react-router'
import { CourseCard } from '../features/student/CourseCard'
import { PageBar } from '../features/student/PageBar'
import { useShell } from '../features/student/shell-context'

export function CoursePage() {
  const { id = '' } = useParams()
  const { courses, lecturesLoading, lecturesError } = useShell()
  const course = courses.find((c) => c.id === id)
  return (
    <div className="flex h-full flex-col">
      <PageBar title={course?.title ?? 'Course'} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-10 pb-8 pt-6">
          {course ? (
            <CourseCard course={course} />
          ) : lecturesError ? (
            <p role="alert" className="text-sm text-destructive-foreground">Could not load your courses: {lecturesError}</p>
          ) : lecturesLoading ? (
            <p role="status" className="text-sm text-muted-foreground">Loading…</p>
          ) : (
            <p className="text-sm text-muted-foreground">This course is not among yours.</p>
          )}
        </div>
      </div>
    </div>
  )
}
