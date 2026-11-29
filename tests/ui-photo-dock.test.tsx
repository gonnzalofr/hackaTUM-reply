import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Dock, type DockProps } from '../src/features/session/Dock'
import { PHOTO_ACCEPT } from '../src/features/session/photo'

const noop = () => {}
const base: DockProps = {
  state: { kind: 'composer' },
  busy: false,
  draft: '',
  onDraft: noop,
  onSend: noop,
  onAnswer: noop,
  onNext: noop,
  conceptTitle: () => undefined,
  photo: null,
  onPhoto: noop,
  reading: false,
  photoError: null,
}
const photo = { file: new File(['x'], 'work.png', { type: 'image/png' }), previewUrl: 'blob:preview' }
const html = (over: Partial<DockProps>) => renderToStaticMarkup(<Dock {...base} {...over} />)
/** The class list holds `disabled:` variants, so look for the attribute itself. */
const isDisabled = (tag: string) => /\sdisabled(=|\s|>)/.test(tag)
/** The opening tag of the button with this aria-label. */
const button = (markup: string, label: string) => new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`).exec(markup)?.[0] ?? ''

describe('the photo is attached in the composer of every dock', () => {
  it('the composer, the Practice working field and the next-problem composer all offer the attach button', () => {
    for (const state of [{ kind: 'composer' }, { kind: 'practice-answer' }, { kind: 'next-problem' }] as const) {
      const markup = html({ state })
      expect(markup).toContain('type="file"')
      expect(markup).toContain(`accept="${PHOTO_ACCEPT}"`)
      expect(button(markup, 'Attach a photo')).not.toBe('')
    }
    expect(PHOTO_ACCEPT).toMatch(/heic/)
  })

  it('a question in the dock has no composer and no attach button', () => {
    expect(html({ state: { kind: 'question', toolUseId: 't', tool: 'ask_check', ui: {} } })).not.toContain('type="file"')
  })
})

describe('the chip', () => {
  it('shows the thumbnail and the remove button, and lets a photo alone be sent', () => {
    for (const state of [{ kind: 'composer' }, { kind: 'practice-answer' }] as const) {
      const markup = html({ state, photo })
      expect(markup).toContain('data-testid="photo-chip"')
      expect(markup).toContain('src="blob:preview"')
      expect(markup).toContain('work.png')
      expect(isDisabled(button(markup, 'Remove the photo'))).toBe(false)
    }
    expect(isDisabled(button(html({ photo }), 'Send'))).toBe(false)
  })

  it('while the photo is read: "Reading your photo…", and attach, remove and send are locked', () => {
    for (const state of [{ kind: 'composer' }, { kind: 'practice-answer' }] as const) {
      const markup = html({ state, photo, reading: true, draft: 'my note' })
      expect(markup).toContain('Reading your photo…')
      for (const label of ['Attach a photo', 'Remove the photo']) expect(isDisabled(button(markup, label))).toBe(true)
    }
    expect(isDisabled(button(html({ photo, reading: true, draft: 'my note' }), 'Send'))).toBe(true)
  })

  it('the next-problem button waits while a photo is read', () => {
    const tag = /<button[^>]*>(?=[^<]*Next problem)/.exec(html({ state: { kind: 'next-problem' }, reading: true }))?.[0] ?? ''
    expect(isDisabled(tag)).toBe(true)
    expect(isDisabled(/<button[^>]*>(?=[^<]*Next problem)/.exec(html({ state: { kind: 'next-problem' } }))?.[0] ?? '')).toBe(false)
  })
})

describe('inline feedback', () => {
  it('an error shows as an alert beside the composer and keeps the typed text and the chip', () => {
    const markup = html({ photo, draft: 'Keep my typed steps', photoError: "I couldn't read the photo. Try a sharper one, or type your working." })
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('text-destructive-foreground')
    expect(markup).toContain('couldn&#x27;t read the photo')
    expect(markup).toContain('Keep my typed steps')
    expect(markup).toContain('data-testid="photo-chip"')
  })

  it('caps the note at 1000 characters while a photo is attached, the usual 2000 otherwise', () => {
    expect(html({ photo })).toContain('maxLength="1000"')
    expect(html({})).toContain('maxLength="2000"')
  })
})
