/**
 * Text helpers the Socratic pipeline shares. They lived in the Teach Kai prototype (server/assess.ts and
 * server/llm.ts), which the Phase 0 skeleton deletes; copied here unchanged so this folder stands alone.
 */

const words = (s: string) =>
  s.toLowerCase().replace(/[^\p{L}\p{N}|]+/gu, ' ').trim()

/** Lower-case, punctuation-free, single-spaced text: the one normaliser for all text comparisons. */
export const normaliseText = words

/** True if `followUp` gives away the content of `claimText`. */
export function leaksClaim(followUp: string, claimText: string): boolean {
  const f = words(followUp)
  const c = words(claimText)
  if (c.length > 0 && f.includes(c)) return true
  const content = [...new Set(c.split(' ').filter((w) => w.length > 3))]
  if (content.length < 5) return false
  const fw = new Set(f.split(' '))
  const overlap = content.filter((w) => fw.has(w)).length / content.length
  return overlap >= 0.6
}

/** True if `evidence` is a verbatim (normalised) quote from `transcript`. */
export function evidenceInTranscript(evidence: string | null, transcript: string): boolean {
  if (!evidence) return false
  const e = words(evidence)
  return e.length > 0 && words(transcript).includes(e)
}

/**
 * Student and generated text goes into XML-style prompt tags. Swap the angle brackets for their
 * fullwidth look-alikes so the text can never close a tag; normaliseText strips both forms, so quotes still match.
 */
export function escapeTagText(s: string): string {
  return s.replace(/</g, '＜').replace(/>/g, '＞')
}
