/**
 * Short cheering lines on the Socratic card. Code picks them from the verdict, so they appear every time, add no
 * delay and can never hint at an answer. A line must stay true for any student and question: no claims about how
 * hard a question is, how others did, how well someone reasoned (a right answer may be a guess) or what they did before this answer.
 * Hand-written interface text, not model replies (the tutor's own voice stays dry: shared prompt 10-voice).
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 */
export type CheerMoment = 'right' | 'right_followup' | 'wrong' | 'wrong_followup' | 'followup_open'

export const CHEERS: Record<CheerMoment, readonly string[]> = {
  right: ['Nice work!', 'Well done, keep it going.', 'That’s it. Nicely done.'],
  right_followup: ['You got this one.', 'Yes, that’s the one.', 'Nicely done on this one.'],
  wrong: ['Good try. A miss shows what to work on next.', 'Glad you had a go.', 'No worries, that’s what this practice is for.'],
  wrong_followup: ['You’re still in it. Every attempt counts.', 'Keep going. Each try shows what to look at next.', 'Thanks for giving this one a go.'],
  followup_open: ['One more angle on this. Take your time.', 'Another go at the same idea. You’ve got this.', 'A fresh way in. No rush.'],
}

/** The same question always gets the same line (no flicker on re-render); different questions vary. */
export function cheer(moment: CheerMoment, seed: string): string {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return CHEERS[moment][h % CHEERS[moment].length]!
}
