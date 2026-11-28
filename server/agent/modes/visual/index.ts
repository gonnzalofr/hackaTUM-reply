import { fileURLToPath } from 'node:url'
import type { ContextBlock, ModeModule, TurnCtx } from '../../core/contracts'
import { roadmapContext } from '../../shared/roadmap/context'
import { deriveNodeStates } from '../../shared/roadmap/status'
import { describeAsset, loadSceneCatalog } from './catalog'
import { visualTools } from './tools'

/** Which scenes exist for the current node: the node's own sceneIds first, else the whole catalog to pick the closest. */
export async function visualContext(ctx: TurnCtx): Promise<ContextBlock[]> {
  const blocks = await roadmapContext(ctx)
  const cat = loadSceneCatalog()
  const current = ctx.roadmap?.nodes.find((n) => n.id === (ctx.roadmap?.currentNodeId ?? ctx.session.currentNodeId))
  const seen = new Set<string>()
  const own = (current?.sceneIds ?? [])
    .map((id) => cat.assets.find((a) => a.id === id || a.interactiveLab === id))
    .filter((a): a is NonNullable<typeof a> => {
      if (!a || seen.has(a.id)) return false
      seen.add(a.id)
      return true
    })
  const text = own.length
    ? `Scenes for the current node (${current!.id}):\n${own.map(describeAsset).join('\n')}`
    : `${current ? `No scene is attached to the current node (${current.id}); ` : 'No current node yet; '}the whole catalog, pick one only if it truly fits:\n${cat.assets.map(describeAsset).join('\n')}`
  return [...blocks, { id: 'scene_catalog', text }]
}

export const visualMode: ModeModule = {
  id: 'visual',
  promptDir: fileURLToPath(new URL('./prompts', import.meta.url)),
  sharedPrompts: ['00-base', '10-voice', '15-accuracy', '16-mental-model', '20-question-tools', '25-confidence', '40-formatting', '45-untrusted-material'],
  tools: visualTools,
  derive: deriveNodeStates,
  context: visualContext,
}
