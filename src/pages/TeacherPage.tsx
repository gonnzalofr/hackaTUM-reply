/** /teacher : the upload, roadmap draft and approval controls are placeholders until the teacher platform is built; the Socratic report is live. */
import { SocraticReport } from '../features/teacher/SocraticReport'
import { listCoursesWithLectures } from '../lib/api'
import { useAsync } from '../lib/use-async'
import { useUser } from '../lib/user-state'

const Placeholder = ({ title, children, action, readOnly }: { title: string; children: string; action: string; readOnly: boolean }) => (
  <section className="rounded-xl border border-dashed border-line-strong bg-card p-4">
    <h2 className="font-semibold">{title}</h2>
    <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    <button type="button" disabled className="mt-3 rounded-md border border-line-strong px-3 py-1.5 text-sm text-text-quaternary">
      {action}
    </button>
    {readOnly && <p className="mt-2 text-xs text-muted-foreground">Read-only in the public demo.</p>}
  </section>
)

export function TeacherPage() {
  const { user, demo } = useUser()
  const readOnly = demo?.tier === 'demo' // the presenter tier may edit
  const { data } = useAsync(() => listCoursesWithLectures(), user?.id)
  const lectures = (data ?? []).flatMap((c) => c.lectures ?? [])
  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Teacher</h1>
      {readOnly && (
        <p role="note" className="rounded-md border border-border bg-surface-2 p-3 text-sm text-text-secondary">
          Teacher editing is read-only in the public demo: you can look around, but uploading, drafting and publishing are off.
        </p>
      )}
      {data?.map((c) => (
        <p key={c.id} className="text-sm text-muted-foreground">
          {c.title}: {(c.lectures ?? []).length} lecture(s)
        </p>
      ))}
      {lectures.map((l) => (
        <SocraticReport key={l.id} lectureId={l.id} />
      ))}
      <Placeholder title="Lecture material" action="Upload slides or a past exam" readOnly={readOnly}>
        Upload the lecture's slides, textbook pages and past exams. Not wired yet.
      </Placeholder>
      <Placeholder title="Roadmap" action="Draft with the assistant" readOnly={readOnly}>
        The assistant drafts a short roadmap; you edit it and mark the key concepts. Not wired yet.
      </Placeholder>
      <Placeholder title="Approve" action="Approve and publish" readOnly={readOnly}>
        Students see the roadmap only after you approve it. Not wired yet.
      </Placeholder>
    </main>
  )
}
