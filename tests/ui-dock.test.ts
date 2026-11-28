import { describe, expect, it } from 'vitest'
import { dockState } from '../src/features/session/dock'
import type { Item } from '../src/features/session/transcript'

const card = (name: string, state: 'pending' | 'answered' | 'dismissed', id = name): Item => ({
  id,
  role: 'assistant',
  blocks: [{ kind: 'tool_card', toolUseId: id, name, ui: { q: id }, state }],
})
const text: Item = { id: 't', role: 'assistant', blocks: [{ kind: 'text', text: 'hello' }] }

describe('dockState', () => {
  it('shows the composer when nothing is open', () => {
    expect(dockState([], 'diagnose')).toEqual({ kind: 'composer' })
    expect(dockState([text, card('show_visual', 'answered')], 'visual')).toEqual({ kind: 'composer' })
  })

  it('moves an open question into the dock, whichever tool asked it', () => {
    expect(dockState([text, card('ask_check', 'pending', 'c1')], 'visual')).toEqual({ kind: 'question', toolUseId: 'c1', tool: 'ask_check', ui: { q: 'c1' } })
    expect(dockState([card('ask_socratic', 'pending', 's1')], 'socratic')).toMatchObject({ kind: 'question', tool: 'ask_socratic' })
  })

  it('returns to the composer once the question is answered or dismissed', () => {
    expect(dockState([card('ask_check', 'answered')], 'visual')).toEqual({ kind: 'composer' })
    expect(dockState([card('ask_check', 'dismissed')], 'socratic')).toEqual({ kind: 'composer' })
  })

  it('takes the latest of two pending questions', () => {
    expect(dockState([card('ask_check', 'pending', 'old'), card('ask_check', 'pending', 'new')], 'visual')).toMatchObject({ toolUseId: 'new' })
  })

  it('Practice: the answer panel while a problem is open, "Next problem" once it is concluded or none was posed', () => {
    expect(dockState([card('pose_exam_problem', 'pending')], 'practice')).toEqual({ kind: 'practice-answer' })
    expect(dockState([card('pose_exam_problem', 'answered'), card('conclude_problem', 'answered')], 'practice')).toEqual({ kind: 'next-problem' })
    expect(dockState([], 'practice')).toEqual({ kind: 'next-problem' })
  })

  it('a pending question wins over Practice, and a pending problem outside Practice is ignored', () => {
    expect(dockState([card('pose_exam_problem', 'pending'), card('ask_check', 'pending')], 'practice')).toMatchObject({ kind: 'question' })
    expect(dockState([card('pose_exam_problem', 'pending')], 'visual')).toEqual({ kind: 'composer' })
  })
})
