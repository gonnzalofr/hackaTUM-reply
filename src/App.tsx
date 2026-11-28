/**
 * App shell and routes: entry page, student (lectures, lecture session), teacher stub, debug visual, and the
 * Visual Hub at /visuals (the old `#visuals` hash still works). Persona switcher in the top bar.
 */
import { useEffect } from 'react'
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { TopBar } from './components/TopBar'
import { personaForRoute } from './lib/demo-access'
import { UserProvider } from './lib/user-context'
import { useUser } from './lib/user-state'
import { DebugVisualPage } from './pages/DebugVisualPage'
import { GalleryPage } from './pages/GalleryPage'
import { EntryPage } from './pages/EntryPage'
import { GatePage } from './pages/GatePage'
import { LecturePage } from './pages/LecturePage'
import { StudentHome } from './pages/StudentHome'
import { TeacherPage } from './pages/TeacherPage'
import { VisualHub } from './visuals/VisualHub'

function Shell() {
  const { status, user, users, setUserId, reload } = useUser()
  const { pathname } = useLocation()
  // A deep link (/student/lecture/<id>?demo=<code>) arrives with no persona chosen: take the route's role, or go home.
  const need = status === 'ready' ? personaForRoute(pathname, users, user) : null
  const select = need && 'select' in need ? need.select : null
  useEffect(() => {
    if (select !== null) setUserId(select)
  }, [select, setUserId])
  // With the public-demo gate on and no valid cookie, the gate page replaces the app (the visual library stays open).
  if (status === 'gated') {
    return (
      <div className="min-h-dvh bg-background text-foreground">
        <GatePage />
      </div>
    )
  }
  // Never render a routed page before the persona list is in and a persona is chosen: its requests would carry no X-User-Id.
  if (status === 'loading' || select !== null) {
    return (
      <div className="min-h-dvh bg-background text-foreground">
        <p role="status" className="px-4 py-20 text-center text-sm text-muted-foreground">
          Loading…
        </p>
      </div>
    )
  }
  if (status === 'error') {
    return (
      <div className="min-h-dvh bg-background text-foreground">
        <div role="alert" className="px-4 py-20 text-center text-sm text-red">
          The server did not answer.{' '}
          <button type="button" onClick={reload} className="underline">
            Try again
          </button>
        </div>
      </div>
    )
  }
  if (need && 'home' in need) return <Navigate to="/" replace />
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <TopBar />
      <Outlet />
    </div>
  )
}

function VisualsPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link to="/" className="text-lg font-bold tracking-tight">
            Vitruvian
          </Link>
          <span className="text-xs text-muted-foreground">Pre-lecture visual &amp; interactive concepts</span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <VisualHub />
      </main>
    </div>
  )
}

/** Keeps old `/#visuals` links working. */
function HashRedirect() {
  return window.location.hash === '#visuals' ? <Navigate to="/visuals" replace /> : <EntryPage />
}

export default function App() {
  return (
    <BrowserRouter>
      <UserProvider>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/" element={<HashRedirect />} />
            <Route path="/student" element={<StudentHome />} />
            <Route path="/student/lecture/:id" element={<LecturePage />} />
            <Route path="/teacher" element={<TeacherPage />} />
            <Route path="/debug/visual/:id" element={<DebugVisualPage />} />
          </Route>
          <Route path="/visuals" element={<VisualsPage />} />
          <Route path="/debug/gallery" element={<GalleryPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </UserProvider>
    </BrowserRouter>
  )
}
