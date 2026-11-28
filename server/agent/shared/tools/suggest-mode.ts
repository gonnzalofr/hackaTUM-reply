/**
 * `suggest_mode` (decision F2): the tutor proposes another mode with a one-click card; the student decides, the
 * tutor never switches. Terminal (the card is the last thing in the message; the result is stored and the next turn continues from it), at most one per turn, never while a practice problem is open.
 */
import { SuggestModeInputSchema } from '../../../../shared/modes/diagnose'
import type { SuggestedAction } from '../../../../shared/core'
import { defineTool } from '../../core/contracts'
import { foldPractice } from '../../modes/practice/gate'
import { invalidInput, nodeIdProblem } from './ask-check'

const SCRATCH_KEY = 'suggest_mode.used'

export const suggestModeTool = defineTool({
  name: 'suggest_mode',
  description:
    'Show the student a one-click card suggesting another mode (visual, socratic or practice), optionally for one concept. ' +
    'The student decides; you never switch for them. It ends your turn: write everything you have to say before it, and call it last. At most one per turn; the mode must differ from the current one; not while a practice problem is open. ' +
    '`reason` is the card label (at most 80 characters).',
  input: SuggestModeInputSchema,
  endsTurn: true,
  persistResult: true,
  async run(input, ctx) {
    const problems: string[] = []
    if (input.mode === ctx.mode) problems.push(`The student is already in ${input.mode} mode: suggest a different mode, or none.`)
    if (input.nodeId) {
      const np = nodeIdProblem(ctx.roadmap, input.nodeId, 'suggest_mode')
      if (np) problems.push(np)
    }
    if (ctx.scratch.has(SCRATCH_KEY)) problems.push('A mode card was already shown this turn: one per turn.')
    if (ctx.mode === 'practice' && foldPractice(await ctx.store.listMessages(ctx.session.id)).active) {
      problems.push('A practice problem is open: conclude it before suggesting another mode.')
    }
    if (problems.length > 0) return invalidInput('suggest_mode', problems)
    ctx.scratch.set(SCRATCH_KEY, true)
    const ui: SuggestedAction = { label: input.reason, switchTo: input.mode, ...(input.nodeId ? { nodeId: input.nodeId } : {}) }
    return { model: 'The card is shown; the student decides. Do not repeat the suggestion if they ignore it.', ui }
  },
})
