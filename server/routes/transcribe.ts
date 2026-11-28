/**
 * `POST /sessions/:id/transcribe`: the photo of handwritten working in Practice (spec section 10). One separate model
 * call turns the image into text and returns it; nothing is written to the session. The student then submits the
 * confirmed text as a normal `text` turn. Contract: docs/agent-harness/practice/README.md "API for the photo flow".
 */
import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { ModelQueueFullError } from '../llm/client'
import { foldPractice } from '../agent/modes/practice/gate'
import { MAX_PHOTO_BYTES, MAX_PHOTO_SIDE, UNREADABLE_MESSAGE, sniffImage, transcribePhoto } from '../photo/transcribe'
import type { DataStore } from '../db/ports'
import type { AppEnv, RouteFactory } from './index'

/** The refusals that need no model call: the caller's own student session must be in Practice with a problem open. */
async function notReady(c: Context<AppEnv>, store: DataStore, id: string): Promise<Response | null> {
  const user = c.get('user')
  const session = await store.getSession(id)
  if (!session) return c.json({ error: 'not_found' }, 404)
  if (session.userId !== user.id || user.role !== 'student') return c.json({ error: 'forbidden' }, 403)
  if (session.mode !== 'practice') return c.json({ error: 'wrong_mode', message: 'Photos of working are only read in Practice.' }, 409)
  if (!foldPractice(await store.listMessages(session.id)).active) {
    return c.json({ error: 'no_active_problem', message: 'There is no open problem to submit working for.' }, 409)
  }
  return null
}

/**
 * Mounted ahead of the demo turn guard: a transcription that would end in 409 sends nothing to the model, so it must not
 * spend the visitor's turn budget. Only the 409 refusals are answered here; everything else falls through to the route.
 */
export const photoPrecheck = (store: DataStore): MiddlewareHandler<AppEnv> => async (c, next) => {
  const refusal = await notReady(c, store, c.req.param('id') ?? '')
  return refusal && refusal.status === 409 ? refusal : next()
}

export const photoRoutes: RouteFactory = ({ store, turnDeps }) => {
  const app = new Hono<AppEnv>()

  // The multipart envelope adds a little to the 3.75 MB file; the exact file limit is checked below.
  const tooLarge = (c: Context) =>
    c.json({ error: 'too_large', message: 'The photo is over 3.75 MB. Use a smaller one.' }, 413)
  app.post('/sessions/:id/transcribe', bodyLimit({ maxSize: MAX_PHOTO_BYTES + 64 * 1024, onError: tooLarge }), async (c) => {
    const refusal = await notReady(c, store, c.req.param('id'))
    if (refusal) return refusal

    const form = await c.req.parseBody().catch(() => null)
    const file = form?.file
    if (!(file instanceof File)) return c.json({ error: 'invalid_input', message: 'multipart field "file" is required' }, 400)
    if (file.size > MAX_PHOTO_BYTES) return tooLarge(c)
    const bytes = new Uint8Array(await file.arrayBuffer())
    const sniffed = sniffImage(bytes)
    if (!sniffed.ok) {
      return sniffed.reason === 'unsupported_type'
        ? c.json({ error: 'unsupported_type', message: 'Upload a JPG, PNG or WebP photo.' }, 415)
        : c.json({ error: 'unreadable', message: UNREADABLE_MESSAGE }, 422)
    }
    if (sniffed.width < 1 || sniffed.height < 1) return c.json({ error: 'unreadable', message: UNREADABLE_MESSAGE }, 422)
    if (sniffed.width > MAX_PHOTO_SIDE || sniffed.height > MAX_PHOTO_SIDE) {
      return c.json({ error: 'image_too_large', message: `The photo is over ${MAX_PHOTO_SIDE} px on a side. Use a smaller one.` }, 422)
    }

    // `turnDeps.model` is the tutor's own client (shared pool and wait queue, server/index.ts).
    const result = await transcribePhoto(turnDeps.model, turnDeps.modelId, bytes, sniffed.mediaType, { priority: c.get('visitor')?.tier === 'presenter' })
    if (result.ok) return c.json({ text: result.text })
    if (result.reason === 'model_failed') {
      if (result.error instanceof ModelQueueFullError) {
        c.header('Retry-After', String(result.error.retryAfterSec))
        return c.json({ error: 'busy', message: 'The tutor is busy right now. Try again in a few seconds.', retryAfterSec: result.error.retryAfterSec }, 503)
      }
      console.error(JSON.stringify({ ts: new Date().toISOString(), event: 'transcribe_failed', error: result.error instanceof Error ? result.error.message : String(result.error) }))
      return c.json({ error: 'transcription_failed', message: UNREADABLE_MESSAGE }, 502)
    }
    return c.json({ error: 'unreadable', message: UNREADABLE_MESSAGE }, 422)
  })

  return app
}
