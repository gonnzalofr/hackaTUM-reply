/**
 * What the tutor adds to the professor's Socratic report (`server/socratic/report-data.ts`), per roadmap concept:
 *   - the flags the tutor raised for the lecturer (`flag_for_lecturer`), with the student's name and reason;
 *   - the wrong options students picked in `ask_check`, which the foundational-question pipeline does not see
 *     (the visual mode's checks, and concepts the professor wrote no foundational questions for).
 * The caller passes the students the report may count (the visitor's own sandbox in the public demo, and only students
 * who worked on the lecture); nothing here widens that set. Pure code, no AI, and never the answer key: a misconception
 * is its id plus the wrong option's text as the students saw it. Real-students cohort only: the simulated class is public.
 */
import type { LecturerSignal, TutorFlag } from '../../shared/modes/socratic'
import { collectFlags } from '../agent/shared/tools/flag-for-lecturer'
import type { AnswerRow, DataStore } from '../db/ports'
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

export async function lecturerSignals(
  store: DataStore,
  lectureId: string,
  input: {
    /** Roadmap order. */
    nodes: ReadonlyArray<{ id: string; title: string }>
    /** The students this report may count: visible and active on the lecture. */
    students: ReadonlyArray<{ id: string; name: string }>
    /** Every answer row of the lecture; filtered to `students` here. */
    answers: readonly AnswerRow[]
  },
): Promise<LecturerSignal[]> {
  const ids = new Set(input.students.map((s) => s.id))
  const names = new Map(input.students.map((s) => [s.id, s.name]))
  const answers = input.answers.filter((a) => ids.has(a.studentId))
  const flags = ids.size > 0 ? await collectFlags(store, lectureId, ids) : []
  const picks = checkPicks(answers)
  // Anonymity as the rest of the report: with fewer than MIN_GROUP students who answered, no misconception count is shown.
  const cohortTooSmall = new Set(answers.map((a) => a.studentId)).size < MIN_GROUP

  const signals: LecturerSignal[] = []
  for (const node of input.nodes) {
    const tutorFlags: TutorFlag[] = flags
      .filter((f) => f.nodeId === node.id)
      .map((f) => ({ studentName: names.get(f.studentId) ?? f.studentId, reason: f.reason, misconception: f.misconception, at: f.at }))
    const mine = picks.filter((p) => p.nodeId === node.id)
    const answeredHere = new Set(answers.filter((a) => a.nodeId === node.id && a.questionKind === 'ask_check').map((a) => a.studentId)).size
    const hidden = cohortTooSmall || answeredHere < MIN_GROUP
    const byId = new Map<string, { students: Set<string>; texts: string[] }>()
    for (const p of mine) {
      const e = byId.get(p.id) ?? { students: new Set<string>(), texts: [] }
      e.students.add(p.studentId)
      if (p.text && !e.texts.includes(p.text)) e.texts.push(p.text)
      byId.set(p.id, e)
    }
    const misconceptions = hidden
      ? null
      : [...byId].map(([id, e]) => ({ id, text: e.texts[0] ?? null, students: e.students.size })).sort((a, b) => b.students - a.students || a.id.localeCompare(b.id))
    if (tutorFlags.length === 0 && (hidden || (misconceptions?.length ?? 0) === 0)) continue
    signals.push({ nodeId: node.id, title: node.title, flags: tutorFlags, misconceptions })
  }
  return signals
}
