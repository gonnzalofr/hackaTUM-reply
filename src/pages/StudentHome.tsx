/** /student : the student's lectures, one card each with its deadline and readiness. */
import { Clock } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { ProgressPie } from '@/components/ui/status-icon'
import { getLectureRoadmap, type ApiLecture } from '../lib/api'
import { badgeKey } from '../lib/badge-key'
import { readyCount } from '../features/student/roadmap-utils'
import { useShell } from '../features/student/shell-context'
import { useAsync } from '../lib/use-async'
import { useUser } from '../lib/user-state'

function hoursUntil(iso: string | null): number | null {
  if (!iso) return null
  const t = Date.parse(iso)
  return Number.isNaN(t) ? null : Math.ceil((t - Date.now()) / 3_600_000)
}

/** "Lecture in N h" before the lecture, "Held today" / "Held N days ago" after it. */
function whenLabel(hours: number): string {
  if (hours >= 0) return `Lecture in ${hours} h`
  const days = Math.floor(-hours / 24)
  return days === 0 ? 'Held today' : `Held ${days} ${days === 1 ? 'day' : 'days'} ago`
}

/** "Lecture in N h" and "x/y ready" (best effort; hidden when the roadmap is unavailable). */
function LectureChips({ lecture }: { lecture: ApiLecture }) {
  const { user } = useUser()
  // The readiness is per student: the key includes the user, or a persona switch would show the previous student's badge.
  const { data } = useAsync((signal) => getLectureRoadmap(lecture.id, signal), badgeKey(user?.id, lecture.id))
  const h = hoursUntil(lecture.scheduledAt)
  const { done, total } = readyCount(data)
  return (
    <div className="flex flex-wrap gap-1.5">
      {h !== null && <Chip icon={<Clock className="text-yellow" />}>{whenLabel(h)}</Chip>}
      {data && <Chip icon={<ProgressPie value={total ? done / total : 0} className="text-state-introduced" />}>{done}/{total} ready</Chip>}
    </div>
  )
}

export function StudentHome() {
  const { user } = useUser()
  const { lectures, lecturesLoading, lecturesError } = useShell()
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-8 py-14">
        <h1 className="pl-8 text-3xl font-semibold text-foreground md:pl-0">{user ? `Hi ${user.name.split(' ')[0]}` : 'Your lectures'}</h1>
        <p className="mt-1 text-base text-muted-foreground">Pick a lecture to prepare for it, then practise on past exams.</p>
        {lecturesError ? (
          <p role="alert" className="mt-6 text-sm text-destructive-foreground">Could not load your lectures: {lecturesError}</p>
        ) : lecturesLoading && lectures.length === 0 ? (
          <p role="status" className="mt-6 text-sm text-muted-foreground">Loading your lectures…</p>
        ) : (
          lectures.length === 0 && <p className="mt-6 text-sm text-muted-foreground">No lectures yet.</p>
        )}
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {lectures.map((l) => (
            <Card key={l.id} interactive className="p-3 pl-3.5" render={<Link to={`/student/lecture/${encodeURIComponent(l.id)}`} />}>
              <p className="text-xs text-muted-foreground">Lecture {l.orderIndex}</p>
              <p className="mt-1.5 text-sm font-medium text-foreground">{l.title}</p>
              <div className="mt-3">
                <LectureChips lecture={l} />
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  )
}
