/**
 * Fast digression check: how far does a generated follow-up drift from the ORIGINAL question?
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * Always measured against the original (professor-designed anchor) question, never against the
 * previous follow-up, so slow step-by-step drift is caught too. Cheapest check first:
 *   1. Graph hops (code): distance in the concept graph from the anchor's concept, capped at 3.
 *      `hardRejectHops` or more → reject without any AI call.
 *   2. Semantic drift (cheap AI): a small model rates 0–10 how far the candidate drifts from what the
 *      anchor tests (higher = more digression).
 *   3. Digression score (code) = wHops·(hops/3) + wSemantic·(drift/10), in 0..1:
 *        score >  maxScore  → reject
 *        score <  safeScore → 'safe'
 *        otherwise          → 'grey'
 *      If the drift scorer fails, the outcome is 'grey' (never 'safe'), so a stronger check decides.
 *
 * The full follow-up pipeline (budget, structure, repeats, judge, solver, regeneration) is in followup.ts.
 *
 * ⚠ PRELIMINARY thresholds and weights: listed in docs/socratic-to-revise.md.
 */

export interface QuestionRef {
  /** Concept node id in the knowledge graph. */
  conceptId: string
  /** The question as shown to the student (stem + options). */
  text: string
}

export interface AnchorRef extends QuestionRef {
  /** The key concept the anchor tests, in one or two sentences (from the professor's material). */
  keyConcept: string
}

/** Minimal view of the concept graph: undirected adjacency over concept ids. */
export interface ConceptGraph {
  neighbours(conceptId: string): readonly string[]
}

/** Cheap AI: 0 = tests exactly what the anchor tests, 10 = unrelated. */
export type DriftScorer = (anchor: AnchorRef, candidate: QuestionRef) => Promise<number>

export interface DigressionConfig {
  /** Hops are capped here in the score (0..maxHops). */
  maxHops: number
  /** At or above this many hops: reject without calling any AI. */
  hardRejectHops: number
  weights: { hops: number; semantic: number }
  /** Below this: 'safe'. */
  safeScore: number
  /** Above this: reject. */
  maxScore: number
}

// PRELIMINARY values; see docs/socratic-to-revise.md.
export const DEFAULT_DIGRESSION_CONFIG: DigressionConfig = {
  maxHops: 3,
  hardRejectHops: 2,
  weights: { hops: 0.5, semantic: 0.5 },
  safeScore: 0.25,
  maxScore: 0.5,
}

export type DigressionOutcome = 'safe' | 'grey' | 'reject'

export interface DigressionResult {
  outcome: DigressionOutcome
  reason: 'too_far_in_graph' | 'over_max_score' | 'under_safe_score' | 'grey_zone' | 'scorer_failed'
  /** 0..1, higher = more digression. null when rejected before scoring. */
  score: number | null
  hops: number
  /** Raw 0..10 drift from the cheap AI; null if not called or it failed. */
  drift: number | null
}

/** Breadth-first hop distance between two concepts, capped at `cap`. Unreachable → cap. */
export function graphHops(graph: ConceptGraph, from: string, to: string, cap = DEFAULT_DIGRESSION_CONFIG.maxHops): number {
  if (from === to) return 0
  const seen = new Set([from])
  let frontier = [from]
  for (let depth = 1; depth <= cap; depth++) {
    const next: string[] = []
    for (const node of frontier) {
      for (const n of graph.neighbours(node)) {
        if (n === to) return depth
        if (!seen.has(n)) {
          seen.add(n)
          next.push(n)
        }
      }
    }
    if (next.length === 0) break
    frontier = next
  }
  return cap
}

/** Build a ConceptGraph from an edge list (e.g. prerequisite_of / part_of edges), treated as undirected. */
export function graphFromEdges(edges: ReadonlyArray<{ from: string; to: string }>): ConceptGraph {
  const adj = new Map<string, string[]>()
  const link = (a: string, b: string) => adj.set(a, [...(adj.get(a) ?? []), b])
  for (const { from, to } of edges) {
    link(from, to)
    link(to, from)
  }
  return { neighbours: (id) => adj.get(id) ?? [] }
}

/** The digression score, 0..1. `drift` is the cheap AI's 0..10 rating. */
export function digressionScore(hops: number, drift: number, config: DigressionConfig = DEFAULT_DIGRESSION_CONFIG): number {
  const h = Math.min(Math.max(hops, 0), config.maxHops) / config.maxHops
  const s = Math.min(Math.max(drift, 0), 10) / 10
  return config.weights.hops * h + config.weights.semantic * s
}

/** The free graph-hop reject: a concept `hardRejectHops` or more from the anchor, decided in code with no AI call. */
export function hopReject(anchor: AnchorRef, candidate: QuestionRef, graph: ConceptGraph, config: DigressionConfig = DEFAULT_DIGRESSION_CONFIG): DigressionResult | null {
  const hops = graphHops(graph, anchor.conceptId, candidate.conceptId, config.maxHops)
  return hops >= config.hardRejectHops ? { outcome: 'reject', reason: 'too_far_in_graph', score: null, hops, drift: null } : null
}

export async function checkDigression(
  anchor: AnchorRef,
  candidate: QuestionRef,
  deps: { graph: ConceptGraph; scoreDrift: DriftScorer },
  config: DigressionConfig = DEFAULT_DIGRESSION_CONFIG,
): Promise<DigressionResult> {
  const far = hopReject(anchor, candidate, deps.graph, config)
  if (far) return far
  const hops = graphHops(deps.graph, anchor.conceptId, candidate.conceptId, config.maxHops)

  let drift: number
  try {
    drift = await deps.scoreDrift(anchor, candidate)
    if (!Number.isFinite(drift)) throw new Error('non-numeric drift')
  } catch {
    // Unknown meaning: never 'safe'; a stronger check must decide.
    const score = Math.min(Math.max(digressionScore(hops, 10, config), config.safeScore), config.maxScore)
    return { outcome: 'grey', reason: 'scorer_failed', score, hops, drift: null }
  }

  const score = digressionScore(hops, drift, config)
  if (score > config.maxScore) return { outcome: 'reject', reason: 'over_max_score', score, hops, drift }
  if (score < config.safeScore) return { outcome: 'safe', reason: 'under_safe_score', score, hops, drift }
  return { outcome: 'grey', reason: 'grey_zone', score, hops, drift }
}
