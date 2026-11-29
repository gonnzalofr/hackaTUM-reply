import { describe, expect, it } from 'vitest'
import { MAX_INPUT_CHARS } from '../shared/core'
import {
  acceptPhotoFile,
  afterRead,
  attachPhotos,
  buildPhotoTurnText,
  noteTooLong,
  NOTE_TOO_LONG_MESSAGE,
  photoHandlers,
  PHOTO_MARKER,
  photoToRestore,
  rememberPhoto,
  splitPhotoMessage,
  transcribeErrorMessage,
  TYPED_MAX_WITH_PHOTO,
  type PhotoStore,
} from '../src/features/session/photo'
import { appendUser } from '../src/features/session/transcript'

describe('buildPhotoTurnText', () => {
  it('puts the typed text, then the marker line, then the transcription', () => {
    expect(buildPhotoTurnText('is this right?', 'x = 3')).toBe(`is this right?\n\n${PHOTO_MARKER}\nx = 3`)
  })
  it('starts with the marker when nothing was typed', () => {
    expect(buildPhotoTurnText('  ', 'x = 3')).toBe(`${PHOTO_MARKER}\nx = 3`)
  })
  it('never passes the typed-input limit: the transcription is trimmed first', () => {
    const out = buildPhotoTurnText('why?', 'y'.repeat(MAX_INPUT_CHARS))
    expect(out.length).toBeLessThanOrEqual(MAX_INPUT_CHARS)
    expect(out.startsWith('why?\n\n')).toBe(true)
    expect(out.endsWith('y')).toBe(true)
  })
  it('leaves the typed text whole at the typed limit and trims the transcription to what is left', () => {
    const typed = 't'.repeat(TYPED_MAX_WITH_PHOTO)
    const out = buildPhotoTurnText(typed, 'z'.repeat(2000))
    expect(out.length).toBeLessThanOrEqual(MAX_INPUT_CHARS)
    expect(out.startsWith(typed)).toBe(true)
    expect(splitPhotoMessage(out).transcription!.length).toBeGreaterThan(100)
  })
  it('matches what the server stores: no whitespace at either end, even where the cut falls on whitespace', () => {
    const lead = `${PHOTO_MARKER}\n`
    const cut = 'a'.repeat(MAX_INPUT_CHARS - lead.length - 1) + '  \n  b'
    for (const out of [buildPhotoTurnText('', cut), buildPhotoTurnText('hi', 'x = 3 \n\n'), buildPhotoTurnText('', '\n x = 3')]) expect(out).toBe(out.trim())
  })
})

describe('noteTooLong', () => {
  it('is true above the typed limit with a photo, and says what to do', () => {
    expect(noteTooLong('n'.repeat(TYPED_MAX_WITH_PHOTO))).toBe(false)
    expect(noteTooLong('n'.repeat(TYPED_MAX_WITH_PHOTO + 1))).toBe(true)
    expect(noteTooLong(`  ${'n'.repeat(TYPED_MAX_WITH_PHOTO)}  `)).toBe(false)
    expect(NOTE_TOO_LONG_MESSAGE).toBe('Shorten your note to 1000 characters to send it with a photo.')
  })
})

describe('splitPhotoMessage', () => {
  it('splits a stored message back into typed text and transcription', () => {
    expect(splitPhotoMessage(buildPhotoTurnText('is this right?', '2x = 6\nx = 3'))).toEqual({ typed: 'is this right?', transcription: '2x = 6\nx = 3' })
    expect(splitPhotoMessage(buildPhotoTurnText('', 'x = 3'))).toEqual({ typed: '', transcription: 'x = 3' })
  })
  it('leaves an ordinary message alone', () => {
    expect(splitPhotoMessage('just text')).toEqual({ typed: 'just text', transcription: null })
  })
  it('only trusts the marker on a line of its own', () => {
    expect(splitPhotoMessage(`I wrote ${PHOTO_MARKER}\nhere`).transcription).toBeNull()
  })
})

describe('attachPhotos', () => {
  const blocks = (text: string) => [{ kind: 'text' as const, text }]
  it('puts the in-memory image back on the matching student message after a reload of the transcript', () => {
    const text = buildPhotoTurnText('hi', 'x = 3')
    const items = [
      { id: 'm1', role: 'user' as const, blocks: blocks(text) },
      { id: 'm2', role: 'assistant' as const, blocks: blocks(text) },
    ]
    const out = attachPhotos(items, [{ text, url: 'blob:one' }])
    expect(out[0]!.photoUrl).toBe('blob:one')
    expect(out[1]!.photoUrl).toBeUndefined()
  })
  it('gives two messages with the same text their own image, in the order they were sent', () => {
    const text = buildPhotoTurnText('', 'x = 3')
    const items = [1, 2].map((n) => ({ id: `m${n}`, role: 'user' as const, blocks: blocks(text) }))
    expect(attachPhotos(items, [{ text, url: 'blob:a' }, { text, url: 'blob:b' }]).map((i) => i.photoUrl)).toEqual(['blob:a', 'blob:b'])
  })
  it('a live message carries its image', () => {
    expect(appendUser([], 'hi', 'blob:two')[0]!.photoUrl).toBe('blob:two')
  })
})

describe('rememberPhoto', () => {
  it('keeps the newest photos up to the cap and revokes the evicted ones, never the kept ones', () => {
    const store: PhotoStore = []
    const revoked: string[] = []
    for (let i = 1; i <= 5; i++) rememberPhoto(store, `t${i % 2}`, `blob:${i}`, (u) => revoked.push(u), 3)
    expect(revoked).toEqual(['blob:1', 'blob:2'])
    expect(store.map((p) => p.url)).toEqual(['blob:3', 'blob:4', 'blob:5'])
  })
  it('two photos with the same text are both kept', () => {
    const store: PhotoStore = []
    rememberPhoto(store, 't', 'blob:a', () => {}, 20)
    rememberPhoto(store, 't', 'blob:b', () => {}, 20)
    expect(store.map((p) => p.url)).toEqual(['blob:a', 'blob:b'])
  })
})

describe('photoToRestore', () => {
  const file = new File(['x'], 'a.png', { type: 'image/png' })
  it('gives the photo back only for the very message that failed to send', () => {
    expect(photoToRestore({ text: 'a', file }, 'a')).toBe(file)
    expect(photoToRestore({ text: 'a', file }, 'b')).toBeNull()
    expect(photoToRestore(null, 'a')).toBeNull()
  })
})

describe('transcribeErrorMessage', () => {
  it('shows the server message; a rate limit gets its wait, unless the message already says to try again', () => {
    expect(transcribeErrorMessage({ status: 422, message: "I couldn't read the photo." })).toBe("I couldn't read the photo.")
    expect(transcribeErrorMessage({ status: 429, message: 'Too many messages.', retryAfterSec: 12 })).toBe('Too many messages. Try again in 12 s.')
    expect(transcribeErrorMessage({ status: 503, message: 'The tutor is busy right now. Try again in a few seconds.', retryAfterSec: 5 })).toBe('The tutor is busy right now. Try again in a few seconds.')
  })
  it('names a network failure instead of showing the browser jargon', () => {
    expect(transcribeErrorMessage(new TypeError('Failed to fetch'))).toBe('Could not reach the server. Try again.')
  })
})

describe('afterRead', () => {
  it('stays silent when the page went away, refuses while a reply runs, otherwise sends', () => {
    expect(afterRead({ aborted: true, turnRunning: false })).toBe('abort')
    expect(afterRead({ aborted: true, turnRunning: true })).toBe('abort')
    expect(afterRead({ aborted: false, turnRunning: true })).toBe('blocked')
    expect(afterRead({ aborted: false, turnRunning: false })).toBe('send')
  })
})

describe('photoHandlers', () => {
  const file = new File(['x'], 'a.png', { type: 'image/png' })
  /** A stand-in event: `ev` goes to the handler, `st.prevented` counts its preventDefault calls. */
  const fake = (over: object) => {
    const st = { prevented: 0 }
    return { ev: { ...over, preventDefault: () => void st.prevented++ } as unknown as never, st }
  }
  const files = (types: string[]) => ({ dataTransfer: { types, files: [file] } })
  it('a drop of files is always swallowed (the browser must not open the file), and attached only while unlocked', () => {
    for (const [disabled, attached] of [[false, 1], [true, 0]] as const) {
      const got: File[] = []
      const h = photoHandlers((f) => got.push(f), disabled)
      const over = fake(files(['Files']))
      const drop = fake(files(['Files']))
      h.onDragOver(over.ev)
      h.onDrop(drop.ev)
      expect([over.st.prevented, drop.st.prevented, got.length]).toEqual([1, 1, attached])
    }
  })
  it('leaves a drag that carries no files alone', () => {
    const over = fake({ dataTransfer: { types: ['text/plain'], files: [] } })
    photoHandlers(() => {}, false).onDragOver(over.ev)
    expect(over.st.prevented).toBe(0)
  })
  const item = (kind: string, type: string) => ({ kind, type, getAsFile: () => (kind === 'file' ? file : null) })
  it('pastes the image when the clipboard holds only an image', () => {
    const got: File[] = []
    const e = fake({ clipboardData: { items: [item('file', 'image/png')] } })
    photoHandlers((f) => got.push(f), false).onPaste(e.ev)
    expect([e.st.prevented, got.length]).toEqual([1, 1])
  })
  it('pastes the text, not the image, when the clipboard holds both (Word, a web page)', () => {
    const got: File[] = []
    const e = fake({ clipboardData: { items: [item('string', 'text/plain'), item('file', 'image/png')] } })
    photoHandlers((f) => got.push(f), false).onPaste(e.ev)
    expect([e.st.prevented, got.length]).toEqual([0, 0])
  })
})

describe('acceptPhotoFile', () => {
  const f = (type: string, name = 'a') => new File(['x'], name, { type })
  it('takes jpeg, png, webp, heic and heif', () => {
    for (const t of ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']) expect(acceptPhotoFile(f(t))).toBeNull()
  })
  it('takes a heic file the browser gave no type for, by its extension', () => {
    expect(acceptPhotoFile(f('', 'IMG_1.HEIC'))).toBeNull()
  })
  it('refuses anything else with a message to show', () => {
    expect(acceptPhotoFile(f('application/pdf', 'a.pdf'))).toMatch(/JPG, PNG, WebP or HEIC/)
    expect(acceptPhotoFile(f('image/gif', 'a.gif'))).toMatch(/JPG, PNG, WebP or HEIC/)
  })
})
