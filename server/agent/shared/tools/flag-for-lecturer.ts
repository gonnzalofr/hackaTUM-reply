/**
 * `flag_for_lecturer`: the tutor tells the lecturer that a student is stuck on a concept. Non-terminal, one open flag per
 * student and concept. The flag is the persisted tool call itself (no schema change, no card): `collectFlags` reads it back
 * from the session transcripts, for the tool's own duplicate check and for the teacher's report (`server/report/lecturer-signals.ts`).
 */
import { z } from 'zod'
import { NodeIdSchema, type NodeId, type SessionId, type UserId } from '../../../../shared/core'
import type { DataStore } from '../../../db/ports'
import { defineTool } from '../../core/contracts'
import { invalidInput, nodeIdProblem } from './ask-check'

export const FlagForLecturerInputSchema = z.object({
  nodeId: NodeIdSchema.describe('The roadmap concept the student is stuck on'),
  reason: z.string().trim().min(1).max(300).describe('One or two plain sentences for the lecturer: what the student could not do, after what support'),
  misconception: z.string().trim().max(300).nullish().describe('Optional: the wrong idea in the student\'s own words, quoted only if they really wrote it'),
})
export type FlagForLecturerInput = z.infer<typeof FlagForLecturerInputSchema>

export const FLAG_TOOL = 'flag_for_lecturer'

export interface LecturerFlag {
  studentId: UserId
  sessionId: SessionId
  nodeId: NodeId
  reason: string
  misconception: string | null
  at: string
}

/**
 * The accepted flags of a lecture, oldest first, at most one per student and concept (the first one wins).
 * A call counts only when it got a non-error result, so a rejected or interrupted call is not a flag.
 */
export async function collectFlags(store: DataStore, lectureId: string, only?: UserId | ReadonlySet<UserId>): Promise<LecturerFlag[]> {
  const wanted = (id: UserId) => only === undefined || (typeof only === 'string' ? id === only : only.has(id))
  const sessions = (await store.listSessionsForLecture(lectureId)).filter((s) => wanted(s.userId))
  const found: LecturerFlag[] = []
  for (const session of sessions) {
    const messages = await store.listMessages(session.id)
    const ok = new Set(messages.flatMap((m) => m.content.flatMap((b) => (b.type === 'tool_result' && !b.is_error ? [b.tool_use_id] : []))))
    for (const m of messages) {
      if (m.role !== 'assistant') continue
      for (const b of m.content) {
        if (b.type !== 'tool_use' || b.name !== FLAG_TOOL || !ok.has(b.id)) continue
        const input = FlagForLecturerInputSchema.safeParse(b.input)
        if (!input.success) continue
        found.push({ studentId: session.userId, sessionId: session.id, nodeId: input.data.nodeId, reason: input.data.reason, misconception: input.data.misconception ?? null, at: m.createdAt })
      }
    }
  }
  found.sort((a, b) => a.at.localeCompare(b.at))
  const seen = new Set<string>()
  return found.filter((f) => {
    const key = `${f.studentId}\u0000${f.nodeId}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

const scratchKey = (nodeId: string) => `flag_for_lecturer:${nodeId}`

export const flagForLecturerTool = defineTool({
  name: FLAG_TOOL,
  description:
    'Tell the lecturer, privately, that this student is stuck on a published roadmap concept (not one you added with roadmap_extend: flag the published concept it supports) even after your support. The student sees nothing. ' +
    'One flag per student and concept: a second call for the same concept is ignored. `reason` is one or two plain sentences; `misconception` (optional) is the wrong idea in the student\'s own words. ' +
    'It does not change the student\'s progress and does not end your turn: keep tutoring.',
  input: FlagForLecturerInputSchema,
  endsTurn: false,
  persistResult: true,
  async run(input, ctx) {
    if (!ctx.roadmap) return invalidInput(FLAG_TOOL, ['This lecture has no published roadmap, so there is no concept to flag.'])
    const problem = nodeIdProblem(ctx.roadmap, input.nodeId, FLAG_TOOL)
    if (problem) return invalidInput(FLAG_TOOL, [problem])
    // The lecturer's report lists the published roadmap only, so a flag on a node added for this student would vanish.
    const added = ctx.roadmap.nodes.find((n) => n.id === input.nodeId && n.origin === 'student')
    if (added) {
      const published = ctx.roadmap.edges.find((e) => e.to === added.id)?.from
      return invalidInput(FLAG_TOOL, [
        `"${added.id}" was added for this student and is not a published roadmap concept, so the lecturer's report cannot show it. Flag the published concept it supports${published ? ` ("${published}")` : ''} instead. Published ids: ${ctx.roadmap.nodes.filter((n) => n.origin === 'base').map((n) => n.id).join(', ')}.`,
      ])
    }
    const already =
      ctx.scratch.has(scratchKey(input.nodeId)) || (await collectFlags(ctx.store, ctx.session.lectureId, ctx.session.userId)).some((f) => f.nodeId === input.nodeId)
    if (already) return { model: `"${input.nodeId}" is already flagged for the lecturer for this student: nothing more to do. Keep tutoring.` }
    ctx.scratch.set(scratchKey(input.nodeId), true)
    return { model: `Flagged "${input.nodeId}" for the lecturer. The student is not told. Keep tutoring.` }
  },
})
