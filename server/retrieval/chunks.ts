/**
 * Full-text search over a lecture's chunks (Postgres `tsvector`), used by pg-store `searchChunks`.
 * The memory store has its own term-count scorer; both return best first.
 */
import { sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type { LectureId } from '../../shared/core'
import type { ChunkHit } from '../db/ports'
import type * as schema from '../db/schema'

interface HitRow extends Record<string, unknown> {
  id: string
  document_id: string
  lecture_id: string
  chunk_index: number
  page_num: number | null
  content: string
  filename: string
  rank: number
}

const toHit = (r: HitRow): ChunkHit => ({
  id: r.id,
  documentId: r.document_id,
  lectureId: r.lecture_id,
  chunkIndex: r.chunk_index,
  pageNum: r.page_num,
  content: r.content,
  filename: r.filename,
  rank: Number(r.rank),
})

/** Search terms: lowercase words of 2+ characters (single letters are noise for retrieval). */
export function searchTerms(query: string): string[] {
  return [...new Set(query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 1))]
}

/**
 * `plainto_tsquery` (all words must match) ranked with `ts_rank`; when that finds nothing, a substring
 * (ILIKE) fallback over any of the terms, ranked by how many terms the chunk contains.
 */
export async function searchChunks(
  db: Pick<PostgresJsDatabase<typeof schema>, 'execute'>,
  lectureId: LectureId,
  query: string,
  limit: number,
): Promise<ChunkHit[]> {
  const terms = searchTerms(query)
  if (terms.length === 0 || limit <= 0) return []

  const fts = await db.execute<HitRow>(sql`
    SELECT c.id, c.document_id, c.lecture_id, c.chunk_index, c.page_num, c.content, d.filename,
           ts_rank(c.tsv, q.query) AS rank
    FROM document_chunks c
    JOIN documents d ON d.id = c.document_id
    CROSS JOIN (SELECT plainto_tsquery('english', ${terms.join(' ')}) AS query) q
    WHERE c.lecture_id = ${lectureId} AND c.tsv @@ q.query
    ORDER BY rank DESC, c.chunk_index ASC
    LIMIT ${limit}
  `)
  if (fts.length > 0) return fts.map(toHit)

  const patterns = terms.map((t) => `%${t.replace(/[\\%_]/g, '\\$&')}%`)
  const matches = sql.join(
    patterns.map((p) => sql`(c.content ILIKE ${p})::int`),
    sql` + `,
  )
  const like = await db.execute<HitRow>(sql`
    SELECT c.id, c.document_id, c.lecture_id, c.chunk_index, c.page_num, c.content, d.filename,
           (${matches})::float / ${terms.length} AS rank
    FROM document_chunks c
    JOIN documents d ON d.id = c.document_id
    WHERE c.lecture_id = ${lectureId} AND (${matches}) > 0
    ORDER BY rank DESC, c.chunk_index ASC
    LIMIT ${limit}
  `)
  return like.map(toHit)
}
