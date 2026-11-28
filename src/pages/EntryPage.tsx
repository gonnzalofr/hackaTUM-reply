import { useNavigate } from 'react-router'
import { useUser } from '../lib/user-state'

/** Demo entry: no credentials, one button per role (picks that role's first persona). */
export function EntryPage() {
  const { users, setUserId } = useUser()
  const navigate = useNavigate()
  const enter = (role: 'teacher' | 'student') => {
    const u = users.find((x) => x.role === role)
    if (u) setUserId(u.id)
    navigate(role === 'teacher' ? '/teacher' : '/student')
  }
  return (
    <main className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-4xl font-bold tracking-tight">Vitruvian</h1>
      <p className="mt-3 text-muted-foreground">Arrive at the lecture prepared and understanding the ideas.</p>
      <div className="mt-10 grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={() => enter('teacher')} className="rounded-xl border border-line-strong bg-card p-6 text-left hover:border-foreground">
          <span className="block text-lg font-semibold">I'm a teacher</span>
          <span className="mt-1 block text-sm text-muted-foreground">Upload material, agree the roadmap, see readiness.</span>
        </button>
        <button type="button" onClick={() => enter('student')} className="rounded-xl border border-line-strong bg-card p-6 text-left hover:border-foreground">
          <span className="block text-lg font-semibold">I'm a student</span>
          <span className="mt-1 block text-sm text-muted-foreground">Prepare for the next lecture, then practise.</span>
        </button>
      </div>
      <a href="/visuals" className="mt-8 inline-block text-sm text-muted-foreground underline">
        Browse the visual library
      </a>
    </main>
  )
}
