/** Formatting shared by the professor report views. */
import type { QuestionStats, SocraticReport as Report } from '@shared/modes/socratic'

export const pct = (x: number | null | undefined) => (x === null || x === undefined ? '—' : `${Math.round(x * 100)}%`)

/** The seeded lesson the demo is built on: the one on /teacher, and never the one /teacher/new drafts on. */
export const DEMO_LECTURE_ID = 'lecture-precalc-1'

/** The hardest visible questions with their numbers, hardest first. */
export const hardestOf = (report: Report): QuestionStats[] => report.hardest.flatMap((id) => report.questions.filter((q) => q.questionId === id))
