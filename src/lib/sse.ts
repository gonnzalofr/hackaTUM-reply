/**
 * Incremental SSE frame parser for the POST /turn response. `EventSource` cannot send `X-User-Id` (or POST), so the
 * client reads the fetch body itself: bytes -> `TextDecoder({ stream: true })` -> frames split on a blank line ->
 * `data:` lines -> JSON -> `SSEEventSchema`. A multi-byte character split across chunks and a frame split across
 * chunks are both handled by buffering.
 */
import { SSEEventSchema, type SSEEvent } from '@shared/core'

export interface SseParser {
  /** Feed the next chunk; returns the events of every frame completed by it. */
  push(chunk: Uint8Array | string): SSEEvent[]
  /** End of stream: parse a trailing frame that had no closing blank line. */
  flush(): SSEEvent[]
}

function parseFrame(frame: string): SSEEvent | null {
  const data: string[] = []
  for (const line of frame.split('\n')) {
    if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
  }
  if (data.length === 0) return null // comment / keep-alive / event-only frame
  let json: unknown
  try {
    json = JSON.parse(data.join('\n'))
  } catch {
    return null
  }
  const parsed = SSEEventSchema.safeParse(json)
  return parsed.success ? parsed.data : null
}

export function createSseParser(): SseParser {
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  function drain(final: boolean): SSEEvent[] {
    // Normalise CRLF so one framing rule covers both.
    buffer = buffer.replace(/\r\n/g, '\n')
    const events: SSEEvent[] = []
    let idx = buffer.indexOf('\n\n')
    while (idx !== -1) {
      const ev = parseFrame(buffer.slice(0, idx))
      if (ev) events.push(ev)
      buffer = buffer.slice(idx + 2)
      idx = buffer.indexOf('\n\n')
    }
    if (final && buffer.trim() !== '') {
      const ev = parseFrame(buffer)
      if (ev) events.push(ev)
      buffer = ''
    }
    return events
  }

  return {
    push(chunk) {
      buffer += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true })
      return drain(false)
    },
    flush() {
      buffer += decoder.decode()
      return drain(true)
    },
  }
}
