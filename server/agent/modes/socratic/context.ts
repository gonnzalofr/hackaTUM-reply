/**
 * `<socratic_node>`: the tail block that tells the model, for the current node, what the professor wants
 * (key concept, known misconceptions), which foundational question comes next, and the student's state.
 * Derived from stored answers every turn; never set by the model.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 */
import { DIFFICULTY_SCALE } from '../../../socratic/difficulty'
import { foundationalFor } from '../../../socratic/foundational'
import type { ContextBlock, TurnCtx } from '../../core/contracts'
import { roadmapContext } from '../../shared/roadmap/context'
import { MAX_FOLLOWUPS, socraticNodeState } from './state'

export async function socraticNodeContext(ctx: TurnCtx): Promise<ContextBlock[]> {
  const nodeId = ctx.roadmap?.currentNodeId ?? ctx.session.currentNodeId
  if (!nodeId) return [{ id: 'socratic_node', text: 'No current node yet: start with the first roadmap node that has foundational questions.' }]
  const lesson = foundationalFor(ctx.session.lectureId, nodeId)
  if (!lesson) return [{ id: 'socratic_node', text: `Node ${nodeId} has no foundational questions from the professor: teach it in prose, or use ask_check.` }]

  const answers = await ctx.store.listAnswers({ studentId: ctx.user.id, lectureId: ctx.session.lectureId, nodeId })
  const s = socraticNodeState(lesson, answers)
  const done = s.answeredFoundational.size
  const next = s.nextFoundational
    ? `Next foundational question: questionId "${s.nextFoundational.id}" (${done + 1} of ${lesson.pool.length}).`
    : `All ${lesson.pool.length} foundational questions are answered.`
  const followups = s.lastWrong
    ? `The last answer was wrong: ${MAX_FOLLOWUPS - s.followUpsSinceFoundational} follow-up(s) left before the next foundational question${s.student.pickedMisconception ? `; the student holds ${s.student.pickedMisconception.id}` : ''}.`
    : 'The last answer was right (or none yet): no follow-up now; serve the next foundational question.'
  const lines = [
    `Node: ${nodeId} (${lesson.name})`,
    `Key concept (the professor's): ${lesson.keyConcept}`,
    'Known misconceptions (id: the wrong belief | why it is wrong, for you only):',
    ...lesson.misconceptions.map((m) => `- ${m.id}: ${m.text} | ${m.correction}`),
    next,
    followups,
    `Student state: ${s.engagement.zone.replace('_', ' ')}${s.engagement.level === 'none' ? '' : ` (${s.engagement.level})`}, ${s.engagement.correct} of ${s.engagement.answered} right on this node. Target difficulty for a follow-up: ${s.targetDifficulty} of 10 (±1).`,
    DIFFICULTY_SCALE,
  ]
  return [{ id: 'socratic_node', text: lines.join('\n') }]
}

/** The socratic mode's tail: the shared roadmap `<state_update>` plus `<socratic_node>`. */
export async function socraticContext(ctx: TurnCtx): Promise<ContextBlock[]> {
  return [...(await roadmapContext(ctx)), ...(await socraticNodeContext(ctx))]
}
