/**
 * Live check of the professor's lesson plan on the seeded pre-calculus lecture (needs AWS keys in .env):
 *   pnpm exec tsx --tsconfig tsconfig.server.json server/socratic/examples/authoring-live.ts
 * Saves nothing. OWNER: Socratic mode owner.
 */
import { createSeededMemoryStore } from '../../db/seed'
import { liveAuthoringAi } from '../authoring/ai'
import { blockers, chooseConcepts, rewriteQuestion, saveTeacherQuestion, suggestPlan, writeQuestions } from '../authoring/plan'
import { DEMO_LECTURE_ID } from '../foundational'

const store = await createSeededMemoryStore()
const lecture = (await store.getLecture(DEMO_LECTURE_ID))!
const seconds = (since: number) => `${((Date.now() - since) / 1000).toFixed(1)} s`

let t = Date.now()
let plan = await suggestPlan(store, liveAuthoringAi, lecture, null)
console.log(`\n== Suggested concepts (${seconds(t)})`)
for (const c of plan.suggestions) console.log(`- ${c.name}: ${c.keyIdea}\n${c.misconceptions.map((m) => `    x ${m.text}`).join('\n')}`)

t = Date.now()
plan = await writeQuestions(store, liveAuthoringAi, lecture, plan)
console.log(`\n== Questions for the first three (${seconds(t)})`)
for (const q of plan.questions) {
  console.log(`\n[${q.conceptId}] difficulty ${q.difficulty}, ${q.check.status}${q.check.note ? `: ${q.check.note}` : ''}\n${q.stem}`)
  for (const o of q.options) console.log(`  ${o.correct ? '*' : ' '} ${o.id}) ${o.text}${o.misconceptionId ? `  <${o.misconceptionId}>` : ''}`)
}
console.log('\n== Blocking approval:', blockers(plan))

const show = (q: (typeof plan.questions)[number]) =>
  `${q.check.status}${q.check.note ? `: ${q.check.note}` : ''}\n${q.stem}\n${q.options.map((o) => `  ${o.correct ? '*' : ' '} ${o.id}) ${o.text}  ${o.misconceptionId ?? ''}`).join('\n')}`

t = Date.now()
const [a, b] = plan.concepts
plan = await chooseConcepts(store, liveAuthoringAi, lecture, plan, { concepts: [a, b, { name: 'Domain of a function' }] })
const typed = plan.concepts[2]
console.log(`\n== Typed concept (${seconds(t)}): ${typed.name}: ${typed.keyIdea}\n${typed.misconceptions.map((m) => `  x ${m.text}`).join('\n')}`)

t = Date.now()
plan = await saveTeacherQuestion(liveAuthoringAi, plan, typed.id, null, {
  stem: 'What is the domain of $\\sqrt{x - 2}$?',
  options: [
    { text: '$x \\geq 2$', correct: true },
    { text: 'All real numbers', correct: false },
    { text: '$x \\geq 0$', correct: false },
  ],
})
console.log(`\n== The professor's own question (${seconds(t)})\n${show(plan.questions.at(-1)!)}`)

t = Date.now()
plan = await rewriteQuestion(store, liveAuthoringAi, lecture, plan, plan.questions[0].id, 'Make it about a car trip, with distances in a small table.')
console.log(`\n== Rewritten on request (${seconds(t)})\n${show(plan.questions[0])}`)
