/**
 * One read from a turn stream, or a stall. The server writes a keep-alive every 15 s, so a stream that stays silent
 * far longer has lost its connection (an API restart behind the dev proxy keeps the browser's socket open with nothing
 * coming). Giving up lets the session show "the connection closed" with Retry instead of thinking forever.
 */
export const STREAM_IDLE_MS = 45_000

type Reader = { read: () => Promise<ReadableStreamReadResult<Uint8Array>>; cancel: () => Promise<void> }

export async function readOrStall(
  reader: Reader,
  idleMs = STREAM_IDLE_MS,
): Promise<{ done: boolean; value: Uint8Array | undefined; stalled: boolean }> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const stall = new Promise<'stall'>((resolve) => {
    timer = setTimeout(() => resolve('stall'), idleMs)
  })
  try {
    const res = await Promise.race([reader.read(), stall])
    if (res === 'stall') {
      await reader.cancel().catch(() => undefined)
      return { done: true, value: undefined, stalled: true }
    }
    return { done: res.done, value: res.value, stalled: false }
  } finally {
    clearTimeout(timer)
  }
}
