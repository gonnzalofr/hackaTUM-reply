import { Link, useNavigate } from 'react-router'
import { useUser } from '../lib/user-state'

/** Demo entry: no credentials, one button per role (picks that role's first persona). */
export function EntryPage() {
  const { users, status, setUserId, reload } = useUser()
  const navigate = useNavigate()
  const enter = (role: 'teacher' | 'student') => {
    const u = users.find((x) => x.role === role)
    if (!u) return // the persona list has not loaded: nothing to act as yet
    setUserId(u.id)
    navigate(role === 'teacher' ? '/teacher' : '/student')
  }
  const ready = status === 'ready'
  return (
    <main className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-4xl font-bold tracking-tight">Vitruvian</h1>
      <p className="mt-3 text-muted-foreground">Arrive at the lecture prepared and understanding the ideas.</p>
      <div className="mt-10 grid gap-3 sm:grid-cols-2">
        <button type="button" disabled={!ready} onClick={() => enter('teacher')} className="disabled:opacity-50 rounded-xl border border-line-strong bg-card p-6 text-left hover:border-foreground">
          <span className="block text-lg font-semibold">I'm a teacher</span>
          <span className="mt-1 block text-sm text-muted-foreground">Upload material, agree the roadmap, see readiness.</span>
        </button>
        <button type="button" disabled={!ready} onClick={() => enter('student')} className="disabled:opacity-50 rounded-xl border border-line-strong bg-card p-6 text-left hover:border-foreground">
          <span className="block text-lg font-semibold">I'm a student</span>
          <span className="mt-1 block text-sm text-muted-foreground">Prepare for the next lecture, then practise.</span>
        </button>
      </div>
      {status === 'error' && (
        <p role="alert" className="mt-6 text-sm text-destructive-foreground">
          The server did not answer.{' '}
          <button type="button" onClick={reload} className="underline">
            Try again
          </button>
        </p>
      )}
      <Link to="/visuals" className="mt-8 inline-block text-sm text-muted-foreground underline">
        Browse the visual library
      </Link>
    </main>
  )
}
