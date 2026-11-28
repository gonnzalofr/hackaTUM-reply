/**
 * Tools of the teacher-roadmap mode: `read_material` and `propose_roadmap`. The roadmap arrives as structured JSON,
 * is checked by `createTree` (ids, edges, no cycles) and against the visual catalog, and is saved as the lecture's
 * DRAFT. The model never publishes: the teacher does that in the UI.
 */
import { ProposeRoadmapInputSchema } from '../../../../shared/modes/teacher-roadmap'
import { resolveSceneId } from '../../../../shared/modes/visual'
import { defineTool, type ToolDef, type TurnCtx } from '../../core/contracts'
import { createTree, PlanTreeError } from '../../shared/roadmap/plan-tree'
import { invalidInput } from '../../shared/tools/ask-check'
import { readMaterialTool } from '../../shared/tools/read-material'
import { loadSceneCatalog } from '../visual/catalog'

const REMINDER = 'This is only a draft. Describe the approach to the teacher in prose and end your turn: the teacher edits and publishes it, you never do.'

export function createProposeRoadmapTool(catalog = loadSceneCatalog) {
  return defineTool({
    name: 'propose_roadmap',
    description:
      'Save the DRAFT roadmap for this lecture, replacing any earlier draft: 3-8 high-level concepts as `nodes` (a permanent lowercase slug as `id`, a `title`, a one-sentence `summary`, `isKey` for the concepts that matter most, optional `sceneIds`) ' +
      'and prerequisite `edges` (`from` must be understood before `to`; no cycles). The teacher reviews, edits and publishes it in the interface, so after the call explain your reasoning in prose and end your turn.',
    input: ProposeRoadmapInputSchema,
    endsTurn: false,
    persistResult: true,
    async run(input, ctx) {
      const problems: string[] = []
      try {
        createTree(input.nodes, input.edges)
      } catch (error) {
        if (!(error instanceof PlanTreeError)) throw error
        problems.push(error.message)
      }
      const scenes = catalog()
      for (const node of input.nodes) {
        for (const sceneId of node.sceneIds ?? []) {
          const found = resolveSceneId(scenes, { sceneId })
          if (!found.ok) problems.push(`node "${node.id}": ${found.error}`)
        }
      }
      if (problems.length > 0) return invalidInput('propose_roadmap', problems)

      const draft = await ctx.store.saveDraftRoadmap(ctx.session.lectureId, input.nodes, input.edges)
      return {
        model: JSON.stringify({ ok: true, nodeIds: input.nodes.map((n) => n.id), reminder: REMINDER }),
        ui: draft,
        roadmapChanged: true,
      }
    },
  })
}

export function teacherRoadmapTools(_ctx: TurnCtx): ToolDef[] {
  return [readMaterialTool, createProposeRoadmapTool()]
}
