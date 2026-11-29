/**
 * The SIMULATED class of the teacher's Class Readiness overview, for the two seeded demo lectures. The same 30-student
 * class as the Socratic report (`demo-class.ts`): 3 students have not started, 5 stopped after the first two concepts,
 * the other 22 went through everything. Not real students: the overview labels them "simulated", and (like the Socratic
 * report) the cohort is never mixed with real students. Concepts with foundational questions take their states from the
 * simulated answers (so the two reports agree); the others (lecture 2) get states from a seeded ability per student.
 * Deterministic: the demo shows the same numbers every time. Not model output: plain seed data.
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 */
import type { NodeState } from '../../../shared/core'
import type { AnswerRow } from '../../db/ports'
import { DEMO_LECTURE_ID, foundationalLessons } from '../foundational'
import { onlyHandWrittenQuestions, simulatedClassAnswers, SIMULATED_STUDENTS } from './demo-class'

/** Lectures with a simulated readiness class: the seeded pre-calculus lectures 1 and 2 (SEED_IDS in server/db/seed.ts). */
export const SIMULATED_READINESS_LECTURES: ReadonlySet<string> = new Set([DEMO_LECTURE_ID, 'lecture-precalc-2'])

export const SIMULATED_NOT_STARTED = 3
const STOPPED = 5

export interface SimulatedReadiness {
  /** The simulated students who started (ids are internal and never leave the server). */
  studentIds: string[]
  nodeStates: Map<string, Record<string, NodeState>>
  answers: AnswerRow[]
}

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))

/** `nodeIds` in roadmap order. */
export function simulatedReadiness(lectureId: string, nodeIds: readonly string[]): SimulatedReadiness {
  const lessons = foundationalLessons(lectureId)
  const answers = lessons.length > 0 && onlyHandWrittenQuestions(lessons) ? simulatedClassAnswers(lectureId, lessons).filter((a) => a.nodeId !== null && nodeIds.includes(a.nodeId)) : []

  const rand = rng(2027)
  const started = SIMULATED_STUDENTS - SIMULATED_NOT_STARTED
  const nodeStates = new Map<string, Record<string, NodeState>>()
  for (let s = 1; s <= started; s++) {
    const id = `sim-${String(s).padStart(2, '0')}`
    const ability = Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand())
    const stopsAfter = s > started - STOPPED ? 2 : nodeIds.length
    const mine = answers.filter((a) => a.studentId === id)
    const states: Record<string, NodeState> = {}
    nodeIds.forEach((nodeId, i) => {
      const draw = rand() // always drawn, so a node's state does not depend on which nodes have answers
      if (i >= stopsAfter) return void (states[nodeId] = 'upcoming')
      const here = mine.filter((a) => a.nodeId === nodeId)
      if (here.length > 0) {
        // Counted over everything the student answered on the concept: a wrong answer is a first-try miss or a missed
        // follow-up. Solid = at most 1 wrong answer and the last one right; finished still wrong (the answer was
        // revealed) or 6 or more wrong answers = struggling; the rest worked it out in the follow-ups = introduced.
        const wrong = here.filter((a) => a.correct !== true).length
        const lastRight = here[here.length - 1]!.correct === true
        states[nodeId] = !lastRight || wrong >= 6 ? 'struggling' : wrong <= 1 ? 'consolidated' : 'introduced'
        return
      }
      const p = sigmoid(0.9 * ability + 0.9)
      states[nodeId] = draw < p * 0.7 ? 'consolidated' : draw < p * 0.7 + (1 - p * 0.7) * 0.6 ? 'introduced' : 'struggling'
    })
    nodeStates.set(id, states)
  }
  return { studentIds: [...nodeStates.keys()], nodeStates, answers }
}
