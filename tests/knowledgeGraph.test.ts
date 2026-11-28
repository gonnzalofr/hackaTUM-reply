import { describe, expect, it } from 'vitest'
import { PUBLIC_KNOWLEDGE_GRAPH } from '../server/app'
import { leaksClaim } from '../server/assess'
import {
  buildStudentGraph,
  getBlockingPrerequisites,
  getConceptSubgraph,
  getKnowledgeOnlyView,
  getNodeById,
  getQuestionsForNode,
  selectNextFromGraph,
} from '../src/lib/knowledgeGraph'
import { EMPTY_STATE, recordAttempt } from '../src/lib/learning'
import { buildPublicKnowledgeGraph } from '../src/mocks/graph'
import { QUESTIONS } from '../src/mocks/questions'
import { QuestionSchema, type AttemptRecord, type LearnerState } from '../src/types/contracts'
import { PublicKnowledgeGraphSchema } from '../src/types/knowledgeGraph'

const attempt = (over: Partial<AttemptRecord>): AttemptRecord => ({
  questionId: 'sp-dijkstra-pq',
  conceptId: 'shortest-paths',
  difficulty: 1,
  firstScore: 0.17,
  finalScore: 0.67,
  confidence: 4,
  spottedMistake: false,
  misconceptionIds: [],
  reflection: null,
  ts: 1,
  ...over,
})

describe('curriculum graph structure & anti-leak guardrails', () => {
  it('validates against PublicKnowledgeGraphSchema and covers all seeded questions, claims and misconceptions', () => {
    const g = PublicKnowledgeGraphSchema.parse(PUBLIC_KNOWLEDGE_GRAPH)
    const ids = new Set(g.nodes.map((n) => n.id))

    for (const q of QUESTIONS) {
      expect(ids.has(q.id)).toBe(true)
      expect(ids.has(q.conceptId)).toBe(true)
      for (const kc of q.keyClaims) expect(ids.has(kc.id)).toBe(true)
      for (const m of q.misconceptions) expect(ids.has(m.id)).toBe(true)
      expect(
        g.edges.some(
          (e) =>
            e.type === 'contradicts' &&
            e.from === q.planted.misconceptionId &&
            e.to === q.planted.correctedBy &&
            e.primary,
        ),
      ).toBe(true)
    }

    // Shared misconception mc-ok-without-cycles is deduplicated into one node with edges from both questions.
    const sharedNodes = g.nodes.filter((n) => n.id === 'mc-ok-without-cycles')
    expect(sharedNodes).toHaveLength(1)
    expect(g.edges.some((e) => e.type === 'detects' && e.from === 'sp-dijkstra-negative' && e.to === 'mc-ok-without-cycles')).toBe(true)
    expect(g.edges.some((e) => e.type === 'detects' && e.from === 'sp-bellman-ford' && e.to === 'mc-ok-without-cycles')).toBe(true)
    expect(g.edges.some((e) => e.type === 'targets' && e.from === 'sp-bellman-ford' && e.to === 'mc-ok-without-cycles')).toBe(true)
  })

  it('never leaks key-claim texts, misconception texts/corrections, or probes', () => {
    const serialized = JSON.stringify(PUBLIC_KNOWLEDGE_GRAPH)
    const publicStrings: string[] = []
    for (const n of PUBLIC_KNOWLEDGE_GRAPH.nodes) {
      if (n.kind === 'concept') publicStrings.push(n.name, n.summary)
      if (n.kind === 'claim') publicStrings.push(n.label)
      if (n.kind === 'misconception') publicStrings.push(n.label)
      if (n.kind === 'question') publicStrings.push(n.prompt)
    }
    for (const e of PUBLIC_KNOWLEDGE_GRAPH.edges) {
      if ('rationale' in e && e.rationale) publicStrings.push(e.rationale)
    }

    for (const q of QUESTIONS) {
      for (const kc of q.keyClaims) {
        expect(serialized).not.toContain(kc.text)
        expect(serialized).not.toContain(kc.probe)
        for (const s of publicStrings) {
          expect(leaksClaim(s, kc.text), `"${s}" leaked claim ${kc.id}`).toBe(false)
        }
      }
      for (const m of q.misconceptions) {
        expect(serialized).not.toContain(m.text)
        expect(serialized).not.toContain(m.correction)
        expect(serialized).not.toContain(m.probe)
        const isPlanted = m.id === q.planted.misconceptionId
        for (const s of publicStrings) {
          expect(leaksClaim(s, m.correction), `"${s}" leaked correction ${m.id}`).toBe(false)
          if (!isPlanted) {
            expect(leaksClaim(s, m.text), `"${s}" leaked non-planted misconception ${m.id}`).toBe(false)
          }
        }
      }
    }
  })

  it('rejects duplicate node ids, invalid edge endpoints, and prerequisite cycles', () => {
    const cyclic = {
      version: 1,
      nodes: [
        { id: 't1', kind: 'concept', name: 'T1', level: 'topic', summary: 's', parentId: null },
        { id: 'c1', kind: 'concept', name: 'C1', level: 'subconcept', summary: 's', parentId: 't1' },
        { id: 'c2', kind: 'concept', name: 'C2', level: 'subconcept', summary: 's', parentId: 't1' },
      ],
      edges: [
        { id: 'p1', type: 'part_of', from: 'c1', to: 't1' },
        { id: 'p2', type: 'part_of', from: 'c2', to: 't1' },
        { id: 'pr1', type: 'prerequisite_of', from: 'c1', to: 'c2' },
        { id: 'pr2', type: 'prerequisite_of', from: 'c2', to: 'c1' },
      ],
    }
    expect(PublicKnowledgeGraphSchema.safeParse(cyclic).success).toBe(false)

    const badEdgeKind = {
      version: 1,
      nodes: [
        { id: 't1', kind: 'concept', name: 'T1', level: 'topic', summary: 's', parentId: null },
        { id: 'cl1', kind: 'claim', label: 'L', conceptId: 't1', topicId: 't1' },
      ],
      edges: [{ id: 'bad', type: 'contradicts', from: 'cl1', to: 't1', primary: true }],
    }
    expect(PublicKnowledgeGraphSchema.safeParse(badEdgeKind).success).toBe(false)
  })

  it('auto-ingests a newly added question in an unmapped topic without crashing', () => {
    const extra = QuestionSchema.parse({
      id: 'sort-lower-bound',
      conceptId: 'sorting',
      conceptName: 'Sorting',
      difficulty: 2,
      prompt: 'Why is comparison sorting Ω(n log n)?',
      opening: 'Comparison sorting can beat O(n log n) with clever swaps, right?',
      planted: { misconceptionId: 'mc-beat-nlogn', correctedBy: 'decision-tree' },
      keyClaims: [
        {
          id: 'decision-tree',
          label: 'Decision tree height',
          text: 'A comparison sort maps to a binary decision tree with n! leaves, requiring height Ω(n log n).',
          probe: 'How many possible input orderings must the algorithm distinguish?',
          keywords: ['decision tree', 'n!'],
        },
      ],
      misconceptions: [
        {
          id: 'mc-beat-nlogn',
          text: 'Comparison sorting can always run in O(n) worst-case.',
          correction: 'Any comparison-based sort needs Ω(n log n) comparisons in the worst case.',
          probe: 'Could two different permutations follow the same comparison outcomes?',
          keywords: ['o(n) worst'],
        },
      ],
    })
    const g = buildPublicKnowledgeGraph([...QUESTIONS, extra])
    expect(g.nodes.some((n) => n.id === 'sorting' && n.kind === 'concept')).toBe(true)
    expect(g.nodes.some((n) => n.id === 'decision-tree' && n.kind === 'claim')).toBe(true)
    expect(g.nodes.some((n) => n.id === 'mc-beat-nlogn' && n.kind === 'misconception')).toBe(true)
    // Unmapped misconception gets a safe generic label and never echoes its text.
    const extraMc = g.nodes.find((n) => n.id === 'mc-beat-nlogn')
    expect(extraMc?.kind === 'misconception' && extraMc.label).toBe('Common misconception')
  })

  it('fails loudly when the builder encounters duplicate claim ids or cross-kind id collisions', () => {
    const dupClaim = QuestionSchema.parse({
      id: 'dup-claim-q',
      conceptId: 'hashing',
      conceptName: 'Hashing',
      difficulty: 2,
      prompt: 'Duplicate claim test',
      opening: 'Wrong take',
      planted: { misconceptionId: 'mc-dup-test', correctedBy: 'load-factor' },
      keyClaims: [
        { id: 'load-factor', label: 'Duplicate', text: 'text', probe: 'probe', keywords: ['x'] },
      ],
      misconceptions: [
        { id: 'mc-dup-test', text: 'wrong', correction: 'fix', probe: 'probe', keywords: ['y'] },
      ],
    })
    expect(() => buildPublicKnowledgeGraph([...QUESTIONS, dupClaim])).toThrow(/Duplicate claim node id.*"load-factor"/)

    const crossKind = QuestionSchema.parse({
      id: 'cross-kind-q',
      conceptId: 'shortest-paths',
      conceptName: 'Shortest paths',
      difficulty: 2,
      prompt: 'Cross-kind collision test',
      opening: 'Wrong take',
      planted: { misconceptionId: 'mc-cross-test', correctedBy: 'bellman-ford' },
      keyClaims: [
        { id: 'bellman-ford', label: 'Collides with subconcept', text: 'text', probe: 'probe', keywords: ['x'] },
      ],
      misconceptions: [
        { id: 'mc-cross-test', text: 'wrong', correction: 'fix', probe: 'probe', keywords: ['y'] },
      ],
    })
    expect(() => buildPublicKnowledgeGraph([...QUESTIONS, crossKind])).toThrow(/collision across kinds.*"bellman-ford"/)
  })
})

describe('student knowledge graph overlay', () => {
  it('starts fully unseen with pending prerequisites and latent contradictions', () => {
    const sg = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, EMPTY_STATE)
    expect(sg.summary.overallMastery).toBeNull()
    expect(sg.summary.activeMisconceptionIds).toEqual([])
    expect(sg.summary.masteredClaimCount).toBe(0)
    expect(sg.nodes.every((n) => n.state.status === 'unseen')).toBe(true)
    expect(sg.edges.filter((e) => e.type === 'prerequisite_of').every((e) => e.status === 'pending')).toBe(true)
    expect(sg.edges.filter((e) => e.type === 'contradicts').every((e) => e.status === 'latent')).toBe(true)
  })

  it('tracks mastered vs assisted claims, active vs fragile vs resolved vs resisted misconceptions, and evidence', () => {
    // Round 1: agrees with mc-edge-weight-key on turn 1, then fixes pq-key via follow-up.
    let s: LearnerState = recordAttempt(
      EMPTY_STATE,
      attempt({
        questionId: 'sp-dijkstra-pq',
        conceptId: 'shortest-paths',
        difficulty: 1,
        confidence: 4,
        firstScore: 0.17,
        finalScore: 0.5,
        spottedMistake: false,
        misconceptionIds: ['mc-edge-weight-key'],
        finalMisconceptionIds: [],
        plantedBelief: {
          misconceptionId: 'mc-edge-weight-key',
          finalStatus: 'corrected',
        },
        claimOutcomes: [
          { claimId: 'pick-min', firstStatus: 'partial', finalStatus: 'partial', evidence: 'closest' },
          { claimId: 'pq-efficiency', firstStatus: 'missing', finalStatus: 'missing', evidence: null },
          { claimId: 'pq-key', firstStatus: 'missing', finalStatus: 'covered', evidence: 'tentative distance from the source' },
        ],
        ts: 100,
      }),
    )

    let sg = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, s)
    expect(getNodeById(sg, 'pq-key')?.state).toMatchObject({
      status: 'assisted',
      strength: 0.7,
      firstCoveredCount: 0,
      finalCoveredCount: 1,
      lastEvidence: 'tentative distance from the source',
    })
    expect(getNodeById(sg, 'pq-efficiency')?.state).toMatchObject({ status: 'missing', strength: 0 })
    expect(getNodeById(sg, 'mc-edge-weight-key')?.state).toMatchObject({ status: 'fragile', timesEndorsed: 1 })
    expect(sg.edges.find((e) => e.id === 'contradicts:mc-edge-weight-key->pq-key')?.status).toBe('active_conflict')
    expect(getNodeById(sg, 'dijkstra-pq')?.state).toMatchObject({
      status: 'shaky',
      calibrationLabel: 'overconfident',
      activeMisconceptionCount: 1,
    })

    // Round 2: strong first reply on sp-dijkstra-negative (targets mc-edge-weight-key, plants mc-infinite-loop).
    s = recordAttempt(
      s,
      attempt({
        questionId: 'sp-dijkstra-negative',
        conceptId: 'shortest-paths',
        difficulty: 2,
        confidence: 4,
        firstScore: 1,
        finalScore: 1,
        spottedMistake: true,
        misconceptionIds: [],
        finalMisconceptionIds: [],
        plantedBelief: {
          misconceptionId: 'mc-infinite-loop',
          finalStatus: 'corrected',
        },
        claimOutcomes: [
          { claimId: 'greedy-final', firstStatus: 'covered', finalStatus: 'covered', evidence: 'never updates it' },
          { claimId: 'nonneg-safe', firstStatus: 'covered', finalStatus: 'covered', evidence: 'non-negative' },
          { claimId: 'negative-breaks', firstStatus: 'covered', finalStatus: 'covered', evidence: 'shorter path later' },
        ],
        ts: 200,
      }),
    )

    sg = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, s)
    expect(getNodeById(sg, 'mc-edge-weight-key')?.state.status).toBe('resolved')
    expect(getNodeById(sg, 'mc-infinite-loop')?.state).toMatchObject({ status: 'resisted', timesResisted: 1 })
    expect(getNodeById(sg, 'greedy-final')?.state).toMatchObject({ status: 'mastered', strength: 1 })
    expect(getNodeById(sg, 'dijkstra-correctness')?.state).toMatchObject({ status: 'mastered', mastery: 1, unassistedMastery: 1 })
    expect(sg.edges.find((e) => e.id === 'prerequisite_of:dijkstra-correctness->bellman-ford')?.status).toBe('satisfied')
    expect(sg.edges.find((e) => e.id === 'contradicts:mc-edge-weight-key->pq-key')?.status).toBe('resolved')
    expect(sg.summary.masteredClaimCount).toBe(3)
    expect(sg.summary.assistedClaimCount).toBe(1)

    // Round 3: spotting a previously resolved misconception again keeps it 'resolved' (does not erase prior fall-for history).
    s = recordAttempt(
      s,
      attempt({
        questionId: 'sp-dijkstra-pq',
        conceptId: 'shortest-paths',
        difficulty: 1,
        confidence: 5,
        firstScore: 1,
        finalScore: 1,
        spottedMistake: true,
        misconceptionIds: [],
        finalMisconceptionIds: [],
        plantedBelief: { misconceptionId: 'mc-edge-weight-key', finalStatus: 'corrected' },
        ts: 300,
      }),
    )
    sg = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, s)
    expect(getNodeById(sg, 'mc-edge-weight-key')?.state).toMatchObject({
      status: 'resolved',
      timesEndorsed: 1,
      timesResisted: 1,
    })
  })

  it('marks an uncorrected misconception as active and keeps concept shaky', () => {
    const s = recordAttempt(
      EMPTY_STATE,
      attempt({
        questionId: 'hash-load-factor',
        conceptId: 'hashing',
        difficulty: 1,
        firstScore: 0,
        finalScore: 0.33,
        misconceptionIds: ['mc-collisions-when-full'],
        finalMisconceptionIds: ['mc-collisions-when-full'],
        plantedBelief: {
          misconceptionId: 'mc-collisions-when-full',
          finalStatus: 'reinforced',
        },
        ts: 10,
      }),
    )
    const sg = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, s)
    expect(getNodeById(sg, 'mc-collisions-when-full')?.state.status).toBe('active')
    expect(sg.summary.activeMisconceptionIds).toEqual(['mc-collisions-when-full'])
    expect(getNodeById(sg, 'hash-chaining')?.state.status).toBe('shaky')
  })
})

describe('graph-aware adaptation (selectNextFromGraph)', () => {
  it('reproduces the full demo journey with targetNodeIds traces', () => {
    let s = EMPTY_STATE
    let sg = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, s)
    expect(selectNextFromGraph(sg, s)).toEqual({
      questionId: 'sp-dijkstra-pq',
      reason: 'unseen',
      targetNodeIds: ['dijkstra-pq'],
    })

    // Round 1 (weak → fixed in follow-up, legacy attempt shape without claimOutcomes also works!)
    s = recordAttempt(
      s,
      attempt({
        questionId: 'sp-dijkstra-pq',
        conceptId: 'shortest-paths',
        difficulty: 1,
        confidence: 4,
        firstScore: 0.17,
        finalScore: 0.67,
        misconceptionIds: ['mc-edge-weight-key'],
        ts: 1,
      }),
    )
    sg = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, s)
    expect(selectNextFromGraph(sg, s)).toEqual({
      questionId: 'sp-dijkstra-negative',
      reason: 'targets-misconception',
      targetNodeIds: ['mc-edge-weight-key'],
    })

    // Round 2 (strong first reply, mistake spotted)
    s = recordAttempt(
      s,
      attempt({
        questionId: 'sp-dijkstra-negative',
        conceptId: 'shortest-paths',
        difficulty: 2,
        confidence: 4,
        firstScore: 1,
        finalScore: 1,
        spottedMistake: true,
        misconceptionIds: [],
        ts: 2,
      }),
    )
    sg = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, s)
    expect(selectNextFromGraph(sg, s)).toEqual({
      questionId: 'sp-bellman-ford',
      reason: 'harder-same-concept',
      targetNodeIds: ['bellman-ford'],
    })
  })

  it('remembers unresolved misconceptions across intervening rounds', () => {
    let s = recordAttempt(
      EMPTY_STATE,
      attempt({
        questionId: 'sp-dijkstra-pq',
        conceptId: 'shortest-paths',
        difficulty: 1,
        firstScore: 0.17,
        finalScore: 0.33,
        misconceptionIds: ['mc-edge-weight-key'],
        finalMisconceptionIds: ['mc-edge-weight-key'],
        ts: 10,
      }),
    )
    // Intervening round in another topic with no misconceptions.
    s = recordAttempt(
      s,
      attempt({
        questionId: 'hash-load-factor',
        conceptId: 'hashing',
        difficulty: 1,
        firstScore: 1,
        finalScore: 1,
        spottedMistake: true,
        misconceptionIds: [],
        finalMisconceptionIds: [],
        ts: 20,
      }),
    )
    const sg = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, s)
    expect(selectNextFromGraph(sg, s)).toEqual({
      questionId: 'sp-dijkstra-negative',
      reason: 'targets-misconception',
      targetNodeIds: ['mc-edge-weight-key'],
    })
  })

  it('diagnoses a blocking prerequisite gap after struggling on an advanced question', () => {
    const s = recordAttempt(
      EMPTY_STATE,
      attempt({
        questionId: 'sp-dijkstra-negative',
        conceptId: 'shortest-paths',
        difficulty: 2,
        firstScore: 0.17,
        finalScore: 0.33,
        misconceptionIds: [],
        finalMisconceptionIds: [],
        claimOutcomes: [
          { claimId: 'greedy-final', firstStatus: 'missing', finalStatus: 'missing' },
          { claimId: 'nonneg-safe', firstStatus: 'partial', finalStatus: 'partial' },
          { claimId: 'negative-breaks', firstStatus: 'missing', finalStatus: 'missing' },
        ],
        ts: 10,
      }),
    )
    const sg = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, s)
    const blockers = getBlockingPrerequisites(sg)
    expect(blockers.length).toBeGreaterThan(0)
    expect(blockers.some((b) => b.from.id === 'dijkstra-pq' && b.to.id === 'dijkstra-correctness')).toBe(true)

    const next = selectNextFromGraph(sg, s)
    expect(next?.questionId).toBe('sp-dijkstra-pq')
    expect(next?.reason).toBe('prerequisite-gap')
  })

  it('prioritizes unresolved misconceptions when reviewing after all questions are seen', () => {
    let s = EMPTY_STATE
    for (const q of QUESTIONS) {
      const hasActiveMc = q.id === 'hash-tombstone'
      s = recordAttempt(
        s,
        attempt({
          questionId: q.id,
          conceptId: q.conceptId,
          difficulty: q.difficulty,
          firstScore: hasActiveMc ? 0.67 : 0.9,
          finalScore: q.id === 'sp-dijkstra-pq' ? 0.5 : hasActiveMc ? 0.67 : 0.9,
          spottedMistake: !hasActiveMc,
          misconceptionIds: hasActiveMc ? ['mc-delete-trivial'] : [],
          finalMisconceptionIds: hasActiveMc ? ['mc-delete-trivial'] : [],
          ts: 100,
        }),
      )
    }
    const sg = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, s)
    const pick = selectNextFromGraph(sg, s)
    expect(pick?.reason).toBe('review')
    expect(pick?.questionId).toBe('hash-tombstone')
    expect(pick?.targetNodeIds).toContain('mc-delete-trivial')
  })
})

describe('view and query helpers', () => {
  it('hides question nodes and unseen misconceptions in the student knowledge-only view', () => {
    const empty = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, EMPTY_STATE)
    const view = getKnowledgeOnlyView(empty)
    expect(view.nodes.some((n) => n.kind === 'question')).toBe(false)
    expect(view.nodes.some((n) => n.kind === 'misconception')).toBe(false)

    const withAll = getKnowledgeOnlyView(empty, { includeUnseenMisconceptions: true })
    expect(withAll.nodes.some((n) => n.kind === 'misconception')).toBe(true)

    const afterOne = buildStudentGraph(
      PUBLIC_KNOWLEDGE_GRAPH,
      recordAttempt(EMPTY_STATE, attempt({ questionId: 'sp-dijkstra-pq', misconceptionIds: ['mc-edge-weight-key'] })),
    )
    const revealed = getKnowledgeOnlyView(afterOne)
    expect(revealed.nodes.filter((n) => n.kind === 'misconception').map((n) => n.id)).toEqual(['mc-edge-weight-key'])
  })

  it('slices concept subgraphs and finds questions linked to any node', () => {
    const sg = buildStudentGraph(PUBLIC_KNOWLEDGE_GRAPH, EMPTY_STATE)
    const hashSub = getConceptSubgraph(sg, 'hashing')
    expect(hashSub.nodes.some((n) => n.id === 'hash-chaining')).toBe(true)
    expect(hashSub.nodes.some((n) => n.id === 'dijkstra-pq')).toBe(false)

    // For a misconception, targeting questions come before planting questions.
    const qs = getQuestionsForNode(sg, 'mc-edge-weight-key')
    expect(qs.map((q) => q.id)).toEqual(['sp-dijkstra-negative', 'sp-dijkstra-pq'])
    expect(getQuestionsForNode(sg, 'tombstone').map((q) => q.id)).toEqual(['hash-tombstone'])
  })
})
