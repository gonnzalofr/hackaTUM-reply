/**
 * FROZEN CONTRACT (Step 0): the `show_visual` tool of the visual mode, v1.
 * The scene catalog is the visual track's `public/visuals/manifest.json` (assets) and the
 * interactive labs those assets point to. `sceneId` is validated at runtime against it by
 * `resolveSceneId` (a plain function over the manifest, so server and UI share it).
 */
import { z } from 'zod'
import { NodeIdSchema } from '../core'

export const ShowVisualInputSchema = z.object({
  nodeId: NodeIdSchema.describe('The roadmap node this scene is ABOUT (a position signal)'),
  sceneId: z.string().min(1).describe('A scene id from the catalog: a manifest asset id (e.g. "precalc-unit-circle-euler") or an interactive lab id'),
  params: z
    .record(z.string(), z.unknown())
    .optional()
    .describe('Optional lab parameter overrides, forwarded to the lab config (the lab clamps and validates them)'),
  focusStep: z.string().optional().describe('Optional chapter id inside the scene to start from'),
})
export type ShowVisualInput = z.infer<typeof ShowVisualInputSchema>

/** What the browser receives for a shown scene: the input plus the resolved catalog entry. */
export const ShowVisualUiSchema = ShowVisualInputSchema.extend({
  kind: z.enum(['asset', 'lab']),
  /** Display title from the manifest. */
  title: z.string(),
})
export type ShowVisualUi = z.infer<typeof ShowVisualUiSchema>

/** The slice of the manifest the catalog check needs (structural, so `shared/` stays import-free of `src/`). */
export interface SceneCatalog {
  assets: ReadonlyArray<{ id: string; title: string; interactiveLab: string; chapters: ReadonlyArray<{ id: string }> }>
}

export type SceneResolution =
  | { ok: true; kind: 'asset' | 'lab'; sceneId: string; title: string }
  | { ok: false; error: string }

/** Validate `sceneId` (and `focusStep` when given) against the catalog; the error is agent-readable. */
export function resolveSceneId(catalog: SceneCatalog, input: Pick<ShowVisualInput, 'sceneId' | 'focusStep'>): SceneResolution {
  const asset = catalog.assets.find((a) => a.id === input.sceneId)
  const isLab = catalog.assets.some((a) => a.interactiveLab === input.sceneId)
  if (!asset && !isLab) {
    const known = [...new Set(catalog.assets.flatMap((a) => [a.id, a.interactiveLab]))].join(', ')
    return { ok: false, error: `unknown sceneId "${input.sceneId}"; valid ids: ${known}` }
  }
  if (input.focusStep !== undefined && asset && !asset.chapters.some((c) => c.id === input.focusStep)) {
    return { ok: false, error: `unknown focusStep "${input.focusStep}" for "${asset.id}"; valid: ${asset.chapters.map((c) => c.id).join(', ')}` }
  }
  const title = asset?.title ?? catalog.assets.find((a) => a.interactiveLab === input.sceneId)?.title ?? input.sceneId
  return { ok: true, kind: asset ? 'asset' : 'lab', sceneId: input.sceneId, title }
}
