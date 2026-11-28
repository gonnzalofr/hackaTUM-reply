/**
 * Seeded GAD Knowledge Graph definition and builder.
 *
 * SERVER-ONLY: imports QUESTIONS from src/mocks/questions.ts so that question-binding
 * edges (assesses, plants, detects, targets) and primary misconception contradictions
 * are derived automatically from the question bank (single source of truth).
 *
 * Never import this file from src/components/ or src/App.tsx; the UI fetches the
 * stripped PublicKnowledgeGraph from GET /api/graph.
 */
import type {
  ClaimRole,
  ConceptNode,
  GraphEdge,
  GraphNode,
  PublicKnowledgeGraph,
  Question,
} from '../types/contracts'
import { PublicKnowledgeGraphSchema } from '../types/knowledgeGraph'
import { QUESTIONS } from './questions'

export interface GraphDefinition {
  /** Authored concept taxonomy (coarse topics and finer subconcepts). */
  concepts: ConceptNode[]
  /** Optional mapping from questionId → subconcept id (falls back to Question.conceptId). */
  questionSubconcepts: Record<string, string>
  /** Optional semantic role per claimId. */
  claimRoles: Record<string, ClaimRole>
  /** Short pill label and primary concept per misconceptionId. */
  misconceptions: Record<string, { label: string; conceptId: string }>
  /** Authored prerequisite links (concept→concept or claim→claim). */
  prerequisites: Array<{ from: string; to: string; rationale?: string }>
  /** Authored cross-question or secondary misconception→claim contradictions. */
  contradictions: Array<{ misconceptionId: string; claimId: string; primary: boolean; rationale?: string }>
}

/**
 * Authored pedagogical overlay for the seeded GAD question bank.
 * Keep summaries and rationales strictly non-revealing (never restate KeyClaim.text
 * or Misconception.correction).
 */
export const GAD_GRAPH_DEFINITION: GraphDefinition = {
  concepts: [
    // Coarse topics (match Question.conceptId)
    {
      id: 'shortest-paths',
      kind: 'concept',
      name: 'Shortest paths',
      level: 'topic',
      summary: 'Weighted-graph shortest-path algorithms, their assumptions, and failure modes.',
      parentId: null,
    },
    {
      id: 'hashing',
      kind: 'concept',
      name: 'Hashing',
      level: 'topic',
      summary: 'Hash-table collision strategies, load behavior, and deletion mechanics.',
      parentId: null,
    },

    // Subconcepts under shortest-paths
    {
      id: 'dijkstra-pq',
      kind: 'concept',
      name: 'Dijkstra: priority queue & ordering',
      level: 'subconcept',
      summary: 'How Dijkstra selects the next node to process and maintains priorities.',
      parentId: 'shortest-paths',
      difficulty: 1,
    },
    {
      id: 'dijkstra-correctness',
      kind: 'concept',
      name: 'Dijkstra: greedy choice & negative edges',
      level: 'subconcept',
      summary: 'When Dijkstra’s greedy commitment holds and what negative weights disrupt.',
      parentId: 'shortest-paths',
      difficulty: 2,
    },
    {
      id: 'bellman-ford',
      kind: 'concept',
      name: 'Bellman-Ford: relaxation rounds & cycles',
      level: 'subconcept',
      summary: 'How Bellman-Ford structures edge relaxations and signals negative cycles.',
      parentId: 'shortest-paths',
      difficulty: 3,
    },

    // Subconcepts under hashing
    {
      id: 'hash-chaining',
      kind: 'concept',
      name: 'Chaining, load factor & resizing',
      level: 'subconcept',
      summary: 'Why chained hash tables slow down and how implementations keep lookups fast.',
      parentId: 'hashing',
      difficulty: 1,
    },
    {
      id: 'hash-open-addressing',
      kind: 'concept',
      name: 'Open addressing & deletion',
      level: 'subconcept',
      summary: 'How linear probing terminates lookups and preserves search chains on deletion.',
      parentId: 'hashing',
      difficulty: 2,
    },
  ],

  questionSubconcepts: {
    'sp-dijkstra-pq': 'dijkstra-pq',
    'sp-dijkstra-negative': 'dijkstra-correctness',
    'sp-bellman-ford': 'bellman-ford',
    'hash-load-factor': 'hash-chaining',
    'hash-tombstone': 'hash-open-addressing',
  },

  claimRoles: {
    'pick-min': 'mechanism',
    'pq-efficiency': 'complexity',
    'pq-key': 'mechanism',
    'greedy-final': 'invariant',
    'nonneg-safe': 'invariant',
    'negative-breaks': 'failure-mode',
    'simple-path-length': 'invariant',
    'round-invariant': 'invariant',
    'cycle-detect': 'failure-mode',
    'load-factor': 'mechanism',
    'chain-length': 'complexity',
    resize: 'fix',
    'probe-stops': 'mechanism',
    'breaks-chain': 'failure-mode',
    tombstone: 'fix',
  },

  misconceptions: {
    'mc-edge-weight-key': {
      label: 'Queue ordered by edge weight',
      conceptId: 'dijkstra-pq',
    },
    'mc-infinite-loop': {
      label: 'Dijkstra loops forever on negatives',
      conceptId: 'dijkstra-correctness',
    },
    'mc-ok-without-cycles': {
      label: 'Negative edges vs. negative cycles',
      conceptId: 'dijkstra-correctness',
    },
    'mc-one-node-per-round': {
      label: 'Bellman-Ford handles one node per round',
      conceptId: 'bellman-ford',
    },
    'mc-collisions-when-full': {
      label: 'Collisions only happen when full',
      conceptId: 'hash-chaining',
    },
    'mc-delete-trivial': {
      label: 'Deletion just empties the slot',
      conceptId: 'hash-open-addressing',
    },
  },

  prerequisites: [
    // Subconcept prerequisites
    {
      from: 'dijkstra-pq',
      to: 'dijkstra-correctness',
      rationale: 'Knowing how Dijkstra chooses and prioritizes nodes sets up why it commits to them.',
    },
    {
      from: 'dijkstra-correctness',
      to: 'bellman-ford',
      rationale: 'Seeing where greedy commitment fails motivates Bellman-Ford’s relaxation strategy.',
    },
    {
      from: 'hash-chaining',
      to: 'hash-open-addressing',
      rationale: 'Understanding early collisions sets up why probe runs form in open addressing.',
    },

    // Claim prerequisites (shortest paths)
    {
      from: 'pick-min',
      to: 'greedy-final',
      rationale: 'Choosing the next node connects to how Dijkstra commits to it.',
    },
    {
      from: 'pq-key',
      to: 'greedy-final',
      rationale: 'How the queue orders nodes underpins when a node is considered done.',
    },
    {
      from: 'greedy-final',
      to: 'negative-breaks',
      rationale: 'How Dijkstra commits to nodes determines what happens when negative edges exist.',
    },
    {
      from: 'nonneg-safe',
      to: 'negative-breaks',
      rationale: 'The non-negative assumption explains what a negative weight violates.',
    },
    {
      from: 'negative-breaks',
      to: 'round-invariant',
      rationale: 'Seeing where Dijkstra breaks motivates Bellman-Ford’s round guarantee.',
    },
    {
      from: 'simple-path-length',
      to: 'cycle-detect',
      rationale: 'The bound on shortest-path length determines what an extra round reveals.',
    },
    {
      from: 'round-invariant',
      to: 'cycle-detect',
      rationale: 'What each round guarantees determines what a late improvement implies.',
    },

    // Claim prerequisites (hashing)
    {
      from: 'load-factor',
      to: 'chain-length',
      rationale: 'The ratio of keys to buckets governs expected lookup work.',
    },
    {
      from: 'chain-length',
      to: 'resize',
      rationale: 'Growing lookup work motivates changing table size.',
    },
    {
      from: 'probe-stops',
      to: 'breaks-chain',
      rationale: 'Lookup stop rules explain why naive deletion causes search failures.',
    },
    {
      from: 'breaks-chain',
      to: 'tombstone',
      rationale: 'The broken-search failure mode motivates the deletion marker.',
    },
  ],

  contradictions: [
    {
      misconceptionId: 'mc-edge-weight-key',
      claimId: 'greedy-final',
      primary: false,
      rationale: 'Confusing single edges with path distances obscures what Dijkstra commits to.',
    },
    {
      misconceptionId: 'mc-infinite-loop',
      claimId: 'greedy-final',
      primary: false,
      rationale: 'Affects understanding of how Dijkstra processes each node.',
    },
    {
      misconceptionId: 'mc-ok-without-cycles',
      claimId: 'negative-breaks',
      primary: true,
      rationale: 'Relates to how Dijkstra behaves on negative edge weights.',
    },
    {
      misconceptionId: 'mc-ok-without-cycles',
      claimId: 'nonneg-safe',
      primary: false,
      rationale: 'Relates to Dijkstra’s edge-weight assumption.',
    },
  ],
}

const edgeId = (type: GraphEdge['type'], from: string, to: string) => `${type}:${from}->${to}`

/**
 * Assemble and validate a leak-free PublicKnowledgeGraph from the question bank
 * plus the authored pedagogical definition.
 */
export function buildPublicKnowledgeGraph(
  questions: Question[],
  definition: GraphDefinition = GAD_GRAPH_DEFINITION,
): PublicKnowledgeGraph {
  const nodesById = new Map<string, GraphNode>()
  const edgesById = new Map<string, GraphEdge>()

  const addNode = (node: GraphNode) => {
    const existing = nodesById.get(node.id)
    if (!existing) {
      nodesById.set(node.id, node)
      return
    }
    if (existing.kind !== node.kind) {
      throw new Error(
        `Knowledge graph node id collision across kinds: "${node.id}" is already a ${existing.kind}, cannot also add as ${node.kind}`,
      )
    }
    // Misconceptions (e.g. mc-ok-without-cycles) are intentionally shared across questions;
    // duplicate concepts, questions, or claims must fail loudly instead of merging silently.
    if (node.kind !== 'misconception') {
      throw new Error(`Duplicate ${node.kind} node id in knowledge graph: "${node.id}"`)
    }
  }
  const addEdge = (edge: GraphEdge) => {
    const existing = edgesById.get(edge.id)
    if (!existing) {
      edgesById.set(edge.id, edge)
    } else if (existing.type === 'contradicts' && edge.type === 'contradicts' && edge.primary && !existing.primary) {
      // Promote secondary contradiction to primary if a question explicitly sets correctedBy.
      edgesById.set(edge.id, { ...existing, primary: true, rationale: existing.rationale ?? edge.rationale })
    }
  }

  // 1. Seed authored concepts and subconcept -> topic part_of edges.
  for (const c of definition.concepts) {
    addNode(c)
    if (c.level === 'subconcept' && c.parentId) {
      addEdge({ id: edgeId('part_of', c.id, c.parentId), type: 'part_of', from: c.id, to: c.parentId })
    }
  }

  // Helper to resolve topicId for a concept id.
  const topicOf = (conceptId: string, fallbackTopicId: string): string => {
    const node = nodesById.get(conceptId)
    if (node?.kind === 'concept') {
      return node.level === 'topic' ? node.id : (node.parentId ?? fallbackTopicId)
    }
    return fallbackTopicId
  }

  // 2. Derive question, claim, misconception nodes and all question-binding edges from QUESTIONS.
  for (const q of questions) {
    // Ensure top-level topic exists even if Teammate D adds a brand-new conceptId before editing graph.ts.
    if (!nodesById.has(q.conceptId)) {
      addNode({
        id: q.conceptId,
        kind: 'concept',
        name: q.conceptName,
        level: 'topic',
        summary: `Reasoning concepts for ${q.conceptName}.`,
        parentId: null,
      })
    }

    const mappedSub = definition.questionSubconcepts[q.id]
    const conceptId = mappedSub && nodesById.has(mappedSub) ? mappedSub : q.conceptId
    const topicId = q.conceptId

    addNode({
      id: q.id,
      kind: 'question',
      conceptId,
      topicId,
      difficulty: q.difficulty,
      prompt: q.prompt,
    })

    for (const kc of q.keyClaims) {
      addNode({
        id: kc.id,
        kind: 'claim',
        label: kc.label,
        conceptId,
        topicId,
        ...(definition.claimRoles[kc.id] ? { role: definition.claimRoles[kc.id] } : {}),
      })
      addEdge({ id: edgeId('part_of', kc.id, conceptId), type: 'part_of', from: kc.id, to: conceptId })
      addEdge({ id: edgeId('assesses', q.id, kc.id), type: 'assesses', from: q.id, to: kc.id })
    }

    for (const m of q.misconceptions) {
      const meta = definition.misconceptions[m.id]
      const mConceptId = meta && nodesById.has(meta.conceptId) ? meta.conceptId : conceptId
      addNode({
        id: m.id,
        kind: 'misconception',
        // Never fall back to m.text here: non-planted traps must not leak their wording via /api/graph.
        label: meta?.label ?? 'Common misconception',
        conceptId: mConceptId,
        topicId: topicOf(mConceptId, topicId),
      })
      if (m.id === q.planted.misconceptionId) {
        addEdge({ id: edgeId('plants', q.id, m.id), type: 'plants', from: q.id, to: m.id })
      } else {
        addEdge({ id: edgeId('detects', q.id, m.id), type: 'detects', from: q.id, to: m.id })
      }
    }

    // Primary contradiction derived directly from planted.correctedBy.
    addEdge({
      id: edgeId('contradicts', q.planted.misconceptionId, q.planted.correctedBy),
      type: 'contradicts',
      from: q.planted.misconceptionId,
      to: q.planted.correctedBy,
      primary: true,
    })
  }

  // 3. Derive cross-question `targets` edges after all misconception nodes exist.
  for (const q of questions) {
    for (const targetMid of q.targetsMisconceptions) {
      if (nodesById.has(targetMid)) {
        addEdge({ id: edgeId('targets', q.id, targetMid), type: 'targets', from: q.id, to: targetMid })
      }
    }
  }

  // 4. Add authored prerequisite and secondary contradiction edges (only for nodes present in this build).
  for (const p of definition.prerequisites) {
    if (nodesById.has(p.from) && nodesById.has(p.to)) {
      addEdge({
        id: edgeId('prerequisite_of', p.from, p.to),
        type: 'prerequisite_of',
        from: p.from,
        to: p.to,
        ...(p.rationale ? { rationale: p.rationale } : {}),
      })
    }
  }

  for (const c of definition.contradictions) {
    if (nodesById.has(c.misconceptionId) && nodesById.has(c.claimId)) {
      addEdge({
        id: edgeId('contradicts', c.misconceptionId, c.claimId),
        type: 'contradicts',
        from: c.misconceptionId,
        to: c.claimId,
        primary: c.primary,
        ...(c.rationale ? { rationale: c.rationale } : {}),
      })
    }
  }

  return PublicKnowledgeGraphSchema.parse({
    version: 1,
    nodes: [...nodesById.values()],
    edges: [...edgesById.values()],
  })
}

export const PUBLIC_KNOWLEDGE_GRAPH: PublicKnowledgeGraph = buildPublicKnowledgeGraph(QUESTIONS)
