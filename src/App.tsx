/**
 * App shell and routes: entry page, student (lectures, lecture session), teacher stub, debug visual, and the
 * Visual Hub at /visuals (the old `#visuals` hash still works). Persona switcher in the top bar.
 */
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes } from 'react-router'
import { TopBar } from './components/TopBar'
import { UserProvider } from './lib/user-context'
import { DebugVisualPage } from './pages/DebugVisualPage'
import { GalleryPage } from './pages/GalleryPage'
import { EntryPage } from './pages/EntryPage'
import { LecturePage } from './pages/LecturePage'
import { StudentHome } from './pages/StudentHome'
import { TeacherPage } from './pages/TeacherPage'
import { VisualHub } from './visuals/VisualHub'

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
