import { fileURLToPath } from 'node:url'
import type { ContextBlock, ModeModule, TurnCtx } from '../../core/contracts'
import { roadmapContext } from '../../shared/roadmap/context'
import { deriveNodeStates } from '../../shared/roadmap/status'
import { loadExamBank, practisedBankIds, seenBankIds } from './exam-bank'
import { foldPractice } from './gate'
import { practiceTools } from './tools'

const STATEMENT_CAP = 1500
const BANK_CAP = 40

/**
 * Session facts arrive as tail blocks, never in the system prompt (which stays byte-stable): the exam bank (never the
 * teacher solutions), the outcomes so far (for selection and retests) and, while a problem is active, its teacher
 * solution as a server-only reference.
 */
export async function practiceContext(ctx: TurnCtx): Promise<ContextBlock[]> {
  const [bank, messages] = await Promise.all([loadExamBank(ctx.store, ctx.session.lectureId), ctx.store.listMessages(ctx.session.id)])
  const { active, history } = foldPractice(messages)
  // The roadmap block first, as in the other teaching modes: pose_exam_problem's nodeId must be an id the tutor saw.
  const blocks: ContextBlock[] = [...(await roadmapContext(ctx))]
  blocks.push({
    id: 'exam_bank',
    text: bank.length
      ? bank
          .slice(0, BANK_CAP)
          .map((q) => `[${q.id}]${q.topics?.length ? ` topics: ${q.topics.join(', ')};` : ''}${q.points !== undefined ? ` points: ${q.points};` : ''}\n${q.statement.slice(0, STATEMENT_CAP)}`)
          .join('\n\n')
      : 'The exam bank is empty: no past exam has been uploaded for this lecture. Say so and do not pose anything.',
  })
  const seen = seenBankIds(bank, messages)
  const practised = practisedBankIds(messages)
  if (seen.size > 0 || practised.size > 0) {
    const parts = [
      seen.size > 0 ? `The student already answered these bank questions as question cards earlier in this session: ${[...seen].join(', ')}.` : '',
      practised.size > 0 ? `Already practised in this session: ${[...practised].join(', ')}.` : '',
    ].filter(Boolean)
    blocks.push({ id: 'already_seen', text: `${parts.join(' ')} Pose a different one; code refuses a repeat of a question they met as a card while a fresh one is left.` })
  }
  blocks.push({
    id: 'session_outcomes',
    text: history.length
      ? history.map((h) => `${h.examQuestionId}: ${h.outcome}, rung ${h.rung ?? 'none'}, miss ${h.missClass ?? 'none'}${h.retest ? ', MARKED FOR RETEST' : ''}`).join('\n')
      : 'No problem concluded yet in this session.',
  })
  if (active) {
    const teacher = bank.find((q) => q.id === active.examQuestionId)?.teacherSolution
    blocks.push({
      id: 'active_problem',
      text: `Active problem: ${active.examQuestionId}.${teacher ? ` Teacher's solution (reference only, never reveal before conclude; yours must agree with it):\n${teacher}` : ' The bank has no teacher solution for it.'}`,
    })
  }
  return blocks
}

export const practiceMode: ModeModule = {
  id: 'practice',
  promptDir: fileURLToPath(new URL('./prompts', import.meta.url)),
  sharedPrompts: ['10-voice', '15-accuracy', '40-formatting', '45-untrusted-material'],
  tools: practiceTools,
  derive: deriveNodeStates,
  context: practiceContext,
}
