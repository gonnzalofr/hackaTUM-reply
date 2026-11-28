import { describe, expect, it, vi } from 'vitest'
import { checkDigression, digressionScore, graphFromEdges, graphHops, type AnchorRef } from '../server/socratic/digression'

// shortest-paths ─ dijkstra ─ priority-queue ─ heaps ─ sorting
const testGraph = graphFromEdges([
  { from: 'shortest-paths', to: 'dijkstra' },
  { from: 'dijkstra', to: 'priority-queue' },
  { from: 'priority-queue', to: 'heaps' },
  { from: 'heaps', to: 'sorting' },
])

const anchor: AnchorRef = {
  conceptId: 'dijkstra',
  text: 'Does Dijkstra return correct distances on a graph with a negative edge?',
  keyConcept: 'Dijkstra finalises a node when it is popped; a negative edge can later lower an already-final distance.',
}

const scorer = (drift: number | Error) =>
  vi.fn(async () => {
    if (drift instanceof Error) throw drift
    return drift
  })

describe('graphHops', () => {
  it('counts hops in either direction and caps at 3', () => {
    expect(graphHops(testGraph, 'dijkstra', 'dijkstra')).toBe(0)
    expect(graphHops(testGraph, 'dijkstra', 'priority-queue')).toBe(1)
    expect(graphHops(testGraph, 'priority-queue', 'shortest-paths')).toBe(2)
    expect(graphHops(testGraph, 'shortest-paths', 'sorting')).toBe(3) // really 4, capped
    expect(graphHops(testGraph, 'dijkstra', 'unknown')).toBe(3)
  })
})

describe('digressionScore', () => {
  it('blends hops and drift into 0..1', () => {
    expect(digressionScore(0, 0)).toBe(0)
    expect(digressionScore(3, 10)).toBe(1)
    expect(digressionScore(1, 2)).toBeCloseTo(0.5 / 3 + 0.1)
  })
})

describe('checkDigression', () => {
  const same = { conceptId: 'dijkstra', text: 'What does Dijkstra output for B here?' }

  it('rejects 2+ hops in code, without calling the scorer', async () => {
    const scoreDrift = scorer(0)
    const r = await checkDigression(anchor, { conceptId: 'heaps', text: 'What is a heap?' }, { graph: testGraph, scoreDrift })
    expect(r).toMatchObject({ outcome: 'reject', reason: 'too_far_in_graph', hops: 2 })
    expect(scoreDrift).not.toHaveBeenCalled()
  })

  it('classifies safe / grey / reject by score', async () => {
    const deps = (d: number) => ({ graph: testGraph, scoreDrift: scorer(d) })
    expect((await checkDigression(anchor, same, deps(1))).outcome).toBe('safe') // 0.05
    const pq = { conceptId: 'priority-queue', text: 'When is a popped node final?' }
    expect((await checkDigression(anchor, pq, deps(3))).outcome).toBe('grey') // 0.317
    expect((await checkDigression(anchor, pq, deps(9))).outcome).toBe('reject') // 0.617
  })

  it('never returns safe when the scorer fails', async () => {
    const r = await checkDigression(anchor, same, { graph: testGraph, scoreDrift: scorer(new Error('timeout')) })
    expect(r).toMatchObject({ outcome: 'grey', reason: 'scorer_failed', drift: null })
  })
})
