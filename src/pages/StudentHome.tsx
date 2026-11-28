import { Link } from 'react-router'
import { getLectureRoadmap, listCoursesWithLectures, type ApiLecture } from '../lib/api'
import { badgeKey } from '../lib/badge-key'
import { useAsync } from '../lib/use-async'
import { useUser } from '../lib/user-state'

function hoursUntil(iso: string | null): number | null {
  if (!iso) return null
  const t = Date.parse(iso)
  return Number.isNaN(t) ? null : Math.max(0, Math.ceil((t - Date.now()) / 3_600_000))
}

/** "Lecture in N h · x/y ready": N from the schedule, x/y = nodes consolidated (best effort; hidden when the roadmap is unavailable). */
function LectureBadge({ lecture }: { lecture: ApiLecture }) {
  const { user } = useUser()
  // The readiness is per student: the key includes the user, or a persona switch would show the previous student's badge.
  const { data } = useAsync((signal) => getLectureRoadmap(lecture.id, signal), badgeKey(user?.id, lecture.id))
  const h = hoursUntil(lecture.scheduledAt)
  const ready = data ? `${data.nodes.filter((n) => n.state === 'consolidated').length}/${data.nodes.length} ready` : null
  const parts = [h === null ? null : `Lecture in ${h} h`, ready].filter(Boolean)
  if (parts.length === 0) return null
  return <span className="rounded-full bg-yellow/15 px-2.5 py-1 text-xs font-medium text-warning-foreground">{parts.join(' · ')}</span>
}

export function StudentHome() {
  const { user } = useUser()
  const { data, error, loading } = useAsync(() => listCoursesWithLectures(), user?.id)
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">{user ? `Hi ${user.name.split(' ')[0]}` : 'Your lectures'}</h1>
      {loading && <p className="mt-4 text-sm text-muted-foreground">Loading…</p>}
      {error && (
        <p role="alert" className="mt-4 rounded-md border border-red/30 bg-red/10 p-3 text-sm text-destructive-foreground">
          Could not load your courses: {error}
        </p>
      )}
      {data?.length === 0 && <p className="mt-4 text-sm text-muted-foreground">No courses yet.</p>}
      {data?.map((c) => (
        <section key={c.id} className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{c.title}</h2>
          <ul className="mt-2 space-y-2">
            {(c.lectures ?? []).map((l) => (
              <li key={l.id}>
                <Link to={`/student/lecture/${encodeURIComponent(l.id)}`} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-4 hover:border-foreground">
                  <span className="font-medium">{l.title}</span>
                  <LectureBadge lecture={l} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  )
}
