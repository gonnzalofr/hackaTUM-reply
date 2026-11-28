import { describe, expect, it } from 'vitest'
import { AnswerPayloadSchema } from '../shared/core'
import { canSubmitCheck, canSubmitSocratic, checkAnswer, reasoningOk, reasoningShortfall, socraticAnswer, type CheckDraft } from '../src/features/session/answer'

const STUCK = 'I tried the slope formula but I cannot see why the two points get closer'
const base: CheckDraft = { busy: false, dontKnow: false, picked: [], confidenceTouched: false, confidenceIndex: 2, thinking: '' }

describe("I don't know needs the student's reasoning", () => {
  it('cannot be sent empty, with one word, or with a mash of characters', () => {
    for (const thinking of ['', '   ', 'idk', 'no idea', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa']) {
      expect(canSubmitCheck({ ...base, dontKnow: true, thinking })).toBe(false)
      expect(checkAnswer({ ...base, dontKnow: true, thinking })).toBeNull()
    }
  })

  it('is sent as thinking with dontKnow once there is a sentence, and is a valid payload', () => {
    const a = checkAnswer({ ...base, dontKnow: true, thinking: `  ${STUCK}  ` })
    expect(a).toEqual({ dontKnow: true, thinking: STUCK })
    expect(AnswerPayloadSchema.safeParse(a).success).toBe(true)
  })

  it('does not need the confidence slider', () => {
    expect(canSubmitCheck({ ...base, dontKnow: true, thinking: STUCK, confidenceTouched: false })).toBe(true)
  })

  it('is never sent while a turn is running', () => {
    expect(canSubmitCheck({ ...base, busy: true, dontKnow: true, thinking: STUCK })).toBe(false)
  })

  it('counts the characters still missing', () => {
    expect(reasoningShortfall('abc')).toBe(17)
    expect(reasoningShortfall(STUCK)).toBe(0)
    expect(reasoningOk('three short words')).toBe(false)
  })

  it('works the same on the Socratic dock, where the one field holds the reasoning', () => {
    const d = { busy: false, dontKnow: true, text: 'stuck', confidenceTouched: false, confidenceIndex: 2 }
    expect(canSubmitSocratic(d)).toBe(false)
    expect(socraticAnswer({ ...d, text: STUCK })).toEqual({ dontKnow: true, thinking: STUCK })
  })
})

describe('a normal answer keeps the thinking optional', () => {
  const picked = { ...base, picked: ['b'], confidenceTouched: true }
  it('sends without thinking, and with it when given', () => {
    expect(checkAnswer(picked)).toEqual({ dontKnow: false, values: ['b'], confidence: 50 })
    expect(checkAnswer({ ...picked, thinking: ' because the slope grows ' })).toEqual({ dontKnow: false, values: ['b'], confidence: 50, thinking: 'because the slope grows' })
  })
  it('still needs a pick and the confidence', () => {
    expect(canSubmitCheck({ ...base, picked: ['b'] })).toBe(false)
    expect(canSubmitCheck({ ...base, confidenceTouched: true })).toBe(false)
  })
  it('Socratic still needs text and the confidence', () => {
    const d = { busy: false, dontKnow: false, text: 'a limit', confidenceTouched: false, confidenceIndex: 4 }
    expect(canSubmitSocratic(d)).toBe(false)
    expect(socraticAnswer({ ...d, confidenceTouched: true })).toEqual({ dontKnow: false, text: 'a limit', confidence: 90 })
  })
})
