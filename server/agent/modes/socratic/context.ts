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
import { explanationContext } from './explain'
import { MAX_FOLLOWUPS, socraticNodeState, type SocraticNodeState } from './state'

/**
 * The tutor directive for this node, from the full node history (the same state as the tool and the target):
 * move on when the node is done or its follow-ups are spent, else ease off / steady / push harder by engagement.
 */
/**
 * Added to every directive that keeps a wrong answer open (follow-up budget not spent): code, not the model's
 * reading of the stance, says that "I don't know" and "just tell me" are not reveal exceptions, and that the turn
 * ends on a card (the dock cannot answer a question written in text).
 */
export const NO_REVEAL_NOTE =
  ' Reveal nothing: do not state or explain the answer, not even when the student says "I don\'t know" or asks to be told. Take a smaller step: one short warm sentence, then call ask_socratic (source "followup") in this same turn. Never end the turn on a question written in text. Only a tool result that tells you to explain and move on overrides this.'

/** The tail block is the line the model reads last: it names this node's internal terms there, so the ban on saying them sits there too. */
export const STUDENT_WORDS_NOTE =
  'In your text to the student say "the next question" and the topic\'s own name. Never "foundational", "node", "follow-up", or the position of the question ("the second one"): the card shows their progress.'

export function socraticDirective(s: SocraticNodeState): string {
  const base = socraticDirectiveBase(s)
  return s.lastWrong && s.followUpsSinceFoundational < MAX_FOLLOWUPS ? base + NO_REVEAL_NOTE : base
}

function socraticDirectiveBase(s: SocraticNodeState): string {
  const score = `${s.engagement.correct} of ${s.engagement.answered} right on this node`
  if (!s.nextFoundational && !s.lastWrong) return `Directive: move on. Every foundational question here is answered and the last answer was right (${score}); go to the next roadmap node.`
  // The second reveal exception: after MAX_FOLLOWUPS follow-ups without a right answer, reveal the answer to the
  // foundational question they were about, with the professor's explanation (not model-written), then move on.
  if (s.lastWrong && s.followUpsSinceFoundational >= MAX_FOLLOWUPS) {
    const q = s.lastFoundational
    const reveal = q
      ? ` Now reveal the answer to the foundational question "${q.stem}": the correct option is "${q.options.find((o) => o.correct)?.text}". Explain it with the professor's explanation: ${q.explanation ?? ''} Say it warmly, as the resolution, not as a failure.`
      : ' Explain the idea briefly and warmly.'
    const then = s.nextFoundational
      ? ` Then serve the next foundational question (questionId "${s.nextFoundational.id}") with ask_socratic in this same turn; never end on a question written in text.`
      : ' Then go to the next roadmap node.'
    return `Directive: explain and move on. ${MAX_FOLLOWUPS} follow-ups did not get a right answer (${score}).${reveal}${then}`
  }
  if (s.history.length === 0) return 'Directive: start with the first foundational question.'
  if (s.engagement.zone === 'frustration') return `Directive: ease off. The student is struggling (${score}): acknowledge that this one is tricky, keep the tone warm, and make any follow-up a smaller step (difficulty ${s.targetDifficulty} of 10).`
  if (s.engagement.zone === 'boredom') return `Directive: push harder. The student finds this easy (${score}): any follow-up should be harder (difficulty ${s.targetDifficulty} of 10); do not re-drill what they hold.`
  return `Directive: steady. The student is in the sweet spot (${score}): keep follow-ups at difficulty ${s.targetDifficulty} of 10.`
}

/**
 * When the current node has no foundational question left: the next roadmap node (after this one, then wrapping to
 * earlier ones) that still has an unanswered one, with what the tutor needs to serve it, so it never guesses an id.
 */
async function nextNodeBrief(ctx: TurnCtx, nodeId: string): Promise<string> {
  const nodes = ctx.roadmap?.nodes ?? []
  const at = nodes.findIndex((n) => n.id === nodeId)
  const order = [...nodes.slice(at + 1), ...nodes.slice(0, Math.max(at, 0))]
  const answers = await ctx.store.listAnswers({ studentId: ctx.user.id, lectureId: ctx.session.lectureId })
  for (const n of order) {
    const lesson = foundationalFor(ctx.session.lectureId, n.id)
    const first = lesson ? socraticNodeState(lesson, answers).nextFoundational : null
    if (!lesson || !first) continue
    return [
      `Next node with foundational questions left: nodeId "${n.id}" (${lesson.name}), first questionId "${first.id}". Serve it with ask_socratic (source "foundational") once this node is wrapped up.`,
      `That node's key concept (the professor's): ${lesson.keyConcept}`,
      "That node's known misconceptions (id: the wrong belief | why it is wrong, for you only):",
      ...lesson.misconceptions.map((m) => `- ${m.id}: ${m.text} | ${m.correction}`),
    ].join('\n')
  }
  return 'No other roadmap node has foundational questions left: wrap up the node and say the Socratic round is done.'
}

/** The node this turn is about: the current one, else the first roadmap node that has the professor's foundational questions. */
function turnNodeId(ctx: TurnCtx): string | null {
  const current = ctx.roadmap?.currentNodeId ?? ctx.session.currentNodeId
  return current ?? ctx.roadmap?.nodes.find((n) => foundationalFor(ctx.session.lectureId, n.id))?.id ?? null
}

export async function socraticNodeContext(ctx: TurnCtx): Promise<ContextBlock[]> {
  // The professor's approved questions are loaded once at the start of the turn (server/agent/core/run-turn.ts).
  const current = ctx.roadmap?.currentNodeId ?? ctx.session.currentNodeId
  const nodeId = turnNodeId(ctx)
  if (!nodeId) return [{ id: 'socratic_node', text: 'No roadmap node has foundational questions from the professor: teach in prose, or use ask_check.' }]
  const lesson = foundationalFor(ctx.session.lectureId, nodeId)
  if (!lesson) return [{ id: 'socratic_node', text: `Node ${nodeId} has no foundational questions from the professor: teach it in prose, or use ask_check.` }]

  const answers = await ctx.store.listAnswers({ studentId: ctx.user.id, lectureId: ctx.session.lectureId, nodeId })
  const s = socraticNodeState(lesson, answers)
  const done = s.answeredFoundational.size
  const start = !current && s.nextFoundational
    ? `The session is just starting. Start now, in this turn: one short welcoming sentence, then call ask_socratic with nodeId "${nodeId}", source "foundational", questionId "${s.nextFoundational.id}". Do not offer a choice of modes: the student chose this one.`
    : null
  const next = s.nextFoundational
    ? `Next foundational question: questionId "${s.nextFoundational.id}" (${done + 1} of ${lesson.pool.length}).`
    : `All ${lesson.pool.length} foundational questions are answered.`
  const afterNode = s.nextFoundational ? null : await nextNodeBrief(ctx, nodeId)
  const followups = s.lastWrong
    ? `The last answer was wrong: ${MAX_FOLLOWUPS - s.followUpsSinceFoundational} follow-up(s) left before the next foundational question${s.student.pickedMisconception ? `; the student holds ${s.student.pickedMisconception.id}` : ''}.`
    : 'The last answer was right (or none yet): no follow-up now; serve the next foundational question.'
  const lines = [
    `Node: ${nodeId} (${lesson.name})`,
    `Key concept (the professor's): ${lesson.keyConcept}`,
    'Known misconceptions (id: the wrong belief | why it is wrong, for you only):',
    ...lesson.misconceptions.map((m) => `- ${m.id}: ${m.text} | ${m.correction}`),
    next,
    STUDENT_WORDS_NOTE,
    ...(afterNode ? [afterNode] : []),
    followups,
    `Student state: ${s.engagement.zone.replace('_', ' ')}${s.engagement.level === 'none' ? '' : ` (${s.engagement.level})`}, ${s.engagement.correct} of ${s.engagement.answered} right on this node. Target difficulty for a follow-up: ${s.targetDifficulty} of 10 (±1).`,
    start ?? socraticDirective(s),
    DIFFICULTY_SCALE,
  ]
  return [{ id: 'socratic_node', text: lines.join('\n') }]
}

/** The socratic mode's tail: the shared roadmap `<state_update>`, `<socratic_node>`, and `<socratic_explanation>` on an "Explain my thinking" turn. */
export async function socraticContext(ctx: TurnCtx): Promise<ContextBlock[]> {
  const explained = await explanationContext(ctx, turnNodeId(ctx))
  return [...(await roadmapContext(ctx)), ...(await socraticNodeContext(ctx)), ...(explained ? [explained] : [])]
}
