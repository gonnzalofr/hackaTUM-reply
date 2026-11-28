import { createContext, useContext } from 'react'
import type { ModeGroup, ModeId } from '@shared/core'
import type { ApiLecture } from '../../lib/api'

/** What the open lecture's session tells the sidebar (its Prepare and Practice entries). */
export interface LectureChrome {
  lectureId: string
  mode: ModeId | null
  started: boolean
  practiceDone: number
  ready: { done: number; total: number }
  /** Go to a group: Prepare returns to the last Prepare sub-mode, Practice switches to practice. */
  onGroup: (g: ModeGroup) => void
}

export interface ShellState {
  collapsed: boolean
  toggleSidebar: () => void
  lectures: ApiLecture[]
  /** The lecture list is still loading, or failed (the home page says so instead of "No lectures yet"). */
  lecturesLoading: boolean
  lecturesError: string | null
  chrome: LectureChrome | null
  setChrome: (c: LectureChrome | null) => void
}

export const ShellContext = createContext<ShellState | null>(null)

export function useShell(): ShellState {
  const ctx = useContext(ShellContext)
  if (!ctx) throw new Error('useShell must be used inside <StudentShell>')
  return ctx
}
