/** /student/lecture/:id : opens (or resumes) the student's session for the lecture and shows the session screen. */
import { useParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { SessionView } from '../features/session/SessionView'
import { useShell } from '../features/student/shell-context'
import { openSession } from '../lib/api'
import { useAsync } from '../lib/use-async'
import { useUser } from '../lib/user-state'

export function LecturePage() {
  const { id = '' } = useParams()
  const { user } = useUser()
  const { lectures } = useShell()
  const { data, error, loading } = useAsync((signal) => openSession(id, undefined, signal), `${user?.id}:${id}`)
  const lecture = lectures.find((l) => l.id === id)
  const title = lecture?.title ?? 'Lecture'
  // The lecture's own goal when the teacher set one (meta.goal); otherwise NotStarted builds one from the key concepts.
  const metaGoal = (lecture as { meta?: Record<string, unknown> } | undefined)?.meta?.goal
  const goal = typeof metaGoal === 'string' && metaGoal.trim() ? metaGoal : null
  if (loading) return <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Opening your session…</div>
  if (error)
    return (
      <div role="alert" className="flex h-full items-center justify-center gap-3 text-sm text-destructive-foreground">
        Could not open the session: {error}
        <Button size="sm" onClick={() => window.location.reload()}>
          Retry
        </Button>
      </div>
    )
  // Keyed by session id, so roadmap updates and focus never leak across personas or lectures.
  return data ? <SessionView key={data.session.id} data={data} lectureTitle={title} lectureGoal={goal} /> : null
}
