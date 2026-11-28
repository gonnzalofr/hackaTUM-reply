/**
 * Tools of the visual mode: `show_visual`, `ask_check`, `roadmap_extend`, `read_material`, `read_concept_note`, `suggest_mode`, `flag_for_lecturer`.
 * `show_visual` is not terminal: it validates `sceneId` (and `focusStep`) with `resolveSceneId` against the manifest,
 * returns a short confirmation to the model (with the scene's chapters, so it can point at them) and the resolved card
 * payload to the browser.
 */
import { resolveSceneId, ShowVisualInputSchema, type ShowVisualUi } from '../../../../shared/modes/visual'
import { defineTool, type ToolDef, type TurnCtx } from '../../core/contracts'
import { askCheckTool, invalidInput, nodeIdProblem } from '../../shared/tools/ask-check'
import { flagForLecturerTool } from '../../shared/tools/flag-for-lecturer'
import { readConceptNoteTool } from '../../shared/tools/read-concept-note'
import { readMaterialTool } from '../../shared/tools/read-material'
import { roadmapExtendTool } from '../../shared/tools/roadmap-extend'
import { loadSceneCatalog, type FullSceneCatalog } from './catalog'
import { suggestModeTool } from '../../shared/tools/suggest-mode'

export function createShowVisualTool(catalog: () => FullSceneCatalog = loadSceneCatalog) {
  return defineTool({
    name: 'show_visual',
    description:
      'Show the student a scene from the catalog: a Manim clip plus its interactive lab. Instant, not terminal: after the result, keep teaching WITH the scene (point at its controls and chapters by name), then check with ask_check. ' +
      '`sceneId` must be copied from the <scene_catalog> note (an unknown id is returned with the valid ones); `nodeId` is the roadmap node the scene is ABOUT; `focusStep` is an optional chapter id; `params` optionally set the lab\'s starting values.',
    input: ShowVisualInputSchema,
    endsTurn: false,
    persistResult: true,
    async run(input, ctx) {
      const cat = catalog()
      const problems: string[] = []
      const np = nodeIdProblem(ctx.roadmap, input.nodeId, 'show_visual')
      if (np) problems.push(np)
      const res = resolveSceneId(cat, input)
      if (!res.ok) problems.push(res.error)
      if (problems.length > 0 || !res.ok) return invalidInput('show_visual', problems)
      const asset = cat.assets.find((a) => a.id === res.sceneId || a.interactiveLab === res.sceneId)
      const ui: ShowVisualUi = { ...input, kind: res.kind, title: res.title }
      const chapters = asset?.chapters.map((c) => `${c.id}${c.title ? ` (${c.title})` : ''}`).join(', ')
      return {
        model: `Scene shown: "${res.title}" (${res.kind}) on node ${input.nodeId}.${chapters ? ` Chapters: ${chapters}.` : ''}${asset?.keyFormula ? ` Key formula: ${asset.keyFormula}.` : ''} The student sees it now: point at its controls, then check with ask_check.`,
        ui,
        log: { visualIds: [res.sceneId] },
      }
    },
  })
}

export function visualTools(_ctx: TurnCtx): ToolDef[] {
  return [createShowVisualTool(), askCheckTool, roadmapExtendTool, readMaterialTool, readConceptNoteTool, suggestModeTool, flagForLecturerTool]
}
