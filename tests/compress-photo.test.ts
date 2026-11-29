import { describe, expect, it } from 'vitest'
import { compressWith, MAX_PHOTO_BYTES, type DecodedImage } from '../src/lib/compress-photo'
import { MAX_PHOTO_BYTES as SERVER_MAX_PHOTO_BYTES } from '../server/photo/transcribe'

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
/** A blob of `bytes` bytes; a png/jpeg type gets that format's real magic bytes unless `spoof`. */
const blobOf = (bytes: number, type = 'image/jpeg', spoof = false) => {
  const data = new Uint8Array(bytes)
  if (!spoof && type === 'image/png') data.set(PNG_MAGIC.slice(0, bytes))
  if (!spoof && type === 'image/jpeg') data.set([0xff, 0xd8, 0xff].slice(0, bytes))
  return new Blob([data], { type })
}

/** A fake decoded image whose encoder returns `sizeFor(w, h, quality)` bytes and records every call. */
function fake(width: number, height: number, sizeFor: (w: number, h: number, q: number) => number) {
  const calls: Array<{ w: number; h: number; q: number }> = []
  let closed = false
  const image: DecodedImage = {
    width,
    height,
    encode: async (w, h, q) => {
      calls.push({ w, h, q })
      return blobOf(sizeFor(w, h, q))
    },
    close: () => {
      closed = true
    },
  }
  return { decode: async () => image, calls, isClosed: () => closed }
}

describe('compressWith', () => {
  it('returns a small image under the limit unchanged', async () => {
    const input = blobOf(500_000, 'image/png')
    const codec = fake(1600, 1200, () => 1)
    expect(await compressWith(input, codec.decode)).toBe(input)
    expect(codec.calls).toHaveLength(0)
  })

  it('scales a large image to 2048 px on the long side and never upscales', async () => {
    const codec = fake(4000, 3000, () => 900_000)
    const out = await compressWith(blobOf(8_000_000), codec.decode)
    expect(out.size).toBe(900_000)
    expect(codec.calls).toEqual([{ w: 2048, h: 1536, q: 0.85 }])
    expect(codec.isClosed()).toBe(true)

    // Over the byte limit but already small in pixels: re-encoded at its own size, not enlarged.
    const small = fake(1000, 800, () => 400_000)
    await compressWith(blobOf(5_000_000), small.decode)
    expect(small.calls[0]).toEqual({ w: 1000, h: 800, q: 0.85 })
  })

  it('re-encodes an oversized-in-pixels image even when its bytes fit', async () => {
    const codec = fake(3000, 2000, () => 700_000)
    await compressWith(blobOf(1_000_000), codec.decode)
    expect(codec.calls[0]).toEqual({ w: 2048, h: 1365, q: 0.85 })
  })

  it('steps down quality and size until the result fits', async () => {
    // Too big at 2048 px, still too big at 1600 px; fits at 1280 px.
    const codec = fake(4000, 3000, (w) => (w > 1280 ? MAX_PHOTO_BYTES + 1 : 1_000_000))
    const out = await compressWith(blobOf(9_000_000), codec.decode)
    expect(out.size).toBe(1_000_000)
    expect(codec.calls.map((c) => [c.w, c.q])).toEqual([
      [2048, 0.85],
      [1600, 0.75],
      [1280, 0.6],
    ])
  })

  it('throws a clear error when nothing fits', async () => {
    const codec = fake(4000, 3000, () => MAX_PHOTO_BYTES + 1)
    await expect(compressWith(blobOf(9_000_000), codec.decode)).rejects.toThrow(/could not be compressed/i)
    expect(codec.isClosed()).toBe(true)
  })

  it('re-encodes a type the server rejects (e.g. HEIC) instead of passing it through', async () => {
    const codec = fake(1000, 800, () => 200_000)
    const out = await compressWith(blobOf(100_000, 'image/heic'), codec.decode)
    expect(codec.calls).toHaveLength(1)
    expect(out.type).toBe('image/jpeg')
  })

  it('tries the next step when an encode fails, and fails with the clear error if none works', async () => {
    let n = 0
    const flaky = fake(4000, 3000, () => {
      if (n++ === 0) throw new Error('toBlob returned null')
      return 1_000_000
    })
    const out = await compressWith(blobOf(9_000_000), flaky.decode)
    expect(out.size).toBe(1_000_000)
    expect(flaky.calls).toHaveLength(2)

    const broken = fake(4000, 3000, () => {
      throw new Error('no 2d context')
    })
    await expect(compressWith(blobOf(9_000_000), broken.decode)).rejects.toThrow(/could not be compressed/i)
    expect(broken.isClosed()).toBe(true)
  })

  it('re-encodes a file whose bytes are not the format its type claims', async () => {
    const codec = fake(1000, 800, () => 200_000)
    await compressWith(blobOf(500_000, 'image/png', true), codec.decode)
    expect(codec.calls).toHaveLength(1)
  })

  it('skips an empty encode result and treats a zero-size image as unreadable', async () => {
    const codec = fake(4000, 3000, (w) => (w > 1600 ? 0 : 1_000_000))
    const out = await compressWith(blobOf(9_000_000), codec.decode)
    expect(out.size).toBe(1_000_000)
    expect(codec.calls).toHaveLength(2)

    const empty = fake(0, 0, () => 1)
    await expect(compressWith(blobOf(100, 'image/png'), empty.decode)).rejects.toThrow(/could not read the image/i)
  })

  it('gives up with the clear error when the browser stalls', async () => {
    const stalled = () => new Promise<DecodedImage>(() => {})
    await expect(compressWith(blobOf(100), stalled, { timeoutMs: 20 })).rejects.toThrow(/took too long/i)
    const slowEncode = fake(4000, 3000, () => 1)
    slowEncode.decode = async () => ({ width: 4000, height: 3000, encode: () => new Promise<Blob>(() => {}), close: () => {} })
    await expect(compressWith(blobOf(9_000_000), slowEncode.decode, { timeoutMs: 20 })).rejects.toThrow(/took too long/i)
  })

  it('refuses a huge file before decoding it', async () => {
    const codec = fake(1000, 800, () => 1)
    const huge = { size: 60_000_000, type: 'image/jpeg', slice: () => new Blob() } as unknown as Blob
    await expect(compressWith(huge, codec.decode)).rejects.toThrow(/too large/i)
  })

  it('names HEIC when the browser cannot read it', async () => {
    const decode = async () => {
      throw new Error('boom')
    }
    await expect(compressWith(blobOf(100, 'image/heic'), decode)).rejects.toThrow(/HEIC/)
  })

  it('uses the same byte limit as the server', () => {
    expect(MAX_PHOTO_BYTES).toBe(SERVER_MAX_PHOTO_BYTES)
  })

  it('says so when the browser cannot decode the file', async () => {
    const decode = async () => {
      throw new Error('boom')
    }
    await expect(compressWith(blobOf(100, 'image/gif'), decode)).rejects.toThrow(/could not read the image/i)
  })
})
