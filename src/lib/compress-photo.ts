/**
 * Shrink a phone photo in the browser before it is uploaded to `POST /api/sessions/:id/transcribe`.
 * The server keeps its own cap (413 above MAX_PHOTO_BYTES, 422 above 8000 px) as the safety net.
 * `compressPhoto` is the browser entry; `compressWith` holds the size-stepping logic and takes the
 * decode and encode steps as arguments so it can be tested in Node with fakes.
 */

/** Same value as `MAX_PHOTO_BYTES` in `server/photo/transcribe.ts` (3.75 MB raw = 5 MB base64, Bedrock's per-image limit). */
export const MAX_PHOTO_BYTES = 3_750_000
/** Long side of the first attempt; a photo already within it (and under the byte limit) is returned as is. */
export const TARGET_LONG_SIDE = 2048

/** Tried in order until the encoded result fits. */
const STEPS = [
  { quality: 0.85, longSide: TARGET_LONG_SIDE },
  { quality: 0.75, longSide: 1600 },
  { quality: 0.6, longSide: 1280 },
  { quality: 0.5, longSide: 1024 },
] as const

const PASS_THROUGH_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

/** A decoded image that can be encoded as JPEG at any size and quality. */
export interface DecodedImage {
  width: number
  height: number
  encode(width: number, height: number, quality: number): Promise<Blob>
  /** Frees the decoded pixels. */
  close(): void
}
export type Decoder = (file: Blob) => Promise<DecodedImage>

export interface CompressOptions {
  /** Default MAX_PHOTO_BYTES. */
  maxBytes?: number
  /** Whole-compression deadline; a stalled browser decode or encode ends in a clear error. Default 20 s. */
  timeoutMs?: number
}

/** A file this large is refused before decoding (decoding it could exhaust the tab's memory). */
export const MAX_RAW_INPUT_BYTES = 50_000_000

const READ_ERROR = 'The browser could not read the image. Use a JPG, PNG or WebP photo, or type your working.'
const HEIC_ERROR = 'This browser cannot read HEIC photos. Convert it to JPG or PNG (or use Safari), or type your working.'

/** True when the first bytes are a real JPEG, PNG or WebP (what the server's sniff accepts). */
async function hasImageMagic(file: Blob): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return true
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to))
  return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP'
}

export async function compressWith(file: Blob, decode: Decoder, opts: CompressOptions = {}): Promise<Blob> {
  const maxBytes = opts.maxBytes ?? MAX_PHOTO_BYTES
  if (file.size > MAX_RAW_INPUT_BYTES) throw new Error('This file is too large to be a photo. Choose a smaller photo, or type your working.')
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Reading the photo took too long. Try again, or type your working.')), opts.timeoutMs ?? 20_000)
  })
  try {
    return await Promise.race([run(file, decode, maxBytes), deadline])
  } finally {
    clearTimeout(timer)
  }
}

async function run(file: Blob, decode: Decoder, maxBytes: number): Promise<Blob> {
  let image: DecodedImage
  try {
    image = await decode(file)
  } catch {
    throw new Error(/^image\/hei[cf]$/i.test(file.type) ? HEIC_ERROR : READ_ERROR)
  }
  try {
    if (file.size === 0 || image.width < 1 || image.height < 1) throw new Error(READ_ERROR)
    const long = Math.max(image.width, image.height)
    if (PASS_THROUGH_TYPES.has(file.type) && file.size <= maxBytes && long <= TARGET_LONG_SIDE && (await hasImageMagic(file))) return file
    for (const step of STEPS) {
      const scale = Math.min(1, step.longSide / long) // never upscale
      let out: Blob
      try {
        out = await image.encode(
          Math.max(1, Math.round(image.width * scale)),
          Math.max(1, Math.round(image.height * scale)),
          step.quality,
        )
      } catch {
        continue // a canvas failure at one size: try the next, smaller step
      }
      if (out.size > 0 && out.size <= maxBytes) return out
    }
    throw new Error(`The photo could not be compressed under ${(maxBytes / 1_000_000).toFixed(2)} MB. Try a different photo, or type your working.`)
  } finally {
    image.close()
  }
}

/** JPEG has no alpha: paint white under the image so transparent ink exports (iPad, screenshots) do not turn black. */
function drawOnWhite(ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, bitmap: ImageBitmap, width: number, height: number) {
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
}

/** Browser decoder: `createImageBitmap`, drawn on an `OffscreenCanvas` when available, else a DOM canvas. */
const browserDecode: Decoder = async (file) => {
  // 'from-image' applies EXIF orientation: re-encoding drops the tag, so a portrait phone photo would turn sideways.
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  return {
    width: bitmap.width,
    height: bitmap.height,
    close: () => bitmap.close(),
    encode: async (width, height, quality) => {
      if (typeof OffscreenCanvas !== 'undefined') {
        const canvas = new OffscreenCanvas(width, height)
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('no 2d context')
        drawOnWhite(ctx, bitmap, width, height)
        return canvas.convertToBlob({ type: 'image/jpeg', quality })
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('no 2d context')
      drawOnWhite(ctx, bitmap, width, height)
      return new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob returned null'))), 'image/jpeg', quality),
      )
    },
  }
}

/** Shrink `file` to something the transcribe endpoint accepts; throws an Error whose message can be shown to the student. */
export function compressPhoto(file: Blob, opts?: CompressOptions): Promise<Blob> {
  return compressWith(file, browserDecode, opts)
}
