/** Model-facing texts of the practice protocol. Ported from LearnHarness `CONCLUDE_ACK_TEXT` / `NEXT_PROBLEM_TEXT` (src/core/contracts/chat.ts, AGPL-3.0). */

/** The `conclude_problem` result: the turn ends after the closing words; the next problem waits for the go-ahead. */
export const CONCLUDE_ACK_TEXT =
  "Problem concluded. Say your closing words about the student's work if useful, then END YOUR TURN: no further tool calls. The next problem is NEVER posed here: it waits for the student's explicit go-ahead (a *Next problem* message, or their own words asking for the next one). Between problems, answer their questions about the concluded one."

/** The `pose_exam_problem` result (persisted): the student's replies arrive as ordinary messages until conclude. */
export const POSE_ACK_TEXT =
  "Problem posed: the turn ends here; the student's working and answers arrive as ordinary messages until you conclude it."

/**
 * The student's explicit move-on signal: the core writes this as the user message for a `{ type: 'next' }` turn.
 * (Exported for the core owner; the model reads it and poses, or wraps up if the arc is complete.)
 */
export const NEXT_PROBLEM_TEXT =
  "[NEXT PROBLEM] — the student's explicit go-ahead: pose the next problem now per the selection rules, or wrap the session in text if the arc is complete."
