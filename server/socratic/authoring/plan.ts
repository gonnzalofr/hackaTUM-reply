/**
 * The professor's lesson plan: upload → suggested concepts → professor picks 3–5 → questions written and solved blind →
 * professor reviews → approval. Code decides the structure, the limits and what may be approved; the AI writes.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/lesson-plan.md).
 */
import {
  AI_QUESTIONS_PER_CONCEPT,
  MAX_CONCEPTS,
  MAX_QUESTIONS_PER_CONCEPT,
  MIN_CONCEPTS,
  MIN_QUESTIONS_PER_CONCEPT,
  type ChooseConcepts,
  type LessonPlan,
  type PlanConcept,
  type PlanMisconception,
  type PlanQuestion,
  type TeacherQuestion,
} from '../../../shared/modes/socratic-authoring'
import type { DataStore, Lecture } from '../../db/ports'
import { extractPdfPages } from '../../ingestion/pdf-extract'
import { createBlobStore } from '../../ingestion/blob-store'
import { checkStructure, type Mcq } from '../followup'
import { DEMO_LECTURE_ID } from '../foundational'
import type { PrerequisiteLesson } from '../lesson'
import type { AuthoringAi, ConceptIdea, QuestionIdea } from './ai'

/** A request the plan cannot accept; the route turns `status` into the HTTP status. */
export class PlanError extends Error {
  status: 404 | 409 | 422
  constructor(status: 404 | 409 | 422, message: string) {
    super(message)
    this.status = status
  }
}

/** About 10k tokens: enough for a lecture deck, small enough to send with every writing call. */
export const MATERIAL_MAX_CHARS = 40_000
/** Extra attempts for an AI question that fails the structure check or the blind solve. */
export const MAX_RETRIES = 2

// ── Material ────────────────────────────────────────────────────────────────

/**
 * The lecture's slides and textbook pages, never past exams (as read_material). Uploaded PDFs are re-read in full;
 * documents without a file (the seeded demo) fall back to a search of their chunks.
 */
export async function lectureMaterial(store: DataStore, lecture: Lecture): Promise<string> {
  const documents = (await store.listDocuments(lecture.id)).filter((d) => d.kind !== 'exam')
  if (documents.length === 0) throw new PlanError(409, 'Upload the slides first: there is no lecture material yet.')
  const blobs = createBlobStore()
  const parts: string[] = []
  const unread: string[] = []
  for (const d of documents) {
    try {
      const pages = await extractPdfPages(await blobs.get(d.storageKey))
      parts.push(`## ${d.filename}\n${pages.map((p) => p.text).join('\n\n')}`)
    } catch {
      unread.push(d.id)
    }
  }
  if (unread.length) {
    const roadmap = await store.getRoadmap(lecture.id, 'published')
    const query = [lecture.title, ...(roadmap?.nodes.map((n) => `${n.title} ${n.summary}`) ?? [])].join(' ')
    const hits = (await store.searchChunks(lecture.id, query, 60)).filter((h) => unread.includes(h.documentId))
    hits.sort((a, b) => a.filename.localeCompare(b.filename) || a.chunkIndex - b.chunkIndex)
    parts.push(...hits.map((h) => `## ${h.filename}${h.pageNum ? `, page ${h.pageNum}` : ''}\n${h.content}`))
  }
  if (parts.length === 0) throw new PlanError(409, 'The uploaded material could not be read.')
  return parts.join('\n\n').slice(0, MATERIAL_MAX_CHARS)
}

// ── Concepts ────────────────────────────────────────────────────────────────

export function slug(name: string): string {
  const s = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return s.slice(0, 48).replace(/-+$/, '') || 'concept'
}

function unique(base: string, taken: Set<string>): string {
  let id = base
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
  taken.add(id)
  return id
}

function withMisconceptionIds(list: ReadonlyArray<{ text: string; correction: string }>): PlanMisconception[] {
  const taken = new Set<string>()
  return list.map((m) => ({ id: unique(slug(m.text), taken), text: m.text, correction: m.correction }))
}

/** `existing` are the current roadmap nodes: a concept with the same name keeps that node's id. */
function toConcept(idea: ConceptIdea, source: PlanConcept['source'], taken: Set<string>, existing: ReadonlyMap<string, string>): PlanConcept {
  const known = existing.get(slug(idea.name))
  const id = known && !taken.has(known) ? (taken.add(known), known) : unique(slug(idea.name), taken)
  return { id, name: idea.name, keyIdea: idea.keyIdea, misconceptions: withMisconceptionIds(idea.misconceptions), source }
}

async function roadmapNames(store: DataStore, lectureId: string): Promise<Map<string, string>> {
  const roadmap = await store.getRoadmap(lectureId, 'published')
  return new Map(roadmap?.nodes.map((n) => [slug(n.title), n.id]) ?? [])
}

/**
 * Step 1: the AI reads the material and proposes concepts, most important first. The three most important are
 * preselected, in teaching order; the professor changes them.
 */
export async function suggestPlan(store: DataStore, ai: AuthoringAi, lecture: Lecture, previous: LessonPlan | null): Promise<LessonPlan> {
  const material = await lectureMaterial(store, lecture)
  const roadmap = await store.getRoadmap(lecture.id, 'published')
  const ideas = await ai.suggestConcepts({ lectureTitle: lecture.title, material, existingNames: roadmap?.nodes.map((n) => n.title) ?? [] })
  const existing = await roadmapNames(store, lecture.id)
  const taken = new Set<string>()
  const suggestions = ideas.map((i) => toConcept(i, 'ai', taken, existing))
  return {
    lectureId: lecture.id,
    suggestions,
    concepts: suggestions
      .slice(0, MIN_CONCEPTS)
      .map((concept, i) => ({ concept, order: ideas[i].teachingOrder ?? i }))
      .sort((a, b) => a.order - b.order)
      .map((x) => x.concept),
    questions: [],
    approvedAt: previous?.approvedAt ?? null,
    dirty: true,
  }
}

/**
 * Step 2: the professor picks 3–5 concepts, by suggestion or by typing names (the AI fills in key idea and
 * misconceptions for those). Questions of concepts that stay are kept.
 */
export async function chooseConcepts(
  store: DataStore,
  ai: AuthoringAi,
  lecture: Lecture,
  plan: LessonPlan | null,
  choice: ChooseConcepts,
): Promise<LessonPlan> {
  const base: LessonPlan = plan ?? { lectureId: lecture.id, suggestions: [], concepts: [], questions: [], approvedAt: null, dirty: true }
  const known = new Map([...base.suggestions, ...base.concepts].map((c) => [c.id, c]))
  const names = new Set(choice.concepts.map((c) => slug(c.name)))
  if (names.size !== choice.concepts.length) throw new PlanError(422, 'Each concept needs a different name.')

  const typed = choice.concepts.filter((c) => !(c.id && known.has(c.id)) && !(c.keyIdea && c.misconceptions))
  let described: ConceptIdea[] = []
  if (typed.length) {
    // A typed concept does not need uploaded material, but uses it when there is some.
    const material = await lectureMaterial(store, lecture).catch(() => '')
    described = await ai.describeConcepts({ lectureTitle: lecture.title, material, names: typed.map((c) => c.name) })
  }
  const existing = await roadmapNames(store, lecture.id)
  const taken = new Set(choice.concepts.flatMap((c) => (c.id && known.has(c.id) ? [c.id] : [])))
  const concepts = choice.concepts.map((c): PlanConcept => {
    const before = c.id ? known.get(c.id) : undefined
    if (before) {
      return { ...before, name: c.name, keyIdea: c.keyIdea ?? before.keyIdea, misconceptions: c.misconceptions ?? before.misconceptions }
    }
    if (c.keyIdea && c.misconceptions) {
      const id = existing.get(slug(c.name))
      return { id: id && !taken.has(id) ? (taken.add(id), id) : unique(slug(c.name), taken), name: c.name, keyIdea: c.keyIdea, misconceptions: c.misconceptions, source: 'teacher' }
    }
    return toConcept(described[typed.indexOf(c)], 'teacher', taken, existing)
  })

  // A question survives if its concept stays and every misconception it uses is still listed.
  const questions = base.questions.filter((q) => {
    const concept = concepts.find((c) => c.id === q.conceptId)
    return concept !== undefined && q.options.every((o) => o.correct || concept.misconceptions.some((m) => m.id === o.misconceptionId))
  })
  return { ...base, concepts, questions, dirty: true }
}

// ── Questions ───────────────────────────────────────────────────────────────

export function toMcq(q: PlanQuestion): Mcq {
  return {
    id: q.id,
    conceptId: q.conceptId,
    stem: q.stem,
    options: q.options,
    targetMisconceptionId: null,
    intendedDifficulty: q.difficulty,
    explanation: q.explanation,
  }
}

const questionId = (conceptId: string) => `${conceptId}-${crypto.randomUUID().slice(0, 6)}`

/** Shuffled with labels A, B, C…, so the correct answer is not always first. */
function labelled(options: QuestionIdea['options'], random: () => number): PlanQuestion['options'] {
  const a = [...options]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a.map((o, i) => ({
    id: 'ABCD'[i],
    text: o.text,
    correct: o.correct,
    misconceptionId: o.correct ? null : o.misconceptionId,
    ...(!o.correct && o.whyWrong ? { whyWrong: o.whyWrong } : {}),
  }))
}

/** The second AI solves the question without the key. Returns what is wrong, or null. A failed call flags it too. */
export async function blindSolve(ai: AuthoringAi, q: Pick<PlanQuestion, 'stem' | 'options'>): Promise<string | null> {
  try {
    const answer = await ai.solve(q.stem, q.options.map(({ id, text }) => ({ id, text })))
    const key = q.options.find((o) => o.correct)!.id
    if (answer.chosenOptionId !== key) return `The second AI answered ${answer.chosenOptionId}, your key says ${key}.`
    const others = answer.alsoDefensibleOptionIds.filter((id) => id !== key)
    return others.length ? `The second AI thinks ${others.join(', ')} could also be correct.` : null
  } catch {
    return 'The second AI could not check this question.'
  }
}

const checked = (note: string | null): PlanQuestion['check'] => ({ status: note ? 'flagged' : 'passed', note })

/** One idea → a question, or null when its structure is invalid. */
async function assess(ai: AuthoringAi, concept: PlanConcept, idea: QuestionIdea, random: () => number): Promise<PlanQuestion | null> {
  const q: PlanQuestion = {
    id: questionId(concept.id),
    conceptId: concept.id,
    stem: idea.stem,
    options: labelled(idea.options, random),
    explanation: idea.explanation,
    difficulty: idea.difficulty,
    source: 'ai',
    check: checked(null),
  }
  if (checkStructure(toMcq(q), new Set(concept.misconceptions.map((m) => m.id)))) return null
  q.check = checked(await blindSolve(ai, q))
  return q
}

/**
 * The writer writes `count` questions, code checks their structure, the solver solves them. A failing question is
 * rewritten up to MAX_RETRIES times; one that still disagrees with the solver is kept, flagged, for the professor.
 */
export async function writeChecked(
  ai: AuthoringAi,
  concept: PlanConcept,
  material: string,
  options: { count: number; existing: string[]; instruction: string | null; random?: () => number },
): Promise<PlanQuestion[]> {
  const random = options.random ?? Math.random
  const passed: PlanQuestion[] = []
  let flagged: PlanQuestion[] = []
  let note: string | null = null
  for (let attempt = 0; attempt <= MAX_RETRIES && passed.length < options.count; attempt++) {
    let ideas: QuestionIdea[]
    try {
      ideas = await ai.writeQuestions({
        conceptName: concept.name,
        keyIdea: concept.keyIdea,
        misconceptions: concept.misconceptions,
        material,
        count: options.count - passed.length,
        existing: [...options.existing, ...passed.map((q) => q.stem)],
        instruction: [options.instruction, note].filter(Boolean).join(' ') || null,
      })
    } catch (err) {
      console.warn(`lesson plan: writing questions for "${concept.id}" failed (attempt ${attempt + 1}):`, (err as Error).message)
      continue
    }
    const results = await Promise.all(ideas.map((i) => assess(ai, concept, i, random)))
    const valid = results.filter((q): q is PlanQuestion => q !== null)
    passed.push(...valid.filter((q) => q.check.status === 'passed'))
    flagged = valid.filter((q) => q.check.status === 'flagged')
    note = flagged.length ? `A previous attempt was rejected: ${flagged[0].check.note}` : null
  }
  return [...passed, ...flagged].slice(0, options.count)
}

function requireConcept(plan: LessonPlan, conceptId: string): PlanConcept {
  const concept = plan.concepts.find((c) => c.id === conceptId)
  if (!concept) throw new PlanError(404, 'No such concept in the plan.')
  return concept
}

function requireQuestion(plan: LessonPlan, id: string): PlanQuestion {
  const q = plan.questions.find((x) => x.id === id)
  if (!q) throw new PlanError(404, 'No such question in the plan.')
  return q
}

/** Step 3: write questions for every chosen concept that has none yet. */
export async function writeQuestions(store: DataStore, ai: AuthoringAi, lecture: Lecture, plan: LessonPlan): Promise<LessonPlan> {
  const missing = plan.concepts.filter((c) => !plan.questions.some((q) => q.conceptId === c.id))
  if (missing.length === 0) return plan
  const material = await lectureMaterial(store, lecture).catch(() => '')
  const written = await Promise.all(
    missing.map((c) => writeChecked(ai, c, material, { count: AI_QUESTIONS_PER_CONCEPT, existing: [], instruction: null })),
  )
  if (written.every((w) => w.length === 0)) throw new PlanError(422, 'The AI could not write questions. Try again, or add your own.')
  return { ...plan, questions: [...plan.questions, ...written.flat()], dirty: true }
}

/** "I don't like this question": the professor says what they want instead; the replacement is checked like any other. */
export async function rewriteQuestion(
  store: DataStore,
  ai: AuthoringAi,
  lecture: Lecture,
  plan: LessonPlan,
  id: string,
  instruction: string,
): Promise<LessonPlan> {
  const old = requireQuestion(plan, id)
  const concept = requireConcept(plan, old.conceptId)
  const material = await lectureMaterial(store, lecture).catch(() => '')
  const existing = plan.questions.filter((q) => q.conceptId === concept.id).map((q) => q.stem)
  const [next] = await writeChecked(ai, concept, material, {
    count: 1,
    existing,
    instruction: `Replace the question "${old.stem}". The professor asks: ${instruction}`,
  })
  if (!next) throw new PlanError(422, 'The AI could not write a replacement. The old question is unchanged.')
  return { ...plan, questions: plan.questions.map((q) => (q.id === id ? next : q)), dirty: true }
}

/**
 * The professor adds (`id` null) or edits a question. Their key stands; the solver only warns. A wrong option without a
 * misconception is labelled by the AI, which may add a new misconception to the concept for the professor to see.
 */
export async function saveTeacherQuestion(
  ai: AuthoringAi,
  plan: LessonPlan,
  conceptId: string | null,
  id: string | null,
  input: TeacherQuestion,
): Promise<LessonPlan> {
  const old = id ? requireQuestion(plan, id) : null
  const concept = requireConcept(plan, old?.conceptId ?? conceptId ?? '')
  if (!old && plan.questions.filter((q) => q.conceptId === concept.id).length >= MAX_QUESTIONS_PER_CONCEPT) {
    throw new PlanError(409, `A concept can have at most ${MAX_QUESTIONS_PER_CONCEPT} questions.`)
  }
  const misconceptions = [...concept.misconceptions]
  const known = new Set(misconceptions.map((m) => m.id))
  const options = input.options.map((o, i) => ({
    id: 'ABCD'[i],
    text: o.text,
    correct: o.correct,
    misconceptionId: !o.correct && o.misconceptionId && known.has(o.misconceptionId) ? o.misconceptionId : null,
    whyWrong: o.correct ? undefined : o.whyWrong,
  }))
  const unlabelled = options.filter((o) => !o.correct && !o.misconceptionId)
  if (unlabelled.length) {
    const labels = await ai
      .labelOptions({
        conceptName: concept.name,
        keyIdea: concept.keyIdea,
        misconceptions,
        stem: input.stem,
        correctText: options.find((o) => o.correct)!.text,
        wrongTexts: unlabelled.map((o) => o.text),
      })
      .catch(() => {
        throw new PlanError(422, 'The AI could not match the wrong options to misconceptions. Pick one for each.')
      })
    const taken = new Set(known)
    unlabelled.forEach((o, i) => {
      const label = labels[i]
      if (label?.misconceptionId && known.has(label.misconceptionId)) o.misconceptionId = label.misconceptionId
      else if (label?.newMisconception) {
        const added = { id: unique(slug(label.newMisconception.text), taken), ...label.newMisconception }
        misconceptions.push(added)
        o.misconceptionId = added.id
      } else throw new PlanError(422, 'Pick a misconception for each wrong option.')
      o.whyWrong ??= label.whyWrong
    })
  }
  const q: PlanQuestion = {
    id: old?.id ?? questionId(concept.id),
    conceptId: concept.id,
    stem: input.stem,
    options,
    explanation: input.explanation ?? old?.explanation ?? '',
    difficulty: old?.difficulty ?? 5,
    source: 'teacher',
    check: checked(null),
  }
  const problem = checkStructure(toMcq(q), new Set(misconceptions.map((m) => m.id)))
  if (problem) throw new PlanError(422, problem)
  q.check = checked(await blindSolve(ai, q))
  return {
    ...plan,
    concepts: plan.concepts.map((c) => (c.id === concept.id ? { ...c, misconceptions } : c)),
    questions: old ? plan.questions.map((x) => (x.id === q.id ? q : x)) : [...plan.questions, q],
    dirty: true,
  }
}

export function removeQuestion(plan: LessonPlan, id: string): LessonPlan {
  requireQuestion(plan, id)
  return { ...plan, questions: plan.questions.filter((q) => q.id !== id), dirty: true }
}

/** The professor read a flagged question and keeps it as it is. */
export function confirmQuestion(plan: LessonPlan, id: string): LessonPlan {
  const q = requireQuestion(plan, id)
  if (q.check.status !== 'flagged') return plan
  return { ...plan, questions: plan.questions.map((x) => (x.id === id ? { ...q, check: { ...q.check, status: 'confirmed' } } : x)), dirty: true }
}

// ── Approval ────────────────────────────────────────────────────────────────

export const DEMO_LOCKED = 'This is the demo lecture: it is locked, so a new plan can be drafted and reviewed but not approved.'

/** What still stops approval, in words the professor can act on. Empty = ready. */
export function blockers(plan: LessonPlan): string[] {
  const out: string[] = []
  // The demo keeps its hand-written questions, roadmap and simulated class (lesson-plan.md).
  if (plan.lectureId === DEMO_LECTURE_ID) out.push(DEMO_LOCKED)
  if (plan.concepts.length < MIN_CONCEPTS || plan.concepts.length > MAX_CONCEPTS) {
    out.push(`Choose ${MIN_CONCEPTS} to ${MAX_CONCEPTS} concepts.`)
  }
  for (const c of plan.concepts) {
    const mine = plan.questions.filter((q) => q.conceptId === c.id)
    if (mine.length < MIN_QUESTIONS_PER_CONCEPT) out.push(`"${c.name}" needs at least ${MIN_QUESTIONS_PER_CONCEPT} questions.`)
    for (const q of mine) {
      if (q.check.status === 'flagged') out.push(`Review the flagged question "${q.stem}" in "${c.name}".`)
    }
  }
  return out
}

/** The approved plan as the Socratic mode reads it: per concept, its questions from easier to harder. */
export function toLessons(plan: LessonPlan): PrerequisiteLesson[] {
  return plan.concepts.map((c) => ({
    conceptId: c.id,
    name: c.name,
    keyConcept: c.keyIdea,
    misconceptions: c.misconceptions,
    pool: plan.questions
      .filter((q) => q.conceptId === c.id)
      .sort((a, b) => a.difficulty - b.difficulty)
      .map(toMcq),
  }))
}

/**
 * The chosen concepts become the published roadmap, all key, so the Socratic mode and the report find their questions.
 * A concept that already was a node keeps its summary and visual scenes. Edges: kept if the node set is unchanged,
 * else a chain in the professor's order.
 */
export async function publishConcepts(store: DataStore, plan: LessonPlan): Promise<void> {
  const current = await store.getRoadmap(plan.lectureId, 'published')
  const nodes = plan.concepts.map((c) => {
    const before = current?.nodes.find((n) => n.id === c.id)
    return { id: c.id, title: c.name, summary: before?.summary ?? c.keyIdea, isKey: true, ...(before?.sceneIds ? { sceneIds: before.sceneIds } : {}) }
  })
  const unchanged = current !== null && current.nodes.length === nodes.length && nodes.every((n) => current.nodes.some((m) => m.id === n.id))
  const edges = unchanged ? current.edges : nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id }))
  await store.publishRoadmap(plan.lectureId, { nodes, edges })
}
