/**
 * Types and Zod-validated manifest loader for the Vitruvian Visual + Interactive pre-lecture studio.
 * Kept self-contained under src/visuals/ so src/types/contracts.ts stays conflict-free
 * until the team merges the shared agent harness schema.
 */
import { z } from 'zod'

export const VisualTrackIdSchema = z.enum(['precalc', 'calculus', 'linalg'])
export type VisualTrackId = z.infer<typeof VisualTrackIdSchema>

export const InteractiveLabIdSchema = z.enum([
  'function-machine',
  'secant-interval',
  'limits-approach',
  'unit-circle',
  'derivative',
  'riemann',
  'surface-3d',
  'matrix-2d',
  'eigen-proj',
  'planes-3d',
])
export type InteractiveLabId = z.infer<typeof InteractiveLabIdSchema>

export const VisualChapterSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  startSec: z.number().finite().min(0),
  formula: z.string(),
  note: z.string(),
})
export type VisualChapter = z.infer<typeof VisualChapterSchema>

export const VisualQuickCheckSchema = z.object({
  prompt: z.string().min(1),
  hint: z.string(),
  takeaway: z.string().min(1),
})
export type VisualQuickCheck = z.infer<typeof VisualQuickCheckSchema>

export const VisualAssetSchema = z.object({
  id: z.string().min(1),
  sceneFile: z.string().min(1),
  sceneClass: z.string().min(1),
  title: z.string().min(1),
  shortTitle: z.string().min(1),
  trackId: VisualTrackIdSchema,
  trackName: z.string().min(1),
  courseCode: z.string().min(1),
  courseName: z.string().min(1),
  term: z.string().min(1),
  lectureTarget: z.string().min(1),
  renderType: z.enum(['2D Manim', '3D Manim']),
  interactiveLab: InteractiveLabIdSchema,
  prerequisites: z.array(z.string()),
  summary: z.string().min(1),
  keyFormula: z.string().min(1),
  professorGoal: z.string().min(1),
  chapters: z.array(VisualChapterSchema).min(1),
  quickCheck: VisualQuickCheckSchema,
  durationSec: z.number().finite().positive(),
  videoUrl: z.string().startsWith('/visuals/'),
  posterUrl: z.string().startsWith('/visuals/'),
  ready: z.boolean(),
  sizeKb: z.number().finite().min(0),
})
export type VisualAsset = z.infer<typeof VisualAssetSchema>

export const CourseRefSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  term: z.string().min(1),
})
export type CourseRef = z.infer<typeof CourseRefSchema>

export const VisualManifestSchema = z.object({
  version: z.number().int().positive(),
  courseSkeleton: z.object({
    title: z.string().min(1),
    courses: z.array(CourseRefSchema).min(1),
  }),
  assets: z.array(VisualAssetSchema),
})
export type VisualManifest = z.infer<typeof VisualManifestSchema>

export async function fetchVisualManifest(): Promise<VisualManifest> {
  const res = await fetch('/visuals/manifest.json')
  if (!res.ok) {
    throw new Error(`Could not load visual manifest (${res.status})`)
  }
  const raw: unknown = await res.json()
  return VisualManifestSchema.parse(raw)
}

export function formatSec(sec: number): string {
  const whole = Math.max(0, Math.floor(sec))
  const m = Math.floor(whole / 60)
  const s = whole % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
