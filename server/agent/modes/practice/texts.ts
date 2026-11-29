/** What the model reads back from the practice tools. The wording is ours. */

/** Stored as the pose's tool_result: the problem is on screen and the student's replies follow as normal messages. */
export const POSE_ACK_TEXT = 'Problem posed.'

/** Result of `conclude_problem`. The reveal is shown to the student by the card, not by the model. */
export const CONCLUDE_ACK_TEXT =
  "Problem concluded. The student now sees your verdict and the model solution on their screen. END YOUR TURN: do not repeat the solution, and do not pose another problem until the student asks for the next one."

/**
 * The hint-ladder rung ids (R0 to R5) are the tutor's own bookkeeping: they live in the `rung` field and never in text the student reads.
 * Only rung context is stripped ("one R0 nudge" becomes "one nudge", "the rung R3" and "(rung R3)" go), so real text such as
 * "the plane R2" or "R0, then R1" is kept. Math between dollar signs is left alone.
 */
export function withoutRungNames(text: string): string {
  return text
    .split(/(\$\$[\s\S]*?\$\$|\$[^$\n]*\$)/)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part
            .replace(/\(\s*(?:the\s+)?(?:rung|hint|nudge)\s+R[0-5]\s*\)/gi, '')
            .replace(/\b(?:the\s+)?rung\s+R[0-5]\b/gi, '')
            .replace(/\b(hint|nudge)\s+R[0-5]\b/gi, '$1')
            .replace(/\bR[0-5]\s+(?=(?:hint|nudge|rung)s?\b)/gi, '')
            .replace(/[ \t]{2,}/g, ' ')
            .replace(/[ \t]+([,.;:!?)])/g, '$1')
            .replace(/([,;:])\s*(?=[.!?])/g, '')
            .replace(/(^|\n)[ \t]*[,;:]\s*/g, '$1'),
    )
    .join('')
}
