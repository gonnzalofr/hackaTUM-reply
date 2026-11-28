/**
 * Question-pressure policy of the socratic mode (`QuestionPressurePolicy`, see core/contracts.ts).
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * From the student's answers on the current node only (accuracy, no emotion guessing): the engagement estimate
 * (85% sweet spot, server/socratic/engagement.ts) and the 1-10 difficulty target (server/socratic/difficulty.ts).
 *   frustration → ease_off       (easier follow-ups, warm tone)
 *   sweet spot  → steady
 *   boredom     → push_harder    (harder follow-ups)
 *   all foundational questions answered and the last answer right → ready_to_advance
 * Nodes without the professor's foundational questions, or with no answers yet: no directive.
 */
import { foundationalFor } from '../../../socratic/foundational'
import type { QuestionPressurePolicy } from '../../core/contracts'
import { socraticNodeState } from './state'

export const socraticPressure: QuestionPressurePolicy = (input) => {
  const nodeId = input?.currentNodeId
  if (!nodeId) return null
  const lesson = foundationalFor(input.lectureId, nodeId)
  if (!lesson) return null
  const s = socraticNodeState(lesson, input.recentAnswers)
  if (s.history.length === 0) return null

  const meta = {
    zone: s.engagement.zone,
    level: s.engagement.level,
    successRate: Math.round(s.engagement.successRate * 100) / 100,
    targetDifficulty: s.targetDifficulty,
  }
  const score = `${s.engagement.correct} of ${s.engagement.answered} right on this node`

  if (!s.nextFoundational && !s.lastWrong) {
    return {
      level: 'ready_to_advance',
      instruction: `Every foundational question on ${nodeId} is answered and the last answer was right (${score}). Move to the next roadmap node.`,
      meta,
    }
  }
  if (s.engagement.zone === 'frustration') {
    return {
      level: 'ease_off',
      instruction: `The student is struggling (${score}). Acknowledge that this one is tricky, keep the tone warm, and make the next follow-up a smaller step: difficulty ${s.targetDifficulty} of 10.`,
      meta,
    }
  }
  if (s.engagement.zone === 'boredom') {
    return {
      level: 'push_harder',
      instruction: `The student is finding this easy (${score}). Any follow-up should be harder: difficulty ${s.targetDifficulty} of 10. Do not re-drill what they hold.`,
      meta,
    }
  }
  return { level: 'steady', instruction: `The student is in the sweet spot (${score}). Keep follow-ups at difficulty ${s.targetDifficulty} of 10.`, meta }
}
