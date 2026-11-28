/** What the model reads back from the practice tools. The wording is ours. */

/** Stored as the pose's tool_result: the problem is on screen and the student's replies follow as normal messages. */
export const POSE_ACK_TEXT = 'Problem posed.'

/** Result of `conclude_problem`. The reveal is shown to the student by the card, not by the model. */
export const CONCLUDE_ACK_TEXT =
  "Problem concluded. The student now sees your verdict and the model solution on their screen. END YOUR TURN: do not repeat the solution, and do not pose another problem until the student asks for the next one."
