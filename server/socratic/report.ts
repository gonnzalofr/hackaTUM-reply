/**
 * The professor's Socratic report: class-level statistics on the foundational questions of one lecture.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md). Pure code, no AI: every number here is computed.
 *
 * Decisions (Bart, 2026-11-28):
 *   - Class level only: never which student picked what. A question or topic with fewer than MIN_GROUP students
 *     shows its count but no breakdown, so a small group cannot be singled out.
 *   - First try only for accuracy: each student's first answer to a foundational question; follow-ups are separate.
 *   - Engagement is ESTIMATED FROM ANSWER ACCURACY, not emotions: "struggled" = the accuracy-based engagement
 *     estimate (85% sweet spot) reached moderate/high frustration; "found it easy" = every first try on the topic right.
 *   - Question-quality flags (item analysis) are left for later: docs/socratic-to-revise.md, "Later".
 */
import type { QuestionStats, ReportCohort, SocraticReport, TopicStats, OptionShare } from '../../shared/modes/socratic'
import type { AnswerRow } from '../db/ports'
import { engagementFrom } from './engagement'
import type { Mcq } from './followup'
import type { PrerequisiteLesson } from './lesson'

/** Below this many students, a group's breakdown is hidden (anonymity). */
export const MIN_GROUP = 3
/** Below this many answers, a question is marked "few answers" in rankings. */
export const FEW_ANSWERS = 5
/** Follow-ups after a wrong foundational answer before the tutor reveals the answer (the mode's MAX_FOLLOWUPS). */
export const FOLLOWUP_CAP = 3

// ── Output: the shared contract (shared/modes/socratic.ts), also used by the teacher screen ──
export type { OptionShare, QuestionStats, SocraticReport, TopicStats } from '../../shared/modes/socratic'

// ── Input ───────────────────────────────────────────────────────────────────

interface SocraticAnswer {
  row: AnswerRow
  source: 'foundational' | 'followup'
  questionId: string | null
  pickedLabel: string | null
  misconceptionId: string | null
  time: number
}

function parse(rows: readonly AnswerRow[]): SocraticAnswer[] {
  const out: SocraticAnswer[] = []
  for (const row of rows) {
    if (row.questionKind !== 'ask_socratic') continue
    const m = row.meta as { source?: unknown; questionId?: unknown; pickedLabel?: unknown; misconceptionId?: unknown }
    if (m.source !== 'foundational' && m.source !== 'followup') continue
    out.push({
      row,
      source: m.source,
      questionId: typeof m.questionId === 'string' ? m.questionId : null,
      pickedLabel: typeof m.pickedLabel === 'string' ? m.pickedLabel : null,
      misconceptionId: typeof m.misconceptionId === 'string' ? m.misconceptionId : null,
      time: Date.parse(row.createdAt) || 0,
    })
  }
  // Oldest first; ties broken by id so the order is stable.
  return out.sort((a, b) => a.time - b.time || (a.row.id < b.row.id ? -1 : 1))
}

const rate = (num: number, den: number) => (den > 0 ? num / den : null)
const median = (xs: number[]) => {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

// ── The report ──────────────────────────────────────────────────────────────

export function buildSocraticReport(input: {
  lectureId: string
  /** Roadmap order: one entry per node; nodes without the professor's questions are skipped. */
  nodes: ReadonlyArray<{ id: string; title: string }>
  lessons: ReadonlyArray<PrerequisiteLesson>
  answers: readonly AnswerRow[]
  /** Students in the class (real + simulated). */
  roster: number
  simulatedStudents?: number
  cohort?: ReportCohort
  demoClassAvailable?: boolean
}): SocraticReport {
  const lessonOf = new Map(input.lessons.map((l) => [l.conceptId, l]))
  const nodes = input.nodes.filter((n) => lessonOf.has(n.id))
  const all = parse(input.answers).filter((a) => a.row.nodeId !== null && lessonOf.has(a.row.nodeId))
  const questions: Mcq[] = nodes.flatMap((n) => lessonOf.get(n.id)!.pool)
  const questionIds = new Set(questions.map((q) => q.id))

  // First try = each student's earliest foundational answer to each question.
  const firstTry = new Map<string, Map<string, SocraticAnswer>>() // questionId -> studentId -> answer
  for (const a of all) {
    if (a.source !== 'foundational' || !a.questionId || !questionIds.has(a.questionId)) continue
    const byStudent = firstTry.get(a.questionId) ?? new Map()
    if (!byStudent.has(a.row.studentId)) byStudent.set(a.row.studentId, a)
    firstTry.set(a.questionId, byStudent)
  }

  // Per student: first-try results across all questions.
  const perStudent = new Map<string, Map<string, boolean>>() // studentId -> questionId -> correct
  for (const [qid, byStudent] of firstTry) {
    for (const [sid, a] of byStudent) {
      const m = perStudent.get(sid) ?? new Map()
      m.set(qid, a.row.correct === true)
      perStudent.set(sid, m)
    }
  }
  const studentRate = (sid: string, exclude?: string) => {
    const m = perStudent.get(sid)!
    const vals = [...m].filter(([q]) => q !== exclude).map(([, ok]) => ok)
    return vals.length ? vals.filter(Boolean).length / vals.length : null
  }

  // Participation
  const total = questions.length
  const completed = [...perStudent.values()].filter((m) => m.size >= total).length
  const started = perStudent.size - completed
  // Counted on who actually answered, not on class size: in a class of 10 with one participant, "1 finished" still
  // says who took part. The simulated class (30) is above the threshold.
  const smallRealCohort = (input.cohort ?? 'students') === 'students' && perStudent.size < MIN_GROUP
  const participation = { completed: smallRealCohort ? null : completed, started: smallRealCohort ? null : started, notStarted: smallRealCohort ? null : Math.max(0, input.roster - perStudent.size), foundationalQuestions: total }

  // Class first-try accuracy
  const rates = [...perStudent.keys()].map((sid) => studentRate(sid)!).filter((r) => r !== null)
  const band = (r: number) => (r < 0.5 ? 'below 50%' : r < 0.8 ? '50–79%' : '80% and above') as SocraticReport['firstTry']['distribution'][number]['band']
  const distribution = (['below 50%', '50–79%', '80% and above'] as const).map((b) => ({ band: b, students: rates.filter((r) => band(r) === b).length }))
  // A band of 1 or 2 students singles them out. Then the WHOLE spread is withheld (one hidden band could be worked out
  // from the total). Only for real students: the simulated class is not real people.
  const noSmallBand = distribution.every((d) => d.students === 0 || d.students >= MIN_GROUP)
  const showSpread = rates.length >= MIN_GROUP && (noSmallBand || input.cohort === 'simulated')
  const firstTrySummary = {
    classAverage: rates.length >= MIN_GROUP ? rates.reduce((s, r) => s + r, 0) / rates.length : null,
    students: smallRealCohort ? null : rates.length,
    distribution: showSpread ? distribution : [],
  }

  // Where each student's accuracy-based engagement estimate ends (all their answers, follow-ups included). Same
  // anonymity rule as the score spread: a zone of 1 or 2 real students withholds the whole split.
  const zones = [...perStudent.keys()].map((sid) => engagementFrom(all.filter((a) => a.row.studentId === sid).map((a) => a.row.correct === true)).zone)
  const zoneCounts = (['frustration', 'sweet_spot', 'boredom'] as const).map((zone) => ({ zone, students: zones.filter((z) => z === zone).length }))
  const showZones = zones.length >= MIN_GROUP && (input.cohort === 'simulated' || zoneCounts.every((z) => z.students === 0 || z.students >= MIN_GROUP))

  // Follow-ups a student did after a given foundational answer, until their next foundational answer on the node.
  const followUpsAfter = (a: SocraticAnswer): SocraticAnswer[] => {
    const out: SocraticAnswer[] = []
    for (const b of all) {
      if (b.row.studentId !== a.row.studentId || b.row.nodeId !== a.row.nodeId || b.time < a.time || b === a) continue
      if (b.source === 'foundational') break
      out.push(b)
    }
    return out
  }

  // Questions
  const questionStats: QuestionStats[] = questions.map((q) => {
    const nodeId = q.conceptId
    const lesson = lessonOf.get(nodeId)!
    const answers = [...(firstTry.get(q.id)?.values() ?? [])]
    const n = answers.length
    const hidden = n < MIN_GROUP
    const base = { questionId: q.id, nodeId, stem: q.stem, answered: hidden ? null : n, hidden, fewAnswers: n < FEW_ANSWERS }
    if (hidden) return { ...base, correctRate: null, options: null, dontKnowShare: null, topMisconception: null, afterWrong: null }

    const picks = new Map<string, number>() // optionId -> count
    let dontKnow = 0
    for (const a of answers) {
      if (a.row.dontKnow) {
        dontKnow++
        continue
      }
      const opt = q.options.find((o) => o.text === a.pickedLabel)
      if (opt) picks.set(opt.id, (picks.get(opt.id) ?? 0) + 1)
    }
    const correctCount = answers.filter((a) => a.row.correct === true).length
    const options: OptionShare[] = q.options.map((o) => ({
      optionId: o.id,
      label: o.text,
      correct: o.correct,
      misconceptionId: o.misconceptionId,
      belief: o.misconceptionId ? (lesson.misconceptions.find((m) => m.id === o.misconceptionId)?.text ?? null) : null,
      share: (picks.get(o.id) ?? 0) / n,
    }))

    // Most common misconception among the wrong picks
    const misCount = new Map<string, number>()
    for (const o of q.options) if (!o.correct && o.misconceptionId) misCount.set(o.misconceptionId, (misCount.get(o.misconceptionId) ?? 0) + (picks.get(o.id) ?? 0))
    const [topId, topN] = [...misCount].sort((a, b) => b[1] - a[1])[0] ?? [null, 0]
    const topMis = topId && topN > 0 ? lesson.misconceptions.find((m) => m.id === topId) : undefined
    const topMisconception = topMis ? { id: topMis.id, belief: topMis.text, correction: topMis.correction, share: topN / n } : null

    // After a wrong first try: resolved in the follow-ups, revealed after the cap, or still in progress
    const wrong = answers.filter((a) => a.row.correct !== true)
    let resolved = 0
    let revealed = 0
    for (const a of wrong) {
      const f = followUpsAfter(a)
      if (f.some((b) => b.row.correct === true)) resolved++
      else if (f.length >= FOLLOWUP_CAP) revealed++
    }
    const afterWrong =
      wrong.length >= MIN_GROUP
        ? { wrong: wrong.length, resolved: resolved / wrong.length, revealed: revealed / wrong.length, inProgress: (wrong.length - resolved - revealed) / wrong.length }
        : null

    return { ...base, correctRate: correctCount / n, options, dontKnowShare: dontKnow / n, topMisconception, afterWrong }
  })

  // Topics
  const topics: TopicStats[] = nodes.map((node) => {
    const lesson = lessonOf.get(node.id)!
    const onNode = all.filter((a) => a.row.nodeId === node.id)
    const students = [...new Set(onNode.map((a) => a.row.studentId))]
    const hidden = students.length < MIN_GROUP
    const base = { nodeId: node.id, title: node.title, questions: lesson.pool.length, students: hidden || smallRealCohort ? null : students.length, hidden: hidden || smallRealCohort }
    if (base.hidden) return { ...base, firstTryCorrectRate: null, struggled: null, foundEasy: null, dontKnowRate: null, medianMinutes: null }

    const firsts = lesson.pool.flatMap((q) => [...(firstTry.get(q.id)?.values() ?? [])])
    let struggled = 0
    let easy = 0
    const minutes: number[] = []
    for (const sid of students) {
      const mine = onNode.filter((a) => a.row.studentId === sid)
      const outcomes = mine.map((a) => a.row.correct === true)
      let s = false
      for (let i = 1; i <= outcomes.length; i++) {
        const st = engagementFrom(outcomes.slice(0, i))
        if (st.zone === 'frustration' && (st.level === 'moderate' || st.level === 'high')) s = true
      }
      const myFirsts = firsts.filter((a) => a.row.studentId === sid)
      if (s) struggled++
      if (myFirsts.length >= 2 && myFirsts.every((a) => a.row.correct === true)) easy++
      if (mine.length >= 2) minutes.push((mine[mine.length - 1].time - mine[0].time) / 60000)
    }
    return {
      ...base,
      firstTryCorrectRate: rate(firsts.filter((a) => a.row.correct === true).length, firsts.length),
      struggled: struggled / students.length,
      foundEasy: easy / students.length,
      dontKnowRate: onNode.filter((a) => a.row.dontKnow).length / onNode.length,
      medianMinutes: minutes.length >= MIN_GROUP ? median(minutes) : null,
    }
  })

  const hardest = questionStats
    .filter((q) => !q.hidden && q.correctRate !== null)
    .sort((a, b) => a.correctRate! - b.correctRate! || (b.answered ?? 0) - (a.answered ?? 0))
    .slice(0, 5)
    .map((q) => q.questionId)

  return {
    lectureId: input.lectureId,
    cohort: input.cohort ?? 'students',
    demoClassAvailable: input.demoClassAvailable ?? false,
    roster: smallRealCohort ? null : input.roster,
    simulatedStudents: input.simulatedStudents ?? 0,
    participation,
    firstTry: firstTrySummary,
    engagement: showZones ? zoneCounts : [],
    topics,
    hardest,
    questions: questionStats,
  }
}
