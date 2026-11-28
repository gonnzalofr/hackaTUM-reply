/**
 * Types and manifest loader for the Vitruvian Visual + Interactive pre-lecture studio.
 * Kept self-contained under src/visuals/ so src/types/contracts.ts stays conflict-free
 * until the team merges the shared agent harness schema.
 */

export type VisualTrackId = 'precalc' | 'calculus' | 'linalg'

export type InteractiveLabId =
  | 'unit-circle'
  | 'derivative'
  | 'riemann'
  | 'surface-3d'
  | 'matrix-2d'
  | 'eigen-proj'
  | 'planes-3d'

export interface VisualChapter {
  id: string
  title: string
  startSec: number
  formula: string
  note: string
}

export interface VisualQuickCheck {
  prompt: string
  hint: string
  takeaway: string
}

export interface VisualAsset {
  id: string
  sceneFile: string
  sceneClass: string
  title: string
  shortTitle: string
  trackId: VisualTrackId
  trackName: string
  courseCode: string
  courseName: string
  term: string
  lectureTarget: string
  renderType: '2D Manim' | '3D Manim'
  interactiveLab: InteractiveLabId
  prerequisites: string[]
  summary: string
  keyFormula: string
  professorGoal: string
  chapters: VisualChapter[]
  quickCheck: VisualQuickCheck
  durationSec: number
  videoUrl: string
  posterUrl: string
  ready: boolean
  sizeKb: number
}

export interface CourseRef {
  code: string
  name: string
  term: string
}

export interface VisualManifest {
  version: number
  courseSkeleton: {
    title: string
    courses: CourseRef[]
  }
  assets: VisualAsset[]
}

export async function fetchVisualManifest(): Promise<VisualManifest> {
  const res = await fetch('/visuals/manifest.json')
  if (!res.ok) {
    throw new Error(`Could not load visual manifest (${res.status})`)
  }
  return (await res.json()) as VisualManifest
}

export function formatSec(sec: number): string {
  const whole = Math.max(0, Math.floor(sec))
  const m = Math.floor(whole / 60)
  const s = whole % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
