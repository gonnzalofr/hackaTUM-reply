/** The photo of handwritten work attached in the chat: pure helpers (no React), unit-tested in tests/ui-photo-turn.test.ts. */
import type { ClipboardEvent, DragEvent } from 'react'
import { MAX_INPUT_CHARS } from '@shared/core'
import { limitMessage } from '../../lib/demo-access'
import type { Item } from './transcript'

/** The line that separates the student's own words from what the tutor read off the photo, in the one ordinary text turn. */
export const PHOTO_MARKER = '[Photo of my handwritten working, transcribed:]'
/** With a photo attached the typed text is capped here, so the transcription (up to 2000 characters) keeps room under MAX_INPUT_CHARS. */
export const TYPED_MAX_WITH_PHOTO = 1000

/**
 * The text of the turn: typed text, the marker line, the transcription; never longer than a typed turn may be, and
 * trimmed at both ends exactly as the server stores it (shared/core.ts trims), so a lookup by text keeps matching.
 * The typed text is never cut here: `noteTooLong` refuses a send before this runs.
 */
export function buildPhotoTurnText(typed: string, transcription: string): string {
  const head = typed.trim()
  const lead = head ? `${head}\n\n${PHOTO_MARKER}\n` : `${PHOTO_MARKER}\n`
  return (lead + transcription.trim().slice(0, Math.max(0, MAX_INPUT_CHARS - lead.length))).trim()
}

export const NOTE_TOO_LONG_MESSAGE = `Shorten your note to ${TYPED_MAX_WITH_PHOTO} characters to send it with a photo.`
/** The note typed beside a photo may not pass `TYPED_MAX_WITH_PHOTO`: it is refused, never cut. */
export const noteTooLong = (typed: string): boolean => typed.trim().length > TYPED_MAX_WITH_PHOTO

/** Reverse of `buildPhotoTurnText` for a stored message: the marker counts only on a line of its own, after the typed text. */
export function splitPhotoMessage(text: string): { typed: string; transcription: string | null } {
  const m = /(?:^|\n\n)\[Photo of my handwritten working, transcribed:\]\n([\s\S]*)$/.exec(text)
  return m ? { typed: text.slice(0, m.index).trim(), transcription: m[1]!.trim() } : { typed: text, transcription: null }
}

/** Sent photos of one session in the order they were sent: the message text and the object URL of its image. */
export type PhotoStore = Array<{ text: string; url: string }>
/** About twenty photos per session stay in memory; the oldest are revoked. */
export const MAX_KEPT_PHOTOS = 20

/** Remember the object URL of a sent photo, revoking the oldest ones beyond `cap`. */
export function rememberPhoto(store: PhotoStore, text: string, url: string, revoke: (url: string) => void, cap = MAX_KEPT_PHOTOS): void {
  store.push({ text, url })
  while (store.length > cap) revoke(store.shift()!.url)
}

/** The image of a sent message lives in client memory only; after the transcript is re-read from the server it is put back by message text (the nth message with a text gets the nth image sent with it). */
export function attachPhotos(items: Item[], photos: PhotoStore): Item[] {
  if (photos.length === 0) return items
  const used = new Map<string, number>()
  return items.map((it) => {
    if (it.role !== 'user') return it
    const text = it.blocks.map((b) => (b.kind === 'text' ? b.text : '')).join('')
    const n = used.get(text) ?? 0
    used.set(text, n + 1)
    const hit = photos.filter((p) => p.text === text)[n]
    return hit ? { ...it, photoUrl: hit.url } : it
  })
}

/** The photo that went with a text turn, kept so a turn that never reached the server can give it back to the composer. */
export interface SentPhoto {
  text: string
  file: File
}
/** The photo to put back after a failed send: only for the very message it was sent with. */
export const photoToRestore = (sent: SentPhoto | null, text: string): File | null => (sent && sent.text === text ? sent.file : null)

/** What to do once the photo is read: the page is gone (do nothing), a reply is running (keep the chip), or send the turn. */
export function afterRead(s: { aborted: boolean; turnRunning: boolean }): 'abort' | 'blocked' | 'send' {
  return s.aborted ? 'abort' : s.turnRunning ? 'blocked' : 'send'
}
export const PHOTO_BLOCKED_MESSAGE = 'A reply is still running. Send your photo again when it has finished.'

/** The inline message for a failed transcription: the server's own words (with the wait of a limit, unless it already says to try again), or a network line. */
export function transcribeErrorMessage(e: unknown): string {
  if (typeof e === 'object' && e !== null && 'status' in e && typeof (e as { status: unknown }).status === 'number') {
    const err = e as { status: number; message: string; retryAfterSec?: number }
    return /try again/i.test(err.message) ? err.message : (limitMessage(err) ?? err.message)
  }
  return 'Could not reach the server. Try again.'
}

export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif'
const OK_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])

/** null when the file may be attached, else the message to show inline (the compressor converts HEIC where the browser can decode it). */
export function acceptPhotoFile(file: File): string | null {
  const heicByName = !file.type && /\.(heic|heif)$/i.test(file.name)
  return OK_TYPES.has(file.type) || heicByName ? null : 'Attach a JPG, PNG, WebP or HEIC photo.'
}

/**
 * Paste an image from the clipboard, or drop one on the composer. A paste that also carries text (Word, a web page) stays
 * a text paste. A drop or drag-over of files is always swallowed so the browser never navigates to the file; the photo is
 * only attached while the composer is unlocked.
 */
export function photoHandlers(onPhoto: (file: File) => void, disabled: boolean) {
  const imageOf = (items: DataTransferItemList | undefined): File | null => {
    const all = Array.from(items ?? [])
    if (all.some((it) => it.kind === 'string' && it.type === 'text/plain')) return null
    for (const it of all) if (it.kind === 'file' && it.type.startsWith('image/')) return it.getAsFile()
    return null
  }
  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files')
  return {
    onPaste: (e: ClipboardEvent) => {
      const f = disabled ? null : imageOf(e.clipboardData?.items)
      if (f) {
        e.preventDefault()
        onPhoto(f)
      }
    },
    onDragOver: (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault()
    },
    onDrop: (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      const f = e.dataTransfer?.files?.[0]
      if (f && !disabled) onPhoto(f)
    },
  }
}
