/**
 * Tools of the visual mode: `show_visual`, `ask_check`, `roadmap_extend`, `read_material`, `read_concept_note`, `suggest_mode`, `flag_for_lecturer`.
 * `show_visual` is not terminal: it validates `sceneId` (and `focusStep`) with `resolveSceneId` against the manifest,
 * returns a short confirmation to the model (with the scene's chapters, so it can point at them) and the resolved card
 * payload to the browser.
 */
import { resolveSceneId, ShowVisualInputSchema, type ShowVisualUi } from '../../../../shared/modes/visual'
import { LAB_PARAM_DOCS } from '../../../../src/visuals/labParams'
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
      'Open an interactive visual lab from the catalog directly inside the student chat. Instant, not terminal: after the result, keep teaching WITH the lab (point at its real sliders, presets, or Animate button by name), then check with ask_check. ' +
      '`sceneId` must be copied from the <scene_catalog> note (an unknown id is returned with the valid ones); `nodeId` is the roadmap node the lab is ABOUT; `focusStep` is an optional focus step id shown as a "Look for" cue above the lab; `params` set the lab\'s starting values (prefer an instructive extreme so the student has something concrete to move).',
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
      const focusSteps = asset?.chapters.map((c) => `${c.id}${c.title ? ` (${c.title})` : ''}`).join(', ')
      const labParams = asset ? LAB_PARAM_DOCS[asset.interactiveLab as keyof typeof LAB_PARAM_DOCS] : undefined
      return {
        model: `Scene shown: "${res.title}" (interactive lab: ${asset?.interactiveLab ?? res.sceneId}) on node ${input.nodeId}.${focusSteps ? ` Focus steps: ${focusSteps}.` : ''}${asset?.keyFormula ? ` Key formula: ${asset.keyFormula}.` : ''}${labParams ? ` Controls/params: ${labParams}.` : ''} The interactive lab is now open in front of the student: guide them through its on-screen UI labels and Animate button (never leak raw JSON keys and never mention a video), then check with ask_check.`,
        ui,
        log: { visualIds: [res.sceneId] },
      }
    },
  })
}

export function visualTools(_ctx: TurnCtx): ToolDef[] {
  return [createShowVisualTool(), askCheckTool, roadmapExtendTool, readMaterialTool, readConceptNoteTool, suggestModeTool, flagForLecturerTool]
}
