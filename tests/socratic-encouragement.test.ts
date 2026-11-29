import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { cheer, CHEERS, type CheerMoment } from '../src/features/socratic/encouragement'
import { SocraticCard } from '../src/features/socratic/SocraticCard'
import { Dock } from '../src/features/session/Dock'
import type { ToolCardProps } from '../src/features/session/types'

const question = 'What is $f(a+h)$?'

function render(source: 'foundational' | 'followup', extra: Partial<ToolCardProps>): string {
  const ui = { source, nodeId: 'functions', question, options: [{ label: 'one', value: 'A' }, { label: 'two', value: 'B' }, { label: 'three', value: 'C' }] }
  const props = { name: 'ask_socratic', ui, state: 'pending', onAnswer: () => {}, ...extra } as ToolCardProps
  // Apostrophes and the like are escaped in markup; the lines use the typographic one, which is not.
  return renderToStaticMarkup(createElement(SocraticCard, props))
}

/** An open question is answered in the dock (the transcript hides a pending card), so that is where the follow-up cheer shows. */
function renderDock(source: 'foundational' | 'followup'): string {
  const ui = { source, nodeId: 'functions', question, options: [{ label: 'one', value: 'A' }, { label: 'two', value: 'B' }] }
  const noop = () => {}
  return renderToStaticMarkup(
    createElement(Dock, { state: { kind: 'question', toolUseId: 't', tool: 'ask_socratic', ui }, busy: false, draft: '', onDraft: noop, onSend: noop, onAnswer: noop, onNext: noop, conceptTitle: () => undefined, photo: null, onPhoto: noop, reading: false, photoError: null }),
  )
}

const answered = (correct: boolean): Partial<ToolCardProps> => ({
  state: 'answered',
  answer: { dontKnow: false, values: ['A'], confidence: 70 },
  grade: { correct, selected: ['A'], correctAnswer: correct ? ['A'] : [], explanation: correct ? 'Because.' : '' },
})

const shows = (html: string, moment: CheerMoment) => html.includes(cheer(moment, question))

describe('cheering lines on the Socratic card', () => {
  it('cheers a right answer, on a first question and on a follow-up', () => {
    expect(shows(render('foundational', answered(true)), 'right')).toBe(true)
    expect(shows(render('followup', answered(true)), 'right_followup')).toBe(true)
  })

  it('encourages after a wrong answer and still says it was not right', () => {
    const first = render('foundational', answered(false))
    expect(shows(first, 'wrong')).toBe(true)
    expect(first).toContain('Not quite yet')
    expect(shows(render('followup', answered(false)), 'wrong_followup')).toBe(true)
  })

  it('encourages while a follow-up is open, not on a first question', () => {
    expect(shows(renderDock('followup'), 'followup_open')).toBe(true)
    expect(Object.values(CHEERS).flat().some((line) => renderDock('foundational').includes(line))).toBe(false)
  })

  it('claims nothing about the student’s effort or history', () => {
    const claims = /stick|comeback|paid off|keep at it|got there|worked|again|finally|great thinking/i
    expect(Object.values(CHEERS).flat().filter((l) => claims.test(l))).toEqual([])
  })

  it('never calls a wrong answer right', () => {
    const lines = [...CHEERS.wrong, ...CHEERS.wrong_followup, ...CHEERS.followup_open]
    expect(lines.filter((l) => /\b(right|correct|yes|got there|that’s it)\b/i.test(l))).toEqual([])
  })
})
