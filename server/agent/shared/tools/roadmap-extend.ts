/**
 * `roadmap_extend`: add nodes to THIS student's roadmap overlay when a missing neighbouring idea blocks them.
 * The teacher-approved base is never touched; the overlay is additive, validated against the DAG, capped per base node
 * (MAX_OVERLAY_PER_NODE) and shown to the student with its reason. New (LearnHarness rewrites its whole plan; we do not).
 */
import { z } from 'zod'
import { NodeIdSchema } from '../../../../shared/core'
import { MAX_OVERLAY_PER_NODE } from '../../../../shared/roadmap'
import { defineTool } from '../../core/contracts'
import { invalidInput } from './ask-check'
import { PlanTreeError, validateOverlayExtension } from '../roadmap/plan-tree'

export const RoadmapExtendInputSchema = z.object({
  nodes: z
    .array(
      z.object({
        id: NodeIdSchema.describe('A NEW permanent lowercase slug (a-z, 0-9, hyphens)'),
        title: z.string().min(1).describe('Short title the student will see'),
        attachesTo: NodeIdSchema.describe('The existing roadmap node this one supports (it becomes its prerequisite neighbour)'),
        reason: z.string().min(1).describe('One sentence the student will read: why this idea is being added for them'),
      }),
    )
    .min(1)
    .max(MAX_OVERLAY_PER_NODE),
})

export const roadmapExtendTool = defineTool({
  name: 'roadmap_extend',
  description:
    "Add 1-2 missing neighbouring ideas to THIS student's roadmap, each attached to an existing node, with a reason the student will see. " +
    'Use it only when their answers on a node show a prerequisite they lack; the teacher-approved roadmap itself never changes. ' +
    `At most ${MAX_OVERLAY_PER_NODE} added nodes can hang under one base node; ids must be new; the result is checked as a DAG. Then teach the added idea.`,
  input: RoadmapExtendInputSchema,
  endsTurn: false,
  persistResult: true,
  async run(input, ctx) {
    const base = await ctx.store.getRoadmap(ctx.session.lectureId, 'published')
    if (!base) return invalidInput('roadmap_extend', ['this lecture has no published roadmap to extend'])
    const overlay = await ctx.store.getStudentOverlay(ctx.user.id, ctx.session.lectureId)
    let addedNodes
    try {
      addedNodes = validateOverlayExtension(base, overlay, input.nodes, ctx.now().toISOString())
    } catch (err) {
      if (err instanceof PlanTreeError) return invalidInput('roadmap_extend', [err.message])
      throw err
    }
    await ctx.store.saveStudentOverlay(ctx.user.id, ctx.session.lectureId, { ...overlay, addedNodes })
    const fresh = addedNodes.slice(overlay.addedNodes.length)
    return {
      model: JSON.stringify({
        ok: true,
        addedNodeIds: fresh.map((n) => n.id),
        reminder: 'These ids are now valid nodeId values for this student. Teach the added idea next, then return to the node it supports.',
      }),
      ui: { addedNodes: fresh },
      roadmapChanged: true,
    }
  },
})
