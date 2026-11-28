/**
 * What a question's dock may submit, as pure rules. "I don't know" is always an option, but it is not an exit: the
 * student must say where they get stuck, and that text travels as `thinking` with `dontKnow: true`, which is what lets
 * the tutor find what is unclear. A normal answer keeps the thinking optional.
 */
import { CONFIDENCE_STOPS, type AnswerPayload } from '@shared/core'

/** "Reasonable amount of text": a sentence's worth, not a single word or a keyboard mash. */
export const MIN_REASONING_CHARS = 20
export const MIN_REASONING_WORDS = 3

export function reasoningOk(text: string): boolean {
  const t = text.trim()
  return t.length >= MIN_REASONING_CHARS && t.split(/\s+/).length >= MIN_REASONING_WORDS
}

/** Characters still missing, for the quiet counter next to Submit (0 once the words rule is the only one left). */
export function reasoningShortfall(text: string): number {
  return Math.max(0, MIN_REASONING_CHARS - text.trim().length)
}

export interface CheckDraft {
  busy: boolean
  dontKnow: boolean
  picked: readonly string[]
  confidenceTouched: boolean
  confidenceIndex: number
  thinking: string
}

export function canSubmitCheck(d: CheckDraft): boolean {
  if (d.busy) return false
  if (d.dontKnow) return reasoningOk(d.thinking)
  return d.picked.length > 0 && d.confidenceTouched
}

export function checkAnswer(d: CheckDraft): AnswerPayload | null {
  if (!canSubmitCheck(d)) return null
  const thinking = d.thinking.trim()
  if (d.dontKnow) return { dontKnow: true, thinking }
  return { dontKnow: false, values: [...d.picked], confidence: CONFIDENCE_STOPS[d.confidenceIndex]!, ...(thinking ? { thinking } : {}) }
}

export interface SocraticDraft {
  busy: boolean
  dontKnow: boolean
  /** The answer field; with "I don't know" the same field holds where the student is stuck. */
  text: string
  confidenceTouched: boolean
  confidenceIndex: number
}

export function canSubmitSocratic(d: SocraticDraft): boolean {
  if (d.busy) return false
  if (d.dontKnow) return reasoningOk(d.text)
  return d.text.trim().length > 0 && d.confidenceTouched
}

export function socraticAnswer(d: SocraticDraft): AnswerPayload | null {
  if (!canSubmitSocratic(d)) return null
  const text = d.text.trim()
  if (d.dontKnow) return { dontKnow: true, thinking: text }
  return { dontKnow: false, text, confidence: CONFIDENCE_STOPS[d.confidenceIndex]! }
}
