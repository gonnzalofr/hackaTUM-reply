import { describe, expect, it } from 'vitest'
import type { SSEEvent } from '../shared/core'
import { createSseParser } from '../src/lib/sse'

const frame = (ev: SSEEvent) => `event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`
const enc = (s: string) => new TextEncoder().encode(s)

describe('SSE frame parser', () => {
  it('parses whole frames in one chunk', () => {
    const p = createSseParser()
    const out = p.push(frame({ type: 'turn_start', sessionId: 's1', mode: 'visual' }) + frame({ type: 'text_delta', text: 'hi' }))
    expect(out).toEqual([
      { type: 'turn_start', sessionId: 's1', mode: 'visual' },
      { type: 'text_delta', text: 'hi' },
    ])
  })

  it('reassembles a frame split across chunks, at any byte boundary', () => {
    const wire = enc(frame({ type: 'text_delta', text: 'split me' }) + frame({ type: 'turn_end', messageId: 'm1' }))
    for (let cut = 1; cut < wire.length; cut++) {
      const p = createSseParser()
      const got = [...p.push(wire.slice(0, cut)), ...p.push(wire.slice(cut))]
      expect(got.map((e) => e.type)).toEqual(['text_delta', 'turn_end'])
    }
  })

  it('does not corrupt a multi-byte UTF-8 character split between chunks', () => {
    // "é" is 2 bytes, "∫" is 3, "😀" is 4: cut inside each of them.
    const text = 'café ∫ 😀'
    const wire = enc(frame({ type: 'text_delta', text }))
    const starts = [...wire].map((_, i) => i).filter((i) => (wire[i]! & 0xc0) === 0x80)
    expect(starts.length).toBeGreaterThan(0)
    for (const cut of starts) {
      const p = createSseParser()
      const got = [...p.push(wire.slice(0, cut)), ...p.push(wire.slice(cut))]
      expect(got).toEqual([{ type: 'text_delta', text }])
    }
  })

  it('accepts CRLF framing and a data field spread over two lines', () => {
    const p = createSseParser()
    // Two `data:` lines are joined with "\n", which is whitespace between JSON tokens here.
    const out = p.push('data: {"type":"text_delta",\r\ndata: "text":"a"}\r\n\r\n')
    expect(out).toEqual([{ type: 'text_delta', text: 'a' }])
  })

  it('skips comments, bad JSON and unknown events without throwing, and keeps going', () => {
    const p = createSseParser()
    const out = p.push(`: keep-alive\n\ndata: {oops\n\ndata: {"type":"nope"}\n\n${frame({ type: 'text_delta', text: 'ok' })}`)
    expect(out).toEqual([{ type: 'text_delta', text: 'ok' }])
  })

  it('holds an incomplete frame until the blank line arrives, and flush() parses an unterminated last frame', () => {
    const p = createSseParser()
    const f = frame({ type: 'turn_end', messageId: 'm9' })
    expect(p.push(f.slice(0, -2))).toEqual([])
    expect(p.flush()).toEqual([{ type: 'turn_end', messageId: 'm9' }])
  })
})
