/** Top bar: brand link and the one-click persona switcher (no login in the demo). */
import { Link, useNavigate } from 'react-router'
import { useUser } from '../lib/user-state'

export function TopBar() {
  const { user, users, setUserId } = useUser()
  const navigate = useNavigate()
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5">
        <Link to="/" className="text-lg font-bold tracking-tight">
          Vitruvian
        </Link>
        <nav aria-label="Persona" className="flex items-center gap-1 text-sm">
          <span className="mr-1 hidden text-xs text-slate-500 sm:inline">Acting as</span>
          {users.map((u) => (
            <button
              key={u.id}
              type="button"
              aria-pressed={user?.id === u.id}
              onClick={() => {
                setUserId(u.id)
                navigate(u.role === 'teacher' ? '/teacher' : '/student')
              }}
              className={`rounded-md px-2.5 py-1 font-medium ${user?.id === u.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {u.name}
            </button>
          ))}
        </nav>
      </div>
    </header>
  )
}
