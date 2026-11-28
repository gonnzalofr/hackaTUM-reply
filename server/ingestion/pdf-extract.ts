/**
 * Synchronous (per request) text extraction with pdfjs-dist, one string per page.
 * pdfjs is imported lazily: importing this module never loads it, so CI and the in-memory server stay light.
 */
export interface ExtractedPage {
  pageNum: number
  text: string
}

/** Upload cap (bytes). */
export const MAX_PDF_BYTES = 20 * 1024 * 1024
/** Fewer extracted characters than this in total means a scanned (image-only) PDF: we do not OCR. */
export const MIN_TEXT_CHARS = 50

/** An upload the pipeline refuses. `status` is the HTTP status the API should answer with. */
export class IngestError extends Error {
  status: 413 | 422
  constructor(status: 413 | 422, message: string) {
    super(message)
    this.name = 'IngestError'
    this.status = status
  }
}

export async function extractPdfPages(bytes: Uint8Array): Promise<ExtractedPage[]> {
  if (bytes.byteLength > MAX_PDF_BYTES) {
    throw new IngestError(413, `The PDF is larger than ${MAX_PDF_BYTES / 1024 / 1024} MB.`)
  }
  const magic = new TextDecoder('latin1').decode(bytes.subarray(0, 1024))
  if (!magic.includes('%PDF-')) throw new IngestError(422, 'The file is not a PDF.')

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  // pdfjs transfers the buffer to its worker: hand it a copy so the caller's bytes stay usable (they go to the blob store).
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 })
  try {
    const doc = await task.promise.catch((e: unknown) => {
      throw new IngestError(422, `The PDF could not be read: ${e instanceof Error ? e.message : String(e)}`)
    })
    const pages: ExtractedPage[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const content = await page.getTextContent()
      const text = content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
        .join('')
        .replace(/[ \t]+/g, ' ')
        .replace(/ ?\n ?/g, '\n')
        .trim()
      pages.push({ pageNum: n, text })
    }
    const total = pages.reduce((sum, p) => sum + p.text.length, 0)
    if (total < MIN_TEXT_CHARS) {
      throw new IngestError(422, 'This PDF has no extractable text (scanned?). Upload a text-based PDF.')
    }
    return pages
  } finally {
    await task.destroy()
  }
}
