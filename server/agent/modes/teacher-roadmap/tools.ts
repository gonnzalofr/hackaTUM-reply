/**
 * Tools of the teacher-roadmap mode: `read_material` and `propose_roadmap`.
 * Adapted from LearnHarness `plan_init` (src/agent/tools/plan.ts): the Mermaid input is replaced by structured JSON,
 * validated as a DAG by `createTree`; the model gets the slim `{ ok, nodeIds, reminder }` and the UI the full draft.
 * Draft only: the teacher edits and publishes through the UI, never the model.
 */
import { ProposeRoadmapInputSchema } from '../../../../shared/modes/teacher-roadmap'
import { resolveSceneId } from '../../../../shared/modes/visual'
import { defineTool, type ToolDef, type TurnCtx } from '../../core/contracts'
import { invalidInput } from '../../shared/tools/ask-check'
import { createTree, PlanTreeError } from '../../shared/roadmap/plan-tree'
import { readMaterialTool } from '../../shared/tools/read-material'
import { loadSceneCatalog } from '../visual/catalog'

const NODE_IDS_REMINDER =
  "These are the draft roadmap's node ids. The teacher edits and publishes the draft in the UI; once published they are the only valid nodeId values for every student question."

export function createProposeRoadmapTool(catalog = loadSceneCatalog) {
  return defineTool({
    name: 'propose_roadmap',
    description:
      'Write or REWRITE the DRAFT roadmap for this lecture: 3-8 high-level concepts (`nodes`: id slug, title, one-sentence summary, `isKey` for the concepts to prioritise, optional `sceneIds`) and prerequisite `edges` (`from` is understood before `to`; no cycles). ' +
      'Ids are permanent lowercase slugs. The call replaces the previous draft. You never publish: the teacher reviews, edits and publishes it in the UI, so after the call present the approach in prose and end your turn.',
    input: ProposeRoadmapInputSchema,
    endsTurn: false,
    persistResult: true,
    async run(input, ctx) {
      const problems: string[] = []
      try {
        createTree(input.nodes, input.edges)
      } catch (err) {
        if (err instanceof PlanTreeError) problems.push(err.message)
        else throw err
      }
      const cat = catalog()
      for (const n of input.nodes) {
        for (const sceneId of n.sceneIds ?? []) {
          const r = resolveSceneId(cat, { sceneId })
          if (!r.ok) problems.push(`node "${n.id}": ${r.error}`)
        }
      }
      if (problems.length > 0) return invalidInput('propose_roadmap', problems)
      const draft = await ctx.store.saveDraftRoadmap(ctx.session.lectureId, input.nodes, input.edges)
      return {
        model: JSON.stringify({ ok: true, nodeIds: draft.nodes.map((n) => n.id), reminder: NODE_IDS_REMINDER }),
        ui: { status: draft.status, version: draft.version, nodes: draft.nodes, edges: draft.edges },
        roadmapChanged: true,
      }
    },
  })
}

export function teacherRoadmapTools(_ctx: TurnCtx): ToolDef[] {
  return [readMaterialTool, createProposeRoadmapTool()]
}
