import { describe, expect, it } from 'vitest'
import { readOrStall } from '../src/lib/stream-idle'

function fakeReader(chunks: Array<Uint8Array | 'hang'>) {
  let cancelled = false
  return {
    get cancelled() {
      return cancelled
    },
    read: () => {
      const next = chunks.shift()
      if (next === 'hang') return new Promise<ReadableStreamReadResult<Uint8Array>>(() => {})
      return Promise.resolve(next ? { done: false as const, value: next } : { done: true as const, value: undefined })
    },
    cancel: async () => {
      cancelled = true
    },
  }
}

describe('readOrStall (a turn stream that goes silent)', () => {
  it('passes chunks through while the server talks', async () => {
    const r = fakeReader([new Uint8Array([1])])
    expect(await readOrStall(r, 50)).toEqual({ done: false, value: new Uint8Array([1]), stalled: false })
  })
  it('gives up and cancels the reader when nothing arrives for longer than the idle limit', async () => {
    const r = fakeReader(['hang'])
    const res = await readOrStall(r, 20)
    expect(res).toEqual({ done: true, value: undefined, stalled: true })
    expect(r.cancelled).toBe(true)
  })
})
