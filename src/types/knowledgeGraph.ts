/**
 * Student Knowledge Graph contracts (Zod schemas + inferred TS types).
 *
 * Two-layer model:
 *  1. PublicKnowledgeGraph — static, leak-free domain ontology (concepts, claims,
 *     misconceptions, questions, and typed edges). Served by GET /api/graph.
 *     Never carries KeyClaim.text, Misconception.correction, probes, or keywords.
 *  2. StudentKnowledgeGraph — pure derived overlay produced by folding
 *     LearnerState.attempts onto PublicKnowledgeGraph (see src/lib/knowledgeGraph.ts).
 *
 * Re-exported from src/types/contracts.ts so UI and server import from one contract entry point.
 */
import { z } from 'zod'

const GraphDifficultySchema = z.union([z.literal(1), z.literal(2), z.literal(3)])

// ─── Node schemas (static, public-safe) ────────────────────────────────────

export const ConceptLevelSchema = z.enum(['topic', 'subconcept'])
export type ConceptLevel = z.infer<typeof ConceptLevelSchema>

export const ClaimRoleSchema = z.enum(['mechanism', 'invariant', 'failure-mode', 'fix', 'complexity'])
export type ClaimRole = z.infer<typeof ClaimRoleSchema>

export const ConceptNodeSchema = z.object({
  id: z.string(),
  kind: z.literal('concept'),
  name: z.string(),
  level: ConceptLevelSchema,
  /** Short, non-revealing description of what this concept covers. */
  summary: z.string(),
  /** Parent topic id when level === 'subconcept', null for top-level topics. */
  parentId: z.string().nullable(),
  difficulty: GraphDifficultySchema.optional(),
})
export type ConceptNode = z.infer<typeof ConceptNodeSchema>

export const ClaimNodeSchema = z.object({
  id: z.string(),
  kind: z.literal('claim'),
  /** Non-revealing hint mirroring KeyClaim.label; never the full claim text. */
  label: z.string(),
  /** Owning concept id (subconcept when present, else topic). */
  conceptId: z.string(),
  /** Top-level topic id (matches Question.conceptId). */
  topicId: z.string(),
  role: ClaimRoleSchema.optional(),
})
export type ClaimNode = z.infer<typeof ClaimNodeSchema>

export const MisconceptionNodeSchema = z.object({
  id: z.string(),
  kind: z.literal('misconception'),
  /** Short pill label for compact graph views. */
  label: z.string(),
  /** The wrong belief itself (never its correction). UI keeps unseen misconceptions hidden. */
  text: z.string(),
  /** Primary concept where this misconception lives. */
  conceptId: z.string(),
  /** Top-level topic id. */
  topicId: z.string(),
})
export type MisconceptionNode = z.infer<typeof MisconceptionNodeSchema>

export const QuestionNodeSchema = z.object({
  id: z.string(),
  kind: z.literal('question'),
  /** Fine-grained owning concept id (subconcept when present, else topic). */
  conceptId: z.string(),
  /** Top-level topic id (matches Question.conceptId). */
  topicId: z.string(),
  difficulty: GraphDifficultySchema,
  prompt: z.string(),
})
export type QuestionNode = z.infer<typeof QuestionNodeSchema>

export const GraphNodeSchema = z.discriminatedUnion('kind', [
  ConceptNodeSchema,
  ClaimNodeSchema,
  MisconceptionNodeSchema,
  QuestionNodeSchema,
])
export type GraphNode = z.infer<typeof GraphNodeSchema>
export type GraphNodeKind = GraphNode['kind']

// ─── Edge schemas (static, typed by relationship) ──────────────────────────

export const PartOfEdgeSchema = z.object({
  id: z.string(),
  type: z.literal('part_of'),
  from: z.string(),
  to: z.string(),
})
export type PartOfEdge = z.infer<typeof PartOfEdgeSchema>

export const PrerequisiteOfEdgeSchema = z.object({
  id: z.string(),
  type: z.literal('prerequisite_of'),
  from: z.string(),
  to: z.string(),
  /** Non-revealing explanation of why `from` supports `to`. */
  rationale: z.string().optional(),
})
export type PrerequisiteOfEdge = z.infer<typeof PrerequisiteOfEdgeSchema>

export const ContradictsEdgeSchema = z.object({
  id: z.string(),
  type: z.literal('contradicts'),
  from: z.string(),
  to: z.string(),
  /** True when covering `to` directly refutes `from` (e.g. planted.correctedBy). */
  primary: z.boolean(),
  rationale: z.string().optional(),
})
export type ContradictsEdge = z.infer<typeof ContradictsEdgeSchema>

export const AssessesEdgeSchema = z.object({
  id: z.string(),
  type: z.literal('assesses'),
  from: z.string(),
  to: z.string(),
})
export type AssessesEdge = z.infer<typeof AssessesEdgeSchema>

export const PlantsEdgeSchema = z.object({
  id: z.string(),
  type: z.literal('plants'),
  from: z.string(),
  to: z.string(),
})
export type PlantsEdge = z.infer<typeof PlantsEdgeSchema>

export const DetectsEdgeSchema = z.object({
  id: z.string(),
  type: z.literal('detects'),
  from: z.string(),
  to: z.string(),
})
export type DetectsEdge = z.infer<typeof DetectsEdgeSchema>

export const TargetsEdgeSchema = z.object({
  id: z.string(),
  type: z.literal('targets'),
  from: z.string(),
  to: z.string(),
  rationale: z.string().optional(),
})
export type TargetsEdge = z.infer<typeof TargetsEdgeSchema>

export const GraphEdgeSchema = z.discriminatedUnion('type', [
  PartOfEdgeSchema,
  PrerequisiteOfEdgeSchema,
  ContradictsEdgeSchema,
  AssessesEdgeSchema,
  PlantsEdgeSchema,
  DetectsEdgeSchema,
  TargetsEdgeSchema,
])
export type GraphEdge = z.infer<typeof GraphEdgeSchema>
export type GraphEdgeType = GraphEdge['type']

// ─── PublicKnowledgeGraph with structural & DAG validation ─────────────────

function findPrerequisiteCycle(edges: PrerequisiteOfEdge[]): string[] | null {
  const adj = new Map<string, string[]>()
  for (const e of edges) {
    const list = adj.get(e.from)
    if (list) list.push(e.to)
    else adj.set(e.from, [e.to])
  }
  // 0 = unvisited, 1 = visiting, 2 = done
  const color = new Map<string, 0 | 1 | 2>()
  const stack: string[] = []

  const dfs = (u: string): string[] | null => {
    color.set(u, 1)
    stack.push(u)
    for (const v of adj.get(u) ?? []) {
      const c = color.get(v) ?? 0
      if (c === 1) return [...stack.slice(stack.indexOf(v)), v]
      if (c === 0) {
        const found = dfs(v)
        if (found) return found
      }
    }
    stack.pop()
    color.set(u, 2)
    return null
  }

  for (const node of adj.keys()) {
    if ((color.get(node) ?? 0) === 0) {
      const cycle = dfs(node)
      if (cycle) return cycle
    }
  }
  return null
}

export const PublicKnowledgeGraphSchema = z
  .object({
    version: z.literal(1),
    nodes: z.array(GraphNodeSchema),
    edges: z.array(GraphEdgeSchema),
  })
  .superRefine((graph, ctx) => {
    const byId = new Map<string, GraphNode>()
    for (let i = 0; i < graph.nodes.length; i++) {
      const node = graph.nodes[i]
      if (byId.has(node.id)) {
        ctx.addIssue({ code: 'custom', path: ['nodes', i, 'id'], message: `Duplicate node id: ${node.id}` })
      } else {
        byId.set(node.id, node)
      }
    }

    for (let i = 0; i < graph.nodes.length; i++) {
      const node = graph.nodes[i]
      if (node.kind === 'concept') {
        if (node.level === 'topic' && node.parentId !== null) {
          ctx.addIssue({ code: 'custom', path: ['nodes', i, 'parentId'], message: `Topic ${node.id} must have parentId === null` })
        }
        if (node.level === 'subconcept') {
          const parent = node.parentId ? byId.get(node.parentId) : undefined
          if (!parent || parent.kind !== 'concept' || parent.level !== 'topic') {
            ctx.addIssue({
              code: 'custom',
              path: ['nodes', i, 'parentId'],
              message: `Subconcept ${node.id} parentId (${String(node.parentId)}) must reference a topic concept`,
            })
          }
        }
      } else {
        const concept = byId.get(node.conceptId)
        if (!concept || concept.kind !== 'concept') {
          ctx.addIssue({
            code: 'custom',
            path: ['nodes', i, 'conceptId'],
            message: `${node.kind} ${node.id} conceptId (${node.conceptId}) must reference a concept node`,
          })
        }
        const topic = byId.get(node.topicId)
        if (!topic || topic.kind !== 'concept' || topic.level !== 'topic') {
          ctx.addIssue({
            code: 'custom',
            path: ['nodes', i, 'topicId'],
            message: `${node.kind} ${node.id} topicId (${node.topicId}) must reference a topic concept`,
          })
        }
      }
    }

    const edgeIds = new Set<string>()
    const prereqEdges: PrerequisiteOfEdge[] = []

    for (let i = 0; i < graph.edges.length; i++) {
      const e = graph.edges[i]
      if (edgeIds.has(e.id)) {
        ctx.addIssue({ code: 'custom', path: ['edges', i, 'id'], message: `Duplicate edge id: ${e.id}` })
      } else {
        edgeIds.add(e.id)
      }

      const from = byId.get(e.from)
      const to = byId.get(e.to)
      if (!from) {
        ctx.addIssue({ code: 'custom', path: ['edges', i, 'from'], message: `Edge ${e.id} references unknown node: ${e.from}` })
        continue
      }
      if (!to) {
        ctx.addIssue({ code: 'custom', path: ['edges', i, 'to'], message: `Edge ${e.id} references unknown node: ${e.to}` })
        continue
      }

      switch (e.type) {
        case 'part_of': {
          const validSubconcept = from.kind === 'concept' && from.level === 'subconcept' && to.kind === 'concept' && to.level === 'topic'
          const validClaim = from.kind === 'claim' && to.kind === 'concept'
          if (!validSubconcept && !validClaim) {
            ctx.addIssue({
              code: 'custom',
              path: ['edges', i],
              message: `part_of edge ${e.id} must link subconcept→topic or claim→concept`,
            })
          }
          break
        }
        case 'prerequisite_of': {
          const sameAllowedKind =
            (from.kind === 'concept' && to.kind === 'concept') || (from.kind === 'claim' && to.kind === 'claim')
          if (!sameAllowedKind || e.from === e.to) {
            ctx.addIssue({
              code: 'custom',
              path: ['edges', i],
              message: `prerequisite_of edge ${e.id} must link distinct concepts or distinct claims`,
            })
          }
          prereqEdges.push(e)
          break
        }
        case 'contradicts': {
          if (from.kind !== 'misconception' || to.kind !== 'claim') {
            ctx.addIssue({
              code: 'custom',
              path: ['edges', i],
              message: `contradicts edge ${e.id} must link misconception→claim`,
            })
          }
          break
        }
        case 'assesses': {
          if (from.kind !== 'question' || to.kind !== 'claim') {
            ctx.addIssue({
              code: 'custom',
              path: ['edges', i],
              message: `assesses edge ${e.id} must link question→claim`,
            })
          }
          break
        }
        case 'plants':
        case 'detects':
        case 'targets': {
          if (from.kind !== 'question' || to.kind !== 'misconception') {
            ctx.addIssue({
              code: 'custom',
              path: ['edges', i],
              message: `${e.type} edge ${e.id} must link question→misconception`,
            })
          }
          break
        }
      }
    }

    const cycle = findPrerequisiteCycle(prereqEdges)
    if (cycle) {
      ctx.addIssue({
        code: 'custom',
        path: ['edges'],
        message: `prerequisite_of edges contain a cycle: ${cycle.join(' -> ')}`,
      })
    }
  })
export type PublicKnowledgeGraph = z.infer<typeof PublicKnowledgeGraphSchema>

// ─── Derived Student Overlay (computed in src/lib/knowledgeGraph.ts) ───────

export const ConceptStatusSchema = z.enum(['unseen', 'shaky', 'developing', 'mastered'])
export type ConceptStatus = z.infer<typeof ConceptStatusSchema>

export const ClaimKnowledgeStatusSchema = z.enum(['unseen', 'missing', 'partial', 'assisted', 'mastered'])
export type ClaimKnowledgeStatus = z.infer<typeof ClaimKnowledgeStatusSchema>

export const MisconceptionStatusSchema = z.enum(['unseen', 'active', 'fragile', 'resolved', 'resisted'])
export type MisconceptionStatus = z.infer<typeof MisconceptionStatusSchema>

export const QuestionKnowledgeStatusSchema = z.enum(['unseen', 'attempted', 'mastered'])
export type QuestionKnowledgeStatus = z.infer<typeof QuestionKnowledgeStatusSchema>

export const EdgeRuntimeStatusSchema = z.enum([
  'static',
  'pending',
  'satisfied',
  'blocking',
  'latent',
  'active_conflict',
  'resolved',
])
export type EdgeRuntimeStatus = z.infer<typeof EdgeRuntimeStatusSchema>

export const GraphCalibrationLabelSchema = z.enum(['overconfident', 'calibrated', 'underconfident'])

export const ConceptNodeStateSchema = z.object({
  status: ConceptStatusSchema,
  mastery: z.number().min(0).max(1).nullable(),
  /** First-turn-only mastery (before Kai's follow-up scaffolding). */
  unassistedMastery: z.number().min(0).max(1).nullable(),
  calibrationGap: z.number().nullable(),
  calibrationLabel: GraphCalibrationLabelSchema.nullable(),
  mistakesSpotted: z.object({ spotted: z.number().int().min(0), total: z.number().int().min(0) }),
  /** Count of attached misconceptions currently 'active' or 'fragile'. */
  activeMisconceptionCount: z.number().int().min(0),
  attemptsCount: z.number().int().min(0),
  lastSeenTs: z.number().nullable(),
})
export type ConceptNodeState = z.infer<typeof ConceptNodeStateSchema>

export const ClaimNodeStateSchema = z.object({
  status: ClaimKnowledgeStatusSchema,
  strength: z.number().min(0).max(1),
  firstCoveredCount: z.number().int().min(0),
  finalCoveredCount: z.number().int().min(0),
  exposureCount: z.number().int().min(0),
  /** Short verbatim quote from the learner's own answer supporting this claim. */
  lastEvidence: z.string().nullable(),
  lastSeenTs: z.number().nullable(),
})
export type ClaimNodeState = z.infer<typeof ClaimNodeStateSchema>

export const MisconceptionNodeStateSchema = z.object({
  status: MisconceptionStatusSchema,
  timesEndorsed: z.number().int().min(0),
  timesResisted: z.number().int().min(0),
  lastEndorsedTs: z.number().nullable(),
  lastResolvedTs: z.number().nullable(),
})
export type MisconceptionNodeState = z.infer<typeof MisconceptionNodeStateSchema>

export const QuestionNodeStateSchema = z.object({
  status: QuestionKnowledgeStatusSchema,
  attemptsCount: z.number().int().min(0),
  bestFirstScore: z.number().min(0).max(1).nullable(),
  lastFinalScore: z.number().min(0).max(1).nullable(),
  spottedMistake: z.boolean(),
  lastSeenTs: z.number().nullable(),
})
export type QuestionNodeState = z.infer<typeof QuestionNodeStateSchema>

export type StudentConceptNode = ConceptNode & { state: ConceptNodeState }
export type StudentClaimNode = ClaimNode & { state: ClaimNodeState }
export type StudentMisconceptionNode = MisconceptionNode & { state: MisconceptionNodeState }
export type StudentQuestionNode = QuestionNode & { state: QuestionNodeState }

export type StudentGraphNode =
  | StudentConceptNode
  | StudentClaimNode
  | StudentMisconceptionNode
  | StudentQuestionNode

export type StudentGraphEdge = GraphEdge & { status: EdgeRuntimeStatus }

export interface StudentKnowledgeSummary {
  overallMastery: number | null
  calibrationGap: number | null
  calibrationLabel: z.infer<typeof GraphCalibrationLabelSchema> | null
  mistakesSpotted: { spotted: number; total: number }
  activeMisconceptionIds: string[]
  fragileMisconceptionIds: string[]
  resolvedMisconceptionIds: string[]
  resistedMisconceptionIds: string[]
  masteredClaimCount: number
  assistedClaimCount: number
  totalClaimCount: number
}

export interface StudentKnowledgeGraph {
  version: 1
  nodes: StudentGraphNode[]
  edges: StudentGraphEdge[]
  summary: StudentKnowledgeSummary
}
