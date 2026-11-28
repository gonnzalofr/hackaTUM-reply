/**
 * Upload pipeline: extract text -> chunk -> store the file -> `documents` + `document_chunks`.
 * Everything that can refuse the upload (size, not a PDF, scanned) runs before anything is written.
 */
import type { LectureId } from '../../shared/core'
import type { DataStore, DocumentKind, DocumentRow, IngestDocument, NewChunk } from '../db/ports'
import { extractionMeta, type ExamExtractor } from './exam-extract'
import { createBlobStore, type BlobStore } from './blob-store'
import { extractPdfPages, type ExtractedPage } from './pdf-extract'

/** ~500 tokens at ~4 characters per token. */
export const CHUNK_CHARS = 2000
/** ~60 tokens of overlap between neighbouring chunks of one page. */
export const OVERLAP_CHARS = 240
export const MAX_CHUNKS = 200

const BREAKS = ['\n\n', '\n', '. ', '? ', '! ', '; ', ' ']

/** Split one text into windows of at most `size` characters, cut at a paragraph, sentence or word, overlapping by `overlap`. */
export function chunkText(text: string, size = CHUNK_CHARS, overlap = OVERLAP_CHARS): string[] {
  const clean = text.trim()
  if (clean.length <= size) return clean ? [clean] : []
  const out: string[] = []
  const floor = Math.floor(size * 0.75)
  let start = 0
  while (start < clean.length) {
    let end = Math.min(start + size, clean.length)
    if (end < clean.length) {
      const tail = clean.slice(start + floor, end)
      for (const sep of BREAKS) {
        const at = tail.lastIndexOf(sep)
        if (at >= 0) {
          end = start + floor + at + sep.length
          break
        }
      }
    }
    const piece = clean.slice(start, end).trim()
    if (piece) out.push(piece)
    if (end >= clean.length) break
    let next = end - overlap
    const space = clean.indexOf(' ', next)
    if (space !== -1 && space < end) next = space + 1
    start = Math.max(next, start + 1)
  }
  return out
}

/** Chunk page by page (a slide stays one chunk), numbered gaplessly from 0, capped at `maxChunks`. */
export function chunkPages(pages: ExtractedPage[], maxChunks = MAX_CHUNKS): { chunks: NewChunk[]; truncated: boolean } {
  const chunks: NewChunk[] = []
  let truncated = false
  for (const page of pages) {
    for (const content of chunkText(page.text)) {
      if (chunks.length >= maxChunks) {
        truncated = true
        break
      }
      chunks.push({ chunkIndex: chunks.length, pageNum: page.pageNum, content })
    }
  }
  return { chunks, truncated }
}

export interface IngestInput {
  store: DataStore
  blobs: BlobStore
  lectureId: LectureId
  kind: DocumentKind
  filename: string
  bytes: Uint8Array
  /** Stored in `documents.meta` (exam documents: `{ questions: [...] }`). */
  meta?: Record<string, unknown>
  /** Exam documents only: segments the extracted text into the exam bank's questions. */
  extractExam?: ExamExtractor
}

export interface IngestResult {
  document: DocumentRow
  chunkCount: number
  /** True when the document had more than MAX_CHUNKS chunks and the rest was dropped. */
  truncated: boolean
}

/** Throws `IngestError` (413 too large, 422 unreadable or scanned) before writing anything. */
export async function ingestPdf(input: IngestInput): Promise<IngestResult> {
  const pages = await extractPdfPages(input.bytes)
  const { chunks, truncated } = chunkPages(pages)
  // Exam documents: segment the text into exam-bank questions before the row is written. The extractor never throws; a
  // failure leaves the questions empty and the reason in `meta.extraction`, so the upload itself still works.
  const examMeta = input.kind === 'exam' && input.extractExam ? extractionMeta(await input.extractExam({ filename: input.filename, pages })) : {}
  const safeName = input.filename.replace(/[^\w.-]+/g, '_').slice(0, 120) || 'document.pdf'
  const storageKey = `uploads/${input.lectureId}/${crypto.randomUUID()}-${safeName}`
  await input.blobs.put(storageKey, input.bytes)
  const document = await input.store.createDocument({
    lectureId: input.lectureId,
    kind: input.kind,
    filename: input.filename,
    storageKey,
    status: 'ready',
    meta: { ...examMeta, ...input.meta },
  })
  await input.store.insertChunks(document.id, input.lectureId, chunks)
  return { document, chunkCount: chunks.length, truncated }
}

/**
 * The frozen factory (server/index.ts wires it): uploads go to S3 or the local volume, per the server env.
 * `blobs` is only injectable so tests can point it at a temp directory.
 */
export function createIngestDocument(store: DataStore, blobs: BlobStore = createBlobStore(), extractExam?: ExamExtractor): IngestDocument {
  return async ({ lectureId, kind, filename, bytes }) => {
    const { document, chunkCount } = await ingestPdf({ store, blobs, lectureId, kind, filename, bytes, extractExam })
    return { document, chunkCount }
  }
}
