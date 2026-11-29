/**
 * The sidebar: wordmark, the persona switch (a workspace-switcher menu), the student's lectures, and under the open
 * lecture its two entries, Prepare and Practice, each with a one-word status. The theme toggle sits at the bottom.
 */
import { BookOpen, Check, ChevronsUpDown, GraduationCap, Moon, NotebookPen, PanelLeft, Sparkles, Sun, Target } from 'lucide-react'
import { useState } from 'react'
import { Link, useMatch, useNavigate } from 'react-router'
import { modeGroupOf } from '@shared/core'
import { Wordmark } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuTrigger } from '@/components/ui/menu'
import { ProgressPie } from '@/components/ui/status-icon'
import { Row } from '@/components/ui/row'
import { SectionLabel } from '@/components/ui/card'
import { Hint } from '@/components/ui/tooltip'
import { getLectureRoadmap, type ApiLecture } from '../../lib/api'
import { badgeKey } from '../../lib/badge-key'
import { describeEnterError } from '../../lib/demo-access'
import { useTheme } from '../../lib/theme'
import { useAsync } from '../../lib/use-async'
import { useUser } from '../../lib/user-state'
import { cn } from '@/lib/utils'
import { MOD } from '../session/keys'
import { useShell } from './shell-context'

export const SIDEBAR_WIDTH = 280

export function Sidebar() {
  const { collapsed, toggleSidebar, lectures, lecturesLoading } = useShell()
  const match = useMatch('/student/lecture/:id')
  const openId = match?.params.id ? decodeURIComponent(match.params.id) : null
  return (
    <aside
      aria-label="Sidebar"
      aria-hidden={collapsed}
      inert={collapsed}
      className="shrink-0 overflow-hidden transition-[width] duration-250 ease-out"
      style={{ width: collapsed ? 0 : SIDEBAR_WIDTH }}
    >
      <div className="flex h-full flex-col gap-3 p-2" style={{ width: SIDEBAR_WIDTH }}>
        <div className="flex h-8 items-center justify-between pl-1.5">
          <Link to="/student" aria-label="Vitruvian home">
            <Wordmark />
          </Link>
          <Hint label="Collapse sidebar" shortcut={[MOD, 'B']}>
            <Button variant="ghost" size="icon-sm" aria-label="Collapse sidebar" onClick={toggleSidebar}>
              <PanelLeft />
            </Button>
          </Hint>
        </div>
        <PersonaMenu />
        <nav aria-label="Lectures" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          <SectionLabel>Lectures</SectionLabel>
          {lectures.length === 0 && !lecturesLoading && <p className="px-2 py-1 text-xs text-muted-foreground">No lectures yet.</p>}
          {lectures.map((l) => (
            <LectureEntry key={l.id} lecture={l} open={l.id === openId} />
          ))}
        </nav>
        <ThemeRow />
      </div>
    </aside>
  )
}

function PersonaMenu() {
  const { user, users, setUserId } = useUser()
  const navigate = useNavigate()
  return (
    <Menu>
      <MenuTrigger className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-lg px-1.5 text-left text-sm font-medium text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-accent">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-selected text-xs font-semibold text-foreground surface-ring">{user?.name.charAt(0) ?? '?'}</span>
        <span className="min-w-0 flex-1 truncate">{user?.name ?? 'Choose a persona'}</span>
        <ChevronsUpDown className="size-3.5 text-muted-foreground" />
      </MenuTrigger>
      <MenuPopup align="start" className="w-64">
        <MenuGroup>
          <MenuGroupLabel className="text-xs text-muted-foreground">Act as</MenuGroupLabel>
          {users.map((u) => (
            <MenuItem
              key={u.id}
              onClick={() => {
                setUserId(u.id)
                navigate(u.role === 'teacher' ? '/teacher' : '/student')
              }}
            >
              {u.role === 'teacher' ? <NotebookPen /> : <GraduationCap />}
              <span className="flex-1 truncate">{u.name}</span>
              {typeof u.profile?.label === 'string' && <span className="text-xs text-muted-foreground">{u.profile.label.replace(/^Student: /, '').replace(/^.*\((.*)\)$/, '$1')}</span>}
              {user?.id === u.id && <Check />}
            </MenuItem>
          ))}
        </MenuGroup>
      </MenuPopup>
    </Menu>
  )
}

function ThemeRow() {
  const { theme, toggle } = useTheme()
  return (
    <div className="border-t border-border pt-2">
      <DemoRow />
      <Row size="md" onClick={toggle}>
        {theme === 'dark' ? <Sun /> : <Moon />}
        <span className="flex-1">{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
      </Row>
    </div>
  )
}

/** In the public demo: the sandbox pill and Reset (the server's limit messages point the student at it). */
function DemoRow() {
  const { demo, reset } = useUser()
  const [resetting, setResetting] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)
  if (!demo) return null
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
    <div className="flex flex-col gap-1 px-[7px] pb-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-surface-2 px-2.5 py-1 font-medium text-foreground surface-ring">{demo.tier === 'presenter' ? 'Presenter' : 'Demo sandbox'}</span>
        {demo.tier === 'demo' && ( // the presenter works on the canonical users, which a reset does not touch
          <button type="button" onClick={() => void doReset()} disabled={resetting} className="text-muted-foreground underline hover:text-foreground disabled:opacity-50">
            Reset demo
          </button>
        )}
      </div>
      {resetError && <p role="alert" className="text-destructive-foreground">{resetError}</p>}
    </div>
  )
}

/** A lecture row (with its readiness pie); the open one expands into Prepare and Practice. */
function LectureEntry({ lecture, open }: { lecture: ApiLecture; open: boolean }) {
  const { user } = useUser()
  const { chrome } = useShell()
  const { data } = useAsync((signal) => getLectureRoadmap(lecture.id, signal), badgeKey(user?.id, lecture.id))
  const base = data?.nodes.filter((n) => n.origin === 'base') ?? []
  const ready = base.length ? base.filter((n) => n.state === 'consolidated').length / base.length : 0
  const mine = open && chrome?.lectureId === lecture.id ? chrome : null
  const group = mine?.mode ? modeGroupOf(mine.mode) : null

  const prepareStatus = !mine ? '' : !mine.started ? 'new' : mine.mode === 'diagnose' ? 'check-in' : `${mine.ready.done}/${mine.ready.total} ready`
  const practiceStatus = !mine ? '' : mine.practiceDone > 0 ? `${mine.practiceDone} done` : 'new'

  return (
    <div>
      <Row size="md" selected={open && !mine} render={<Link to={`/student/lecture/${encodeURIComponent(lecture.id)}`} />}>
        <BookOpen />
        <span className="flex-1 truncate">{lecture.title}</span>
        <ProgressPie value={ready} className="text-state-introduced" />
      </Row>
      {mine && (
        <div className="relative ml-[15px] mt-0.5 flex flex-col gap-0.5 border-l border-border pl-1.5">
          <Row size="md" selected={group === 'prepare'} onClick={() => mine.onGroup('prepare')}>
            <Sparkles />
            <span className="flex-1">Prepare</span>
            <span className={cn('text-xs', group === 'prepare' ? 'text-text-secondary' : 'text-muted-foreground')}>{prepareStatus}</span>
          </Row>
          <Row size="md" selected={group === 'practice'} onClick={() => mine.onGroup('practice')}>
            <Target />
            <span className="flex-1">Practice</span>
            <span className={cn('text-xs', group === 'practice' ? 'text-text-secondary' : 'text-muted-foreground')}>{practiceStatus}</span>
          </Row>
        </div>
      )}
    </div>
  )
}
