import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { describeEnterError } from '../lib/demo-access'
import { useUser } from '../lib/user-state'

/** Shown instead of the app while the public demo wants a code. The visual library needs no code (it never calls the model). */
export function GatePage() {
  const { enter, gate } = useUser()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!code.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      await enter(code.trim())
    } catch (err) {
      setError(describeEnterError(err))
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="text-4xl font-bold tracking-tight">Vitruvian</h1>
      <p className="mt-3 text-muted-foreground">Interactive demo access. Enter the demo code you were given.</p>
      <form onSubmit={submit} className="mt-8 space-y-3 text-left">
        <label htmlFor="demo-code" className="block text-sm font-medium text-text-secondary">
          Demo code
        </label>
        <input
          id="demo-code"
          type="password"
          autoComplete="off"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          maxLength={200}
          className="w-full rounded-md border border-border bg-card px-3 py-2 text-foreground"
        />
        {(error ?? gate?.message) && (
          <p role="alert" className="rounded-md border border-border bg-surface-2 p-3 text-sm text-destructive-foreground">
            {error ?? gate?.message}
            {/* window.location, not the router's: the router still holds the URL with ?demo=, which was stripped from the address bar */}
            {error === null && gate?.newTab && (
              <>
                {' '}
                <a href={`${window.location.pathname}${window.location.search}`} target="_blank" rel="noopener" className="underline">
                  Open the app in a new tab
                </a>
              </>
            )}
          </p>
        )}
        <button type="submit" disabled={busy || !code.trim()} className="w-full rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-40">
          {busy ? 'Checking…' : 'Enter the demo'}
        </button>
      </form>
      <p className="mt-8 text-sm text-muted-foreground">
        No code? Explore the{' '}
        <Link to="/visuals" className="underline">
          interactive visual library
        </Link>{' '}
        (no sign-in needed).
      </p>
    </main>
  )
}
