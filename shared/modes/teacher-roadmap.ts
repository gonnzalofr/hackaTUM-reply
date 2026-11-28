/**
 * FROZEN CONTRACT (Step 0): the `propose_roadmap` tool of the teacher-roadmap mode, v1.
 * Structured JSON (no Mermaid), validated as a DAG by the plan-tree validator on the server.
 * Draft only: the teacher edits and publishes through the UI, never the model.
 */
import { z } from 'zod'
import { RoadmapEdgeSchema, RoadmapNodeSchema } from '../roadmap'

export const ProposeRoadmapInputSchema = z.object({
  nodes: z.array(RoadmapNodeSchema).min(3).max(8).describe('3-8 high-level concepts for this lecture'),
  edges: z.array(RoadmapEdgeSchema).describe('Prerequisite edges: `from` is understood before `to`; no cycles'),
})
export type ProposeRoadmapInput = z.infer<typeof ProposeRoadmapInputSchema>
