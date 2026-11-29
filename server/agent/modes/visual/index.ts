import { fileURLToPath } from 'node:url'
import type { ContextBlock, ModeModule, TurnCtx } from '../../core/contracts'
import { roadmapContext } from '../../shared/roadmap/context'
import { deriveNodeStates } from '../../shared/roadmap/status'
import { describeAsset, loadSceneCatalog } from './catalog'
import { visualTools } from './tools'

/** A node's sceneIds (asset ids or interactive-lab ids) as catalog assets, once each, in order; unknown ids are dropped. */
export function resolveNodeScenes<A extends { id: string; interactiveLab: string }>(assets: A[], sceneIds: readonly string[]): A[] {
  const seen = new Set<string>()
  const out: A[] = []
  for (const id of sceneIds) {
    const a = assets.find((x) => x.id === id) ?? assets.find((x) => x.interactiveLab === id)
    if (a && !seen.has(a.id)) {
      seen.add(a.id)
      out.push(a)
    }
  }
  return out
}

/** Which scenes exist for the current node: the node's own sceneIds first, else the whole catalog to pick the closest. */
export async function visualContext(ctx: TurnCtx): Promise<ContextBlock[]> {
  const blocks = await roadmapContext(ctx)
  const cat = loadSceneCatalog()
  const current = ctx.roadmap?.nodes.find((n) => n.id === (ctx.roadmap?.currentNodeId ?? ctx.session.currentNodeId))
  const own = resolveNodeScenes(cat.assets, current?.sceneIds ?? [])
  const text = own.length
    ? `Scenes for the current node (${current!.id}), attached to this concept by the teacher. They are the ones to use for it: use ${own.length === 1 ? 'it' : 'one of them'} here, even when its title names a wider topic, and fit it to the concept with \`params\`${own.length === 1 ? '' : ' and `focusStep`'} instead of looking elsewhere or skipping it.\n${own.map(describeAsset).join('\n')}`
    : `${current ? `No scene is attached to the current node (${current.id}); ` : 'No current node yet; '}the whole catalog, pick one only if it truly fits:\n${cat.assets.map(describeAsset).join('\n')}`
  return [...blocks, { id: 'scene_catalog', text }]
}

export const visualMode: ModeModule = {
  id: 'visual',
  promptDir: fileURLToPath(new URL('./prompts', import.meta.url)),
  sharedPrompts: ['00-stance', '05-session-blocks', '10-voice', '15-accuracy', '20-teaching-method', '22-concept-opening', '25-reading-answers', '30-question-craft', '35-turn-shape', '36-continuity', '37-roadmap-extend', '40-formatting', '45-untrusted-material'],
  tools: visualTools,
  derive: deriveNodeStates,
  context: visualContext,
}
