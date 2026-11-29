/**
 * App shell and routes: the entry page, the student app (sidebar frame: lecture list, lecture session), the teacher platform,
 * the debug pages, and the Visual Hub at /visuals (the old `#visuals` hash still works).
 */
import { useEffect, useState } from 'react'
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { Wordmark } from './components/brand/Logo'
import { TopBar } from './components/TopBar'
import { personaForRoute } from './lib/demo-access'
import { StudentShell } from './features/student/StudentShell'
import { UserProvider } from './lib/user-context'
import { useUser } from './lib/user-state'
import { CoursePage } from './pages/CoursePage'
import { DebugVisualPage } from './pages/DebugVisualPage'
import { GalleryPage } from './pages/GalleryPage'
import { EntryPage } from './pages/EntryPage'
import { GatePage } from './pages/GatePage'
import { LecturePage } from './pages/LecturePage'
import { StudentHome } from './pages/StudentHome'
import { KnowledgePage } from './features/knowledge/KnowledgePage'
import { ProfessorLessonsPage } from './pages/ProfessorLessonsPage'
import { ProfessorNewLessonPage } from './pages/ProfessorNewLessonPage'
import { ProfessorReportPage } from './pages/ProfessorReportPage'
import { TeacherPage } from './pages/TeacherPage'
import { VisualHub } from './visuals/VisualHub'

/**
 * The demo-access guard for every routed page: the gate page when the public demo is locked, a loading state until a
 * persona is chosen (no request may go out without X-User-Id), the persona a deep link asks for, or home.
 */
function DemoGuard() {
  const { status, user, users, setUserId, reload } = useUser()
  const { pathname } = useLocation()
  // A deep link (/student/lecture/<id>?demo=<code>) arrives with no persona chosen: take the route's role, or go home.
  const [judged, setJudged] = useState<string | null>(null)
  const need = status === 'ready' ? personaForRoute(pathname, users, user, judged) : null
  const select = need && 'select' in need ? need.select : null
  // Remember the path once it has been judged with a persona chosen and needs no switch (derived during render, not in an effect).
  if (status === 'ready' && user !== null && need === null && judged !== pathname) setJudged(pathname)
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
        <div role="alert" className="px-4 py-20 text-center text-sm text-destructive-foreground">
          The server did not answer.{' '}
          <button type="button" onClick={reload} className="underline">
            Try again
          </button>
        </div>
      </div>
    )
  }
  if (need && 'home' in need) return <Navigate to="/" replace />
  return <Outlet />
}

/** Frame for the pages outside the student app: a thin top bar over the ground. */
function Shell() {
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
      <header className="flex h-11 items-center justify-between border-b border-border px-6">
        <Link to="/">
          <Wordmark />
        </Link>
        <span className="text-xs text-muted-foreground">Pre-lecture visual &amp; interactive concepts</span>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <VisualHub />
      </main>
    </div>
  )
}

/** Keeps old `/#visuals` links working. */
function HashRedirect() {
  const { hash } = useLocation()
  return hash === '#visuals' ? <Navigate to="/visuals" replace /> : <EntryPage />
}

/** The routes alone (no router, no provider), so a test can mount them on a static location. */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<DemoGuard />}>
        <Route element={<StudentShell />}>
          <Route path="/student" element={<StudentHome />} />
          <Route path="/student/knowledge" element={<KnowledgePage />} />
          <Route path="/student/lecture/:id" element={<LecturePage />} />
          <Route path="/student/course/:id" element={<CoursePage />} />
        </Route>
        <Route path="/" element={<HashRedirect />} />
        <Route element={<Shell />}>
          <Route path="/teacher" element={<ProfessorLessonsPage />} />
          <Route path="/teacher/new" element={<ProfessorNewLessonPage />} />
          <Route path="/teacher/lesson/:id" element={<ProfessorReportPage />} />
          <Route path="/teacher/full" element={<TeacherPage />} />
          <Route path="/debug/visual/:id" element={<DebugVisualPage />} />
        </Route>
      </Route>
      <Route path="/visuals" element={<VisualsPage />} />
      <Route path="/debug/gallery" element={<GalleryPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <UserProvider>
        <AppRoutes />
      </UserProvider>
    </BrowserRouter>
  )
}
