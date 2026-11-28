/** /teacher : the upload, roadmap draft and approval controls are placeholders until the teacher platform is built; the Socratic report is live. */
import { SocraticReport } from '../features/teacher/SocraticReport'
import { listCoursesWithLectures } from '../lib/api'
import { useAsync } from '../lib/use-async'
import { useUser } from '../lib/user-state'

const Placeholder = ({ title, children, action }: { title: string; children: string; action: string }) => (
  <section className="rounded-xl border border-dashed border-line-strong bg-card p-4">
    <h2 className="font-semibold">{title}</h2>
    <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    <button type="button" disabled className="mt-3 rounded-md border border-line-strong px-3 py-1.5 text-sm text-text-quaternary">
      {action}
    </button>
  </section>
)

export function TeacherPage() {
  const { user } = useUser()
  const { data } = useAsync(() => listCoursesWithLectures(), user?.id)
  const lectures = (data ?? []).flatMap((c) => c.lectures ?? [])
  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Teacher</h1>
      {data?.map((c) => (
        <p key={c.id} className="text-sm text-muted-foreground">
          {c.title}: {(c.lectures ?? []).length} lecture(s)
        </p>
      ))}
      {lectures.map((l) => (
        <SocraticReport key={l.id} lectureId={l.id} />
      ))}
      <Placeholder title="Lecture material" action="Upload slides or a past exam">
        Upload the lecture's slides, textbook pages and past exams. Not wired yet.
      </Placeholder>
      <Placeholder title="Roadmap" action="Draft with the assistant">
        The assistant drafts a short roadmap; you edit it and mark the key concepts. Not wired yet.
      </Placeholder>
      <Placeholder title="Approve" action="Approve and publish">
        Students see the roadmap only after you approve it. Not wired yet.
      </Placeholder>
    </main>
  )
}
