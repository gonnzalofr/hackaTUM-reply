import { fileURLToPath } from 'node:url'
import type { ContextBlock, ModeModule, TurnCtx } from '../../core/contracts'
import { teacherRoadmapTools } from './tools'

/** What the teacher has uploaded and the current draft / published roadmap, as a tail block. */
export async function teacherRoadmapContext(ctx: TurnCtx): Promise<ContextBlock[]> {
  const lectureId = ctx.session.lectureId
  const [lecture, docs, draft, published] = await Promise.all([
    ctx.store.getLecture(lectureId),
    ctx.store.listDocuments(lectureId),
    ctx.store.getRoadmap(lectureId, 'draft'),
    ctx.store.getRoadmap(lectureId, 'published'),
  ])
  const fmt = (r: typeof draft) =>
    r ? `version ${r.version}, nodes: ${r.nodes.map((n) => `${n.id}${n.isKey ? '*' : ''}`).join(', ')}; edges: ${r.edges.map((e) => `${e.from}->${e.to}`).join(', ') || 'none'}` : 'none'
  const lines = [
    `Lecture: ${lecture?.title ?? lectureId}`,
    `Uploaded files: ${docs.length ? docs.map((d) => `${d.filename} (${d.kind}, ${d.status})`).join('; ') : 'none yet: ask the teacher to upload the lecture material before drafting'}`,
    `Draft roadmap: ${fmt(draft)}  (* = key concept)`,
    `Published roadmap: ${fmt(published)}`,
  ]
  return [{ id: 'lecture_state', text: lines.join('\n') }]
}

export const teacherRoadmapMode: ModeModule = {
  id: 'teacher-roadmap',
  promptDir: fileURLToPath(new URL('./prompts', import.meta.url)),
  sharedPrompts: ['10-voice', '15-accuracy', '40-formatting', '45-untrusted-material'],
  tools: teacherRoadmapTools,
  context: teacherRoadmapContext,
}
