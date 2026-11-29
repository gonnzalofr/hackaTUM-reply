import { describe, expect, it } from 'vitest'
import { createSemaphore, sharedSemaphore } from '../server/llm/client'
import { guardedCall } from '../server/llm/structured'

const MODEL = 'eu.anthropic.claude-haiku-5-5'
const ok = { stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 200 } }

describe('guardedCall (the Socratic mode side calls)', () => {
  it('retries a 429 with backoff and logs one cost line', async () => {
    const logs: Array<{ attempts: number; costUsd: number }> = []
    let calls = 0
    const res = await guardedCall(
      async () => {
        calls++
        if (calls === 1) throw Object.assign(new Error('throttled'), { status: 429 })
        return ok
      },
      { modelId: MODEL, backoffMs: 0, log: (e) => logs.push(e) },
    )
    expect(res).toBe(ok)
    expect(calls).toBe(2)
    expect(logs).toHaveLength(1)
    expect(logs[0]!.attempts).toBe(2)
    expect(logs[0]!.costUsd).toBeGreaterThan(0)
  })

  it('does not retry an error that is not throttling or a server fault', async () => {
    let calls = 0
    await expect(
      guardedCall(
        async () => {
          calls++
          throw Object.assign(new Error('bad request'), { status: 400 })
        },
        { modelId: MODEL, backoffMs: 0, log: () => {} },
      ),
    ).rejects.toThrow('bad request')
    expect(calls).toBe(1)
  })

  it('takes a slot of the process-wide pool the tutor loop uses', async () => {
    const pool = sharedSemaphore(4)
    const held: Array<() => void> = []
    for (let i = 0; i < 4; i++) held.push(await pool.acquire()) // fills the pool whatever size the first caller set... up to 4
    let ran = false
    const p = guardedCall(async () => ((ran = true), ok), { modelId: MODEL, log: () => {} })
    await new Promise((r) => setTimeout(r, 20))
    expect(ran).toBe(false) // waiting for a slot
    held.forEach((r) => r())
    await p
    expect(ran).toBe(true)
  })
})

describe('guardedCall: the retry backoff honours abort', () => {
  it('an abort during the backoff sleep stops the wait at once and rejects', async () => {
    const ac = new AbortController()
    let calls = 0
    const started = Date.now()
    const p = guardedCall(
      async () => {
        calls++
        throw Object.assign(new Error('throttled'), { status: 429 })
      },
      { modelId: MODEL, backoffMs: 5000, log: () => {}, signal: ac.signal, semaphore: createSemaphore(1) },
    )
    setTimeout(() => ac.abort(new Error('client gone')), 20)
    await expect(p).rejects.toThrow('client gone')
    expect(calls).toBe(1)
    expect(Date.now() - started).toBeLessThan(1000)
  })
})

describe('guardedCall: abort, timeout and error free the slot', () => {
  const hang = (signal?: AbortSignal) =>
    new Promise<typeof ok>((_, reject) => signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true }))

  it('an aborted in-flight call releases its slot and the next waiter proceeds', async () => {
    const pool = createSemaphore(1)
    const ac = new AbortController()
    const first = guardedCall((signal) => hang(signal), { modelId: MODEL, log: () => {}, semaphore: pool, signal: ac.signal })
    const firstResult = first.catch((e: Error) => e.message)
    let ranSecond = false
    const second = guardedCall(async () => ((ranSecond = true), ok), { modelId: MODEL, log: () => {}, semaphore: pool })
    await new Promise((r) => setTimeout(r, 10))
    expect(ranSecond).toBe(false) // queued behind the first
    ac.abort()
    expect(await firstResult).toBe('aborted')
    expect(await second).toBe(ok)
    expect(ranSecond).toBe(true)
  })

  it('a call aborted while it waits for a slot never runs and never takes one', async () => {
    const pool = createSemaphore(1)
    const holder = await pool.acquire()
    const ac = new AbortController()
    let ran = false
    const waiting = guardedCall(async () => ((ran = true), ok), { modelId: MODEL, log: () => {}, semaphore: pool, signal: ac.signal })
    const settled = waiting.then(() => 'ran', (e: Error) => e.name)
    ac.abort()
    expect(await settled).toBe('AbortError')
    holder() // the only slot goes back: a later caller must get it at once
    expect(await guardedCall(async () => ok, { modelId: MODEL, log: () => {}, semaphore: pool })).toBe(ok)
    expect(ran).toBe(false)
  })

  it('a call that throws releases its slot', async () => {
    const pool = createSemaphore(1)
    await expect(guardedCall(async () => { throw Object.assign(new Error('bad'), { status: 400 }) }, { modelId: MODEL, log: () => {}, semaphore: pool })).rejects.toThrow('bad')
    expect(await guardedCall(async () => ok, { modelId: MODEL, log: () => {}, semaphore: pool })).toBe(ok)
  })
})
