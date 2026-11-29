/**
 * The sidebar: wordmark with the theme toggle and collapse, Home, the Up next card and the courses
 * (SidebarCourses), and at the bottom the account switcher, which opens upward.
 */
import { Check, ChevronsUpDown, GraduationCap, Home, Moon, Network, NotebookPen, PanelLeft, Sun } from 'lucide-react'
import { useState } from 'react'
import { Link, useMatch, useNavigate } from 'react-router'
import { Wordmark } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuTrigger } from '@/components/ui/menu'
import { Row } from '@/components/ui/row'
import { Hint } from '@/components/ui/tooltip'
import { describeEnterError } from '../../lib/demo-access'
import { useTheme } from '../../lib/theme'
import { useUser } from '../../lib/user-state'
import { MOD } from '../session/keys'
import { SidebarCourses } from './SidebarCourses'
import { useShell } from './shell-context'

export const SIDEBAR_WIDTH = 280

export function Sidebar() {
  const { collapsed, toggleSidebar } = useShell()
  const lectureMatch = useMatch('/student/lecture/:id')
  const openId = lectureMatch?.params.id ? decodeURIComponent(lectureMatch.params.id) : null
  const onHome = useMatch({ path: '/student', end: true }) !== null
  const onKnowledge = useMatch({ path: '/student/knowledge', end: true }) !== null
  return (
    <aside
      aria-label="Sidebar"
      aria-hidden={collapsed}
      inert={collapsed}
      className="shrink-0 overflow-hidden transition-[width] duration-250 ease-out"
      style={{ width: collapsed ? 0 : SIDEBAR_WIDTH }}
    >
      <div className="flex h-full flex-col gap-3 p-2" style={{ width: SIDEBAR_WIDTH }}>
        <div className="flex h-10 items-center justify-between pl-1.5">
          <Link to="/student" aria-label="Vitruvian home" className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Wordmark size="md" />
          </Link>
          <div className="flex items-center gap-0.5">
            <ThemeButton />
            <Hint label="Collapse sidebar" shortcut={[MOD, 'B']}>
              <Button variant="ghost" size="icon-sm" className="size-7" aria-label="Collapse sidebar" onClick={toggleSidebar}>
                <PanelLeft className="size-4" />
              </Button>
            </Hint>
          </div>
        </div>
        <nav aria-label="Student" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          <Row size="md" selected={onHome} render={<Link to="/student" />}>
            <Home />
            <span className="flex-1">Home</span>
          </Row>
          <Row size="md" selected={onKnowledge} render={<Link to="/student/knowledge" />}>
            <Network />
            <span className="flex-1">Knowledge</span>
          </Row>
          <div className="h-2.5 shrink-0" />
          <SidebarCourses openId={openId} />
        </nav>
        <div className="border-t border-border pt-2 pb-2">
          <DemoRow />
          <PersonaMenu />
        </div>
      </div>
    </aside>
  )
}

function ThemeButton() {
  const { theme, toggle } = useTheme()
  const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
  return (
    <Hint label={label}>
      <Button variant="ghost" size="icon-sm" className="size-7" aria-label={label} onClick={toggle}>
        {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </Button>
    </Hint>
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
      <MenuPopup side="top" align="start" className="w-64">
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
