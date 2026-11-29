import { createContext, useContext } from 'react'
import type { ModeGroup, ModeId } from '@shared/core'
import type { ApiCourse, ApiLecture } from '../../lib/api'
import type { RoadmapMap } from './lecture-roadmaps'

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
  courses: ApiCourse[]
  lectures: ApiLecture[]
  /** Each lecture's roadmap for this student (a lecture whose roadmap could not be read is absent). */
  roadmaps: RoadmapMap
  /** The current time, refreshed every minute, so countdowns stay true. */
  now: number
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
