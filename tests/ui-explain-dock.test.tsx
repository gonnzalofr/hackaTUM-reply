/** "Explain my thinking" in the dock: when it is offered, when it is nudged, and that it sends the marked text message. */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { EXPLAIN_PREFIX } from '../shared/modes/socratic'
import { explainMessage, explainOffer } from '../src/features/session/dock'
import { Dock, type DockProps } from '../src/features/session/Dock'
import type { Item } from '../src/features/session/transcript'

const grade = (correct: boolean) => ({ correct, selected: ['x'], correctAnswer: [], explanation: '' })
const answered = (id: string, correct: boolean, nodeId = 'n1'): Item => ({
  id,
  role: 'assistant',
  blocks: [{ kind: 'tool_card', toolUseId: id, name: 'ask_socratic', ui: { source: 'foundational', nodeId, question: 'q', options: [] }, state: 'answered', grade: grade(correct) }],
})

const said = (id: string, text: string): Item => ({ id, role: 'user', blocks: [{ kind: 'text', text }] })

describe('explainOffer: once per wrong answer, and only for the same concept', () => {
  it('is quiet once the student has explained, and the nudge does not reopen; a new wrong answer offers again', () => {
    const explained = [answered('a', false), answered('b', false), said('u', EXPLAIN_PREFIX + 'my words')]
    expect(explainOffer(explained, 'n1')).toBe('none')
    expect(explainOffer([...explained, answered('c', false)], 'n1')).toBe('nudge')
    expect(explainOffer([answered('a', false), said('u', 'a plain message')], 'n1')).toBe('offer')
  })

  it('is quiet when the pending question is about another concept than the last graded one', () => {
    expect(explainOffer([answered('a', false, 'n1')], 'other')).toBe('none')
    expect(explainOffer([answered('a', false, 'n1')], null)).toBe('none')
  })

  it('sends the explanation with the concept of the answer it explains, so another roadmap focus cannot ride along', () => {
    expect(explainMessage('my words', 'n1')).toEqual({ text: EXPLAIN_PREFIX + 'my words', nodeId: 'n1' })
  })
})

describe('explainOffer', () => {
  it('offers after one wrong answer, nudges after two in a row, and is quiet after a right one or before any', () => {
    expect(explainOffer([], 'n1')).toBe('none')
    expect(explainOffer([answered('a', true)], 'n1')).toBe('none')
    expect(explainOffer([answered('a', false)], 'n1')).toBe('offer')
    expect(explainOffer([answered('a', true), answered('b', false)], 'n1')).toBe('offer')
    expect(explainOffer([answered('a', false), answered('b', false)], 'n1')).toBe('nudge')
    expect(explainOffer([answered('a', false), answered('b', false), answered('c', true)], 'n1')).toBe('none')
  })

  it('counts only the concept of the last answer, and ignores cards that were never graded', () => {
    expect(explainOffer([answered('a', false, 'other'), answered('b', false, 'n1')], 'n1')).toBe('offer')
    const skipped: Item = { id: 's', role: 'assistant', blocks: [{ kind: 'tool_card', toolUseId: 's', name: 'ask_socratic', ui: {}, state: 'answered' }] }
    expect(explainOffer([answered('a', false), skipped, answered('b', false)], 'n1')).toBe('nudge')
  })
})

const noop = () => {}
const base: DockProps = { state: { kind: 'composer' }, busy: false, draft: '', onDraft: noop, onSend: noop, onAnswer: noop, onNext: noop, conceptTitle: () => undefined, photo: null, onPhoto: noop, reading: false, photoError: null }
const followUp = { kind: 'question' as const, toolUseId: 'f1', tool: 'ask_socratic', ui: { source: 'followup', nodeId: 'n1', question: 'Next?', options: [{ label: 'A', value: '0' }, { label: 'B', value: '1' }] } }
const foundational = { ...followUp, ui: { ...followUp.ui, source: 'foundational' } }
const html = (over: Partial<DockProps>) => renderToStaticMarkup(<Dock {...base} {...over} />)

describe('the dock control', () => {
  it('shows "Explain my thinking" beside a follow-up after a wrong answer, closed', () => {
    const markup = html({ state: followUp, explain: 'offer' })
    expect(markup).toContain('Explain my thinking')
    expect(markup).not.toContain('How were you thinking')
  })

  it('after two wrong in a row the field is already open, with the nudge', () => {
    const markup = html({ state: followUp, explain: 'nudge' })
    expect(markup).toContain('How were you thinking about your last answer?')
    expect(markup).toContain('Two misses in a row')
  })

  it('also shows beside a foundational question (a rejected follow-up leaves one pending after the wrong answer)', () => {
    expect(html({ state: foundational, explain: 'offer' })).toContain('Explain my thinking')
  })

  it('is absent with nothing to explain, and on an ask_check', () => {
    expect(html({ state: followUp, explain: 'none' })).not.toContain('Explain my thinking')
    expect(html({ state: foundational })).not.toContain('Explain my thinking')
    expect(html({ state: { ...followUp, tool: 'ask_check', ui: { type: 'check', nodeId: 'n1', question: 'q', options: [{ label: 'a', value: 'a' }], multiSelect: false } }, explain: 'offer' })).not.toContain('Explain my thinking')
  })
})
