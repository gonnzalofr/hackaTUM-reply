/**
 * Tools of the `diagnose` mode (decision F1): multiple-choice questions across the roadmap, then `finish_diagnosis`,
 * which records one verdict per concept and suggests where to start. Code caps the round and checks the verdicts.
 */
import { FinishDiagnosisInputSchema, type FinishDiagnosisUi } from '../../../../shared/modes/diagnose'
import type { StoredMessage } from '../../../db/ports'
import { defineTool, type ToolDef, type TurnCtx } from '../../core/contracts'
import { askCheckTool, invalidInput, nodeIdProblem } from '../../shared/tools/ask-check'
import { readConceptNoteTool } from '../../shared/tools/read-concept-note'
import { readMaterialTool } from '../../shared/tools/read-material'
import { routeFromCheckIn } from './routing'

/** The most diagnostic questions one round may ask before it must finish. */
export const DIAGNOSE_QUESTION_CAP = 8

/** Diagnostic questions that went through (a call the tool rejected never happened). */
export function cleanDiagnoseQuestions(messages: readonly StoredMessage[]): number {
  const failed = new Set<string>()
  for (const row of messages) for (const b of row.content) if (b.type === 'tool_result' && b.is_error) failed.add(b.tool_use_id)
  let n = 0
  for (const row of messages) {
    if (row.role !== 'assistant' || row.mode !== 'diagnose') continue
    for (const b of row.content) if (b.type === 'tool_use' && b.name === 'ask_check' && !failed.has(b.id)) n++
  }
  return n
}

/** The round ended: a `finish_diagnosis` went through. */
export function diagnosisFinished(messages: readonly StoredMessage[]): boolean {
  const ok = new Set(messages.flatMap((r) => r.content.flatMap((b) => (b.type === 'tool_result' && !b.is_error ? [b.tool_use_id] : []))))
  return messages.some((r) => r.role === 'assistant' && r.content.some((b) => b.type === 'tool_use' && b.name === 'finish_diagnosis' && ok.has(b.id)))
}

/** `ask_check` with the round's cap in front of it, refused once the round has ended. */
const diagnoseAskCheck: ToolDef = {
  ...askCheckTool,
  async run(input, ctx) {
    const messages = await ctx.store.listMessages(ctx.session.id)
    if (diagnosisFinished(messages)) {
      return invalidInput('ask_check', ['The diagnostic round is finished. Point the student to the suggested start; they pick the mode.'])
    }
    if (cleanDiagnoseQuestions(messages) >= DIAGNOSE_QUESTION_CAP) {
      return invalidInput('ask_check', [`The diagnostic round has used its ${DIAGNOSE_QUESTION_CAP} questions. Call finish_diagnosis now, inferring the remaining verdicts.`])
    }
    return askCheckTool.run(input, ctx)
  },
}

export const finishDiagnosisTool = defineTool({
  name: 'finish_diagnosis',
  description:
    'End the diagnostic round: one verdict for EVERY roadmap concept (holds, shaky or unseen; inferred ones marked), with one line of evidence each, ' +
    'and optionally a concept to start with plus a card label (`reason`, at most 80 characters). Code picks the mode from the verdicts: Visual when a concept is unseen or shaky, Socratic when all hold. Ends your turn. ' +
    'The card shows the verdicts, so do not repeat them in your text.',
  input: FinishDiagnosisInputSchema,
  endsTurn: true,
  persistResult: true,
  async run(input, ctx) {
    const nodes = ctx.roadmap?.nodes ?? []
    if (nodes.length === 0) return invalidInput('finish_diagnosis', ['This lecture has no published roadmap, so there is nothing to diagnose.'])
    const problems: string[] = []
    const seen = new Set<string>()
    for (const v of input.verdicts) {
      const np = nodeIdProblem(ctx.roadmap, v.nodeId, 'finish_diagnosis')
      if (np) problems.push(np)
      if (seen.has(v.nodeId)) problems.push(`"${v.nodeId}" has more than one verdict: give each concept exactly one.`)
      seen.add(v.nodeId)
    }
    const missing = nodes.filter((n) => !seen.has(n.id)).map((n) => n.id)
    if (missing.length > 0) problems.push(`Every concept needs a verdict. Missing: ${missing.join(', ')}.`)
    if (input.suggestedNodeId) {
      const np = nodeIdProblem(ctx.roadmap, input.suggestedNodeId, 'finish_diagnosis')
      if (np) problems.push(np)
    }
    if (problems.length > 0) return invalidInput('finish_diagnosis', problems)

    const title = (id: string) => nodes.find((n) => n.id === id)?.title ?? id
    const ui: FinishDiagnosisUi = {
      verdicts: nodes.map((n) => {
        const v = input.verdicts.find((x) => x.nodeId === n.id)!
        return { nodeId: n.id, title: title(n.id), verdict: v.verdict, evidence: v.evidence, inferred: v.inferred }
      }),
      suggestion: routeFromCheckIn(nodes, input),
    }
    return { model: 'Verdicts recorded and shown to the student with the suggested start. End your turn; the student picks the mode.', ui }
  },
})

export function diagnoseTools(_ctx: TurnCtx): ToolDef[] {
  return [diagnoseAskCheck, readMaterialTool, readConceptNoteTool, finishDiagnosisTool]
}
