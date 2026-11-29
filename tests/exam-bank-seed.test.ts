import { describe, expect, it } from 'vitest'
import { ExamQuestionSchema, sameProblem } from '../server/agent/modes/practice/exam-bank'
import { DEMO_NODES, DEMO_NODES_2, EXAM_QUESTIONS, EXAM_QUESTIONS_2 } from '../server/db/seed'

const banks = [
  { name: 'lecture 1', questions: EXAM_QUESTIONS, nodes: DEMO_NODES },
  { name: 'lecture 2', questions: EXAM_QUESTIONS_2, nodes: DEMO_NODES_2 },
]

describe('seeded past-exam banks', () => {
  for (const { name, questions, nodes } of banks) {
    it(`${name}: at least 5 valid questions with unique ids, hints and a teacher solution`, () => {
      expect(questions.length).toBeGreaterThanOrEqual(5)
      expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length)
      for (const q of questions) {
        expect(ExamQuestionSchema.safeParse(q).success, q.id).toBe(true)
        expect(q.teacherSolution?.length, q.id).toBeGreaterThan(20)
        expect(q.hints?.length, q.id).toBeGreaterThanOrEqual(2)
      }
    })

    it(`${name}: every topic is a node of the lecture roadmap and every node is practised`, () => {
      const ids = new Set(nodes.map((n) => n.id))
      for (const q of questions) for (const t of q.topics) expect(ids.has(t), `${q.id} -> ${t}`).toBe(true)
      const covered = new Set(questions.flatMap((q) => q.topics))
      for (const n of nodes) expect(covered.has(n.id), `no question for ${n.id}`).toBe(true)
    })

    it(`${name}: no statement gives its answer away and no two questions are the same problem`, () => {
      for (const q of questions) {
        const answer = q.teacherSolution.split(/\(b\)/)[0].replace(/^\(a\)\s*/, '').trim()
        expect(q.statement.includes(answer), q.id).toBe(false)
      }
      for (const a of questions) for (const b of questions) if (a.id !== b.id) expect(sameProblem(a.statement, b.statement), `${a.id} ~ ${b.id}`).toBe(false)
    })
  }
})
