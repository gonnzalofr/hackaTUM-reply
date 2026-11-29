/** Top bar: brand link, the one-click persona switcher (no login in the demo) and, in the public demo, the sandbox pill and Reset. */
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { describeEnterError } from '../lib/demo-access'
import { useUser } from '../lib/user-state'

export function TopBar() {
  const { user, users, demo, setUserId, reset } = useUser()
  const navigate = useNavigate()
  const [resetting, setResetting] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)
  const doReset = async () => {
    if (resetting || !window.confirm('Reset the demo? Your conversations and progress in this sandbox are cleared.')) return
    setResetting(true)
    setResetError(null)
    try {
      await reset()
    } catch (err) {
      setResetError(describeEnterError(err))
      setResetting(false)
    }
  }
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-2.5">
        <Link to="/" className="text-lg font-bold tracking-tight">
          Vitruvian
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          {demo && (
            <span className="flex items-center gap-2 text-xs">
              <span className="rounded-full bg-surface-2 px-2.5 py-1 font-medium text-foreground surface-ring">{demo.tier === 'presenter' ? 'Presenter' : 'Demo sandbox'}</span>
              {demo.tier === 'demo' && ( // the presenter works on the canonical users, which a reset does not touch
                <button type="button" onClick={() => void doReset()} disabled={resetting} className="text-muted-foreground underline hover:text-foreground disabled:opacity-50">
                  Reset demo
                </button>
              )}
              {resetError && (
                <span role="alert" className="text-destructive-foreground">
                  {resetError}
                </span>
              )}
            </span>
          )}
          <nav aria-label="Persona" className="flex items-center gap-1 text-sm">
            <span className="mr-1 hidden text-xs text-muted-foreground sm:inline">Acting as</span>
            {users.map((u) => (
              <button
                key={u.id}
                type="button"
                aria-pressed={user?.id === u.id}
                onClick={() => {
                  setUserId(u.id)
                  navigate(u.role === 'teacher' ? '/teacher' : '/student')
                }}
                className={`rounded-md px-2.5 py-1 font-medium ${user?.id === u.id ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-accent'}`}
              >
                {u.name}
              </button>
            ))}
          </nav>
        </div>
      </div>
    </header>
  )
}
