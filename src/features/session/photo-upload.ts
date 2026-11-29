/**
 * Client-side photo upload flow for Practice working (spec section 10):
 * pick image -> compress in browser (`compressPhoto`) -> POST `/api/sessions/:id/transcribe` ->
 * merge into draft for review/editing -> submit as a normal text turn.
 *
 * Pure helpers and an abort-safe controller live here so the full flow can be unit-tested in Node
 * without a browser DOM while `PracticeAnswerDock` stays thin.
 */
import { MAX_INPUT_CHARS } from '@shared/core'
import { ApiError, transcribeSessionPhoto } from '@/lib/api'
import { compressPhoto } from '@/lib/compress-photo'
import { limitMessage } from '@/lib/demo-access'

export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp,image/*'

const FALLBACK_READ_ERROR = "I couldn't read the photo. Try a sharper one, or type your working."
const NETWORK_ERROR = 'Could not reach the server. Check your connection and try again, or type your working.'

export interface PhotoUploadState {
  uploading: boolean
  error: string | null
  notice: string | null
}

export const IDLE_PHOTO_STATE: PhotoUploadState = {
  uploading: false,
  error: null,
  notice: null,
}

export interface PhotoUploadDeps {
  compress: (file: Blob) => Promise<Blob>
  transcribe: (sessionId: string, file: Blob, signal: AbortSignal) => Promise<{ text: string }>
}

export interface PhotoInputLike {
  files: ArrayLike<Blob | File> | null
  value: string
}

export interface PhotoUploaderCallbacks {
  getDraft: () => string
  onDraft: (next: string) => void
  onState: (state: PhotoUploadState) => void
  onFocus?: () => void
}

export interface PhotoUploader {
  /** Handle a file input change: grabs the first file, resets `input.value`, and runs compress -> transcribe. */
  onInputChange(input: PhotoInputLike): Promise<void>
  /** Cancel any in-flight compression or transcription so stale responses are ignored. */
  abort(): void
  /** Clear inline error and review notice without interrupting an active upload. */
  clearFeedback(): void
}

const DEFAULT_DEPS: PhotoUploadDeps = {
  compress: compressPhoto,
  transcribe: transcribeSessionPhoto,
}

/** Merge transcribed text into the student's current draft without losing existing text, capped at `maxChars`. */
export function mergeTranscription(draft: string, transcription: string, maxChars = MAX_INPUT_CHARS): string {
  const clean = transcription.trim()
  if (!clean) return draft
  const base = draft.trim().length === 0 ? '' : draft.replace(/\s+$/, '')
  const combined = base ? `${base}\n\n${clean}` : clean
  return combined.slice(0, maxChars)
}

/** Short inline reminder shown after a photo is transcribed so the student checks and edits before sending. */
export function photoReviewNotice(transcription: string): string {
  return transcription.includes('[?]')
    ? 'Transcribed from photo — check any [?] marks, then edit or send.'
    : 'Transcribed from photo — review and edit before sending.'
}

export function isAbortError(err: unknown): boolean {
  if (err instanceof Error && err.name === 'AbortError') return true
  return typeof DOMException !== 'undefined' && err instanceof DOMException && err.name === 'AbortError'
}

/** Turn a compression, HTTP, or network failure into one concise inline message for the student. */
export function describePhotoError(err: unknown): string {
  if (err instanceof ApiError) {
    return limitMessage(err) ?? err.message
  }
  if (err instanceof TypeError) {
    return NETWORK_ERROR
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message
  }
  return FALLBACK_READ_ERROR
}

export function createPhotoUploader(
  sessionId: string,
  callbacks: PhotoUploaderCallbacks,
  deps: PhotoUploadDeps = DEFAULT_DEPS,
): PhotoUploader {
  let active: AbortController | null = null

  const abort = () => {
    if (!active) return
    active.abort()
    active = null
  }

  const clearFeedback = () => {
    if (active) return
    callbacks.onState(IDLE_PHOTO_STATE)
  }

  const onInputChange = async (input: PhotoInputLike): Promise<void> => {
    const file = input.files?.[0]
    // Reset immediately so re-selecting the same file always triggers onChange again, even after an error.
    input.value = ''
    if (!file) return

    abort()
    const ctl = new AbortController()
    active = ctl
    callbacks.onState({ uploading: true, error: null, notice: null })

    try {
      const compressed = await deps.compress(file)
      if (ctl.signal.aborted) return
      const res = await deps.transcribe(sessionId, compressed, ctl.signal)
      if (ctl.signal.aborted) return

      const clean = res.text.trim()
      if (!clean) {
        callbacks.onState({ uploading: false, error: FALLBACK_READ_ERROR, notice: null })
        return
      }

      const next = mergeTranscription(callbacks.getDraft(), clean)
      callbacks.onDraft(next)
      callbacks.onState({ uploading: false, error: null, notice: photoReviewNotice(clean) })
      callbacks.onFocus?.()
    } catch (err) {
      if (ctl.signal.aborted || isAbortError(err)) return
      callbacks.onState({ uploading: false, error: describePhotoError(err), notice: null })
    } finally {
      if (active === ctl) active = null
    }
  }

  return { onInputChange, abort, clearFeedback }
}
