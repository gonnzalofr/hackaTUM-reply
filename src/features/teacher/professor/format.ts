/** Formatting shared by the professor report views. */
import type { QuestionStats, SocraticReport as Report } from '@shared/modes/socratic'

export const pct = (x: number | null | undefined) => (x === null || x === undefined ? '—' : `${Math.round(x * 100)}%`)

/** The hardest visible questions with their numbers, hardest first. */
export const hardestOf = (report: Report): QuestionStats[] => report.hardest.map((id) => report.questions.find((q) => q.questionId === id)!)
