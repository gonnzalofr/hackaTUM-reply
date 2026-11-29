/**
 * The "how to adapt the lecture" suggestion for one foundational question of the professor's Socratic report.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * Code decides WHAT matters (the question's numbers from report.ts, its most common misconception and the professor's
 * correction, the matching slide excerpts); the AI only WRITES the advice. The AI never states numbers of its own: the
 * screen shows the report's numbers. Any AI failure falls back to a template built from the professor's own correction
 * text (`source: "template"`). Results are cached per question and answer count.
 */
import type { QuestionSuggestion } from '../../shared/modes/socratic'
import type { PrerequisiteLesson } from './lesson'
import type { QuestionStats } from './report'

export interface SlideExcerpt {
  filename: string
  page: number | null
  text: string
}

export interface SuggestionInput {
  topicTitle: string
  keyConcept: string
  stats: QuestionStats
  lesson: PrerequisiteLesson
  excerpts: SlideExcerpt[]
}

export type { QuestionSuggestion } from '../../shared/modes/socratic'

export type SuggestionWriter = (input: SuggestionInput) => Promise<Omit<QuestionSuggestion, 'source'>>

const pct = (x: number) => `${Math.round(x * 100)}%`

/** The fallback: the professor's own correction text, framed by the report's numbers. */
export function templateSuggestion(input: SuggestionInput): QuestionSuggestion {
  const { stats, lesson } = input
  const top = stats.topMisconception
  if (!top) {
    return {
      reviseConcepts: [lesson.name],
      adaptLesson: `No dominant misconception on this question yet. Keep the lecture's treatment of ${lesson.name.toLowerCase()} as planned.`,
      slideHint: null,
      source: 'template',
    }
  }
  const persistent = stats.afterWrong && stats.afterWrong.revealed >= 0.25
  return {
    reviseConcepts: [`Why "${top.belief}" is wrong`, lesson.name],
    adaptLesson:
      `${pct(top.share)} of the class chose an answer based on the belief "${top.belief}". ` +
      `Address it early in the lecture: ${top.correction}` +
      (persistent ? ` ${pct(stats.afterWrong!.revealed)} of those who got it wrong still did after 3 follow-ups, so a short worked example in class is worth it.` : ''),
    slideHint: input.excerpts[0] ? `${input.excerpts[0].filename}${input.excerpts[0].page ? `, page ${input.excerpts[0].page}` : ''}` : null,
    source: 'template',
  }
}

let writer: SuggestionWriter | null = null
/** Replace the AI writer (tests); `null` restores the live one. */
export function setSuggestionWriter(fn: SuggestionWriter | null): void {
  writer = fn
}

const cache = new Map<string, QuestionSuggestion>()
/** Most suggestions kept; past it the oldest is evicted (the key carries the lecture, question and answer count). */
export const SUGGESTION_CACHE_MAX = 200
/** Entries in the cache (tests). */
export const suggestionCacheSize = (): number => cache.size
/** Clear cached suggestions (tests). */
export function clearSuggestionCache(): void {
  cache.clear()
}

/**
 * Drops sentences that describe how the class did ("Most of the class got this right…"): the screen shows the real
 * numbers, and live runs showed Haiku misreading them (calling a 50% question "mostly right"). Code keeps the numbers.
 */
export function stripResultClaims(text: string): string {
  const sentences = text.match(/[^.!?]+[.!?]+(\s+|$)|[^.!?]+$/g) ?? [text]
  const claim = /\b(most|majority|almost (all|everyone)|everyone|nobody|half|a third|a quarter|minority|few|many|\d+\s*%)\b[^.!?]*\b(class|students|right|wrong|correct|missed|got)\b/i
  const kept = sentences.filter((s) => !claim.test(s))
  // Nothing left = the whole text was about the results: return '' so the caller falls back to the template.
  return kept.join('').trim()
}

export async function questionSuggestion(
  lectureId: string,
  input: SuggestionInput,
  liveWriter: () => Promise<SuggestionWriter>,
): Promise<QuestionSuggestion> {
  const key = `${lectureId}:${input.stats.questionId}:${input.stats.answered}`
  const hit = cache.get(key)
  if (hit) return hit
  let out: QuestionSuggestion
  try {
    const write = writer ?? (await liveWriter())
    const raw = await write(input)
    out = {
      reviseConcepts: raw.reviseConcepts.map((c) => c.trim()).filter(Boolean).slice(0, 3),
      adaptLesson: stripResultClaims(raw.adaptLesson.trim()),
      slideHint: raw.slideHint?.trim() || null,
      source: 'ai',
    }
    if (!out.adaptLesson || out.reviseConcepts.length === 0) throw new Error('empty suggestion')
  } catch {
    out = templateSuggestion(input)
  }
  cache.set(key, out)
  for (const oldest of cache.keys()) {
    if (cache.size <= SUGGESTION_CACHE_MAX) break
    cache.delete(oldest)
  }
  return out
}
