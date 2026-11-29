/**
 * The student's frame: a Linear-style left sidebar (collapsible by its button and Mod+B, collapsed on its own below
 * ~930 px) and one content panel. No global top bar here; each page draws its own thin one.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { PanelLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Hint } from '@/components/ui/tooltip'
import { listCoursesWithLectures } from '../../lib/api'
import { useAsync } from '../../lib/use-async'
import { useUser } from '../../lib/user-state'
import { MOD } from '../session/keys'
import { useLectureRoadmaps } from './lecture-roadmaps'
import { Sidebar } from './Sidebar'
import { ShellContext, type LectureChrome, type ShellState } from './shell-context'

const NARROW = '(max-width: 929px)'

export function StudentShell() {
  const { user } = useUser()
  const [collapsed, setCollapsed] = useState(() => window.matchMedia(NARROW).matches)
  const [chrome, setChrome] = useState<LectureChrome | null>(null)
  const { data: courses, loading: lecturesLoading, error: lecturesError } = useAsync(() => listCoursesWithLectures(), user?.id)
  const courseList = useMemo(() => courses ?? [], [courses])
  const lectures = useMemo(() => courseList.flatMap((c) => c.lectures ?? []), [courseList])
  const lectureIds = useMemo(() => lectures.map((l) => l.id), [lectures])

  // Progress made in a lecture shows when the student comes back to the home page: fetch the roadmaps again then.
  const isHome = useLocation().pathname === '/student'
  const [homeVisit, setHomeVisit] = useState({ home: isHome, count: 0 })
  if (homeVisit.home !== isHome) setHomeVisit({ home: isHome, count: homeVisit.count + (isHome ? 1 : 0) })
  const roadmaps = useLectureRoadmaps(user?.id, lectureIds, homeVisit.count)

  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])

  const toggleSidebar = useCallback(() => setCollapsed((c) => !c), [])

  useEffect(() => {
    const mq = window.matchMedia(NARROW)
    const onChange = () => setCollapsed(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        setCollapsed((c) => !c)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const value = useMemo<ShellState>(
    () => ({ collapsed, toggleSidebar, courses: courseList, lectures, roadmaps, now, lecturesLoading, lecturesError, chrome, setChrome }),
    [collapsed, toggleSidebar, courseList, lectures, roadmaps, now, lecturesLoading, lecturesError, chrome],
  )

  return (
    <ShellContext.Provider value={value}>
      <div className="flex h-dvh bg-background text-foreground">
        <Sidebar />
        <main className="bloom relative my-2 mr-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-card surface-ring transition-[margin] duration-250 ease-out" style={{ marginLeft: collapsed ? 8 : 0 }}>
          {collapsed && (
            <Hint label="Open sidebar" shortcut={[MOD, 'B']} side="right">
              <Button variant="ghost" size="icon-sm" aria-label="Open sidebar" onClick={toggleSidebar} className="absolute left-2.5 top-2.5 z-20">
                <PanelLeft />
              </Button>
            </Hint>
          )}
          <Outlet />
        </main>
      </div>
    </ShellContext.Provider>
  )
}
