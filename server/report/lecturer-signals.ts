/**
 * What the tutor adds to the professor's Socratic report (`server/socratic/report-data.ts`), per roadmap concept —
 * strictly class-level only (issue #55):
 *   - aggregated count of distinct students the tutor flagged (`flag_for_lecturer`) on each concept (never student
 *     ids, student names, individual reasons, or student quotes);
 *   - wrong options students picked in `ask_check`, which the foundational-question pipeline does not see
 *     (the visual mode's checks, and concepts the professor wrote no foundational questions for);
 *   - wrong ideas students put in words with "Explain my thinking" that are not on the professor's list: the code's neutral
 *     summary (never the student's words; listed only when at least `MIN_GROUP` students share it), recorded on the explanation message (`uiPayload.socraticExplain`).
 * Anonymity mirrors `server/socratic/report.ts` (`MIN_GROUP = 3`): every exposed count requires at least `MIN_GROUP`
 * distinct students; smaller groups are withheld (`null`) or omitted. The caller passes the students the report may
 * count (the visitor's own sandbox in the public demo, and only students who worked on the lecture); nothing here
 * widens that set. Pure code, no AI, and never the answer key. Real-students cohort only: the simulated class is public.
 */
import type { LecturerMisconception, LecturerSignal } from '../../shared/modes/socratic'
import { collectFlags } from '../agent/shared/tools/flag-for-lecturer'
import type { AnswerRow, DataStore } from '../db/ports'
import type { StoredExplanation } from '../agent/modes/socratic/explain'
import { MIN_GROUP } from '../socratic/report'

/** `ask_check` rows only: `ask_socratic` rows belong to the foundational pipeline and are counted there. */
function checkPicks(answers: readonly AnswerRow[]): Array<{ studentId: string; nodeId: string; id: string; text: string | null }> {
  const out: Array<{ studentId: string; nodeId: string; id: string; text: string | null }> = []
  for (const a of answers) {
    if (a.questionKind !== 'ask_check' || !a.nodeId || a.correct === true) continue
    const typed = Array.isArray(a.meta.misconceptions) ? a.meta.misconceptions : []
    const withText = typed.flatMap((m) => {
      const { id, text } = (m ?? {}) as { id?: unknown; text?: unknown }
      return typeof id === 'string' && id !== '' ? [{ id, text: typeof text === 'string' && text !== '' ? text : null }] : []
    })
    // Rows saved before the option text was kept carry only the ids.
    const picks = withText.length > 0 ? withText : (Array.isArray(a.meta.misconceptionIds) ? a.meta.misconceptionIds : []).flatMap((id) => (typeof id === 'string' && id !== '' ? [{ id, text: null }] : []))
    for (const p of picks) out.push({ studentId: a.studentId, nodeId: a.nodeId, ...p })
  }
  return out
}

/** The unknown ideas recorded by "Explain my thinking" (server/agent/modes/socratic/explain.ts), one entry per student and summary. */
async function collectUnknownIdeas(store: DataStore, lectureId: string, only: ReadonlySet<string>): Promise<Array<{ studentId: string; nodeId: string; summary: string }>> {
  const found: Array<{ studentId: string; nodeId: string; summary: string }> = []
  for (const session of (await store.listSessionsForLecture(lectureId)).filter((s) => only.has(s.userId))) {
    for (const m of await store.listMessages(session.id)) {
      if (m.role !== 'user') continue
      const e = (m.uiPayload as { socraticExplain?: Partial<StoredExplanation> } | null)?.socraticExplain
      const summary = e?.unknown?.summary?.trim()
      if (e && typeof e.nodeId === 'string' && summary) found.push({ studentId: session.userId, nodeId: e.nodeId, summary })
    }
  }
  return found
}

export async function lecturerSignals(
  store: DataStore,
  lectureId: string,
  input: {
    /** Roadmap order. */
    nodes: ReadonlyArray<{ id: string; title: string }>
    /** The students this report may count: visible and active on the lecture (ids only; names are never read). */
    students: ReadonlyArray<{ id: string }>
    /** Every answer row of the lecture; filtered to `students` here. */
    answers: readonly AnswerRow[]
  },
): Promise<LecturerSignal[]> {
  const ids = new Set(input.students.map((s) => s.id))
  if (ids.size < MIN_GROUP) return []

  const answers = input.answers.filter((a) => ids.has(a.studentId))
  const flags = await collectFlags(store, lectureId, ids)
  const picks = checkPicks(answers)
  const ideas = await collectUnknownIdeas(store, lectureId, ids)
  // Anonymity as the rest of the report: with fewer than MIN_GROUP students who answered, no misconception count is shown.
  const cohortTooSmall = new Set(answers.map((a) => a.studentId)).size < MIN_GROUP

  const signals: LecturerSignal[] = []
  for (const node of input.nodes) {
    const flaggedCount = new Set(flags.filter((f) => f.nodeId === node.id).map((f) => f.studentId)).size
    const flaggedStudents = flaggedCount >= MIN_GROUP ? flaggedCount : null

    const answeredHere = new Set(answers.filter((a) => a.nodeId === node.id && a.questionKind === 'ask_check').map((a) => a.studentId)).size
    const hidden = cohortTooSmall || answeredHere < MIN_GROUP
    let misconceptions: LecturerMisconception[] | null = null
    if (!hidden) {
      const byId = new Map<string, { students: Set<string>; texts: string[] }>()
      for (const p of picks) {
        if (p.nodeId !== node.id) continue
        const e = byId.get(p.id) ?? { students: new Set<string>(), texts: [] }
        e.students.add(p.studentId)
        if (p.text && !e.texts.includes(p.text)) e.texts.push(p.text)
        byId.set(p.id, e)
      }
      misconceptions = [...byId]
        .filter(([, e]) => e.students.size >= MIN_GROUP)
        .map(([id, e]) => ({ id, text: e.texts[0] ?? null, students: e.students.size }))
        .sort((a, b) => b.students - a.students || a.id.localeCompare(b.id))
    }

    // Same bar as every count: at least MIN_GROUP distinct students explained an idea off the professor's list here.
    const here = ideas.filter((i) => i.nodeId === node.id)
    const ideaStudents = new Set(here.map((i) => i.studentId)).size
    // The count is the class-level signal; a summary is listed only when at least `MIN_GROUP` students share it, so no single student's wording shows.
    const sharers = new Map<string, Set<string>>()
    for (const i of here) sharers.set(i.summary, (sharers.get(i.summary) ?? new Set<string>()).add(i.studentId))
    const shared = [...sharers].filter(([, who]) => who.size >= MIN_GROUP).sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0])).map(([summary]) => summary)
    const unknownIdeas = ideaStudents >= MIN_GROUP ? { students: ideaStudents, ideas: shared.slice(0, 5) } : undefined

    if (flaggedStudents === null && (misconceptions === null || misconceptions.length === 0) && !unknownIdeas) continue
    signals.push({ nodeId: node.id, title: node.title, flaggedStudents, misconceptions, ...(unknownIdeas ? { unknownIdeas } : {}) })
  }
  return signals
}
