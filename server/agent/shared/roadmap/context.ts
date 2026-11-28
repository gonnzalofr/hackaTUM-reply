/** The `<state_update>` tail block every teaching mode adds: the live roadmap, node states and the struggle signal. */
import type { ContextBlock, TurnCtx } from '../../core/contracts'
import { struggleSignal } from './status'

export async function roadmapContext(ctx: TurnCtx): Promise<ContextBlock[]> {
  const rm = ctx.roadmap
  if (!rm) return [{ id: 'state_update', text: 'This session has no published roadmap: there are no node ids; omit nodeId-bound claims.' }]
  const current = rm.currentNodeId ?? ctx.session.currentNodeId
  const lines = rm.nodes.map((n) => {
    const flags = [n.isKey ? 'key' : null, n.origin === 'student' ? `added for this student: ${n.reason ?? ''}` : null].filter(Boolean).join('; ')
    return `- ${n.id} [${n.state}]${n.id === current ? ' <- current' : ''}: ${n.title}${flags ? ` (${flags})` : ''}${n.summary ? ` — ${n.summary}` : ''}`
  })
  const edges = rm.edges.map((e) => `${e.from} -> ${e.to}`).join(', ')
  const out = [`Roadmap (version ${rm.version}); current node: ${current ?? 'none yet'}`, ...lines, `Prerequisite edges (from before to): ${edges || 'none'}`]
  if (current) {
    const answers = await ctx.store.listAnswers({ studentId: ctx.user.id, lectureId: ctx.session.lectureId, nodeId: current })
    const s = struggleSignal(answers, current)
    out.push(`Evidence on ${current}: ${s.answered} answered, ${s.wrong} wrong (${s.wrongConfident} at confidence >= 70), ${s.dontKnow} "I don't know".`)
  }
  return [{ id: 'state_update', text: out.join('\n') }]
}
