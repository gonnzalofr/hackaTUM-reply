/**
 * Pure Student Knowledge Graph engine: folds LearnerState.attempts onto
 * PublicKnowledgeGraph, computes node/edge statuses, provides view/query helpers,
 * and powers graph-aware next-question selection.
 *
 * No I/O, no server-only imports, 100% unit-testable.
 */
import type {
  AttemptRecord,
  ClaimKnowledgeStatus,
  ClaimNodeState,
  ClaimStatus,
  ConceptNodeState,
  ConceptStatus,
  EdgeRuntimeStatus,
  LearnerState,
  MisconceptionNodeState,
  PublicKnowledgeGraph,
  QuestionNodeState,
  StudentClaimNode,
  StudentConceptNode,
  StudentGraphEdge,
  StudentGraphNode,
  StudentKnowledgeGraph,
  StudentMisconceptionNode,
  StudentQuestionNode,
} from '../types/contracts'
import { calibrationGap, calibrationLabel, mistakesSpotted, type NextReason } from './learning'

const round2 = (n: number) => Math.round(n * 100) / 100

const CLAIM_EMA_WEIGHT = 0.5

function statusToScore(status: ClaimStatus): number {
  if (status === 'covered') return 1
  if (status === 'partial') return 0.5
  return 0
}

function claimRoundObservation(first: ClaimStatus, final: ClaimStatus): { status: ClaimKnowledgeStatus; strength: number } {
  if (first === 'covered') return { status: 'mastered', strength: 1 }
  if (final === 'covered') return { status: 'assisted', strength: 0.7 }
  if (final === 'partial') return { status: 'partial', strength: 0.4 }
  return { status: 'missing', strength: 0 }
}

function legacyClaimObservation(firstScore: number, finalScore: number): { status: ClaimKnowledgeStatus; strength: number } {
  const obs = round2(0.7 * firstScore + 0.3 * finalScore)
  if (firstScore >= 0.8) return { status: 'mastered', strength: obs }
  if (finalScore >= 0.8) return { status: 'assisted', strength: obs }
  if (finalScore >= 0.4) return { status: 'partial', strength: obs }
  return { status: 'missing', strength: obs }
}

/**
 * Deterministically derive the student's live knowledge graph from the static
 * public domain graph and the chronological attempt log.
 */
export function buildStudentGraph(graph: PublicKnowledgeGraph, state: LearnerState): StudentKnowledgeGraph {
  // Index question bindings from edges.
  const claimsByQuestion = new Map<string, string[]>()
  const plantedByQuestion = new Map<string, string>()
  const targetsByQuestion = new Map<string, string[]>()
  const questionById = new Map<string, { conceptId: string; topicId: string }>()

  for (const node of graph.nodes) {
    if (node.kind === 'question') {
      questionById.set(node.id, { conceptId: node.conceptId, topicId: node.topicId })
    }
  }

  for (const edge of graph.edges) {
    if (edge.type === 'assesses') {
      const list = claimsByQuestion.get(edge.from)
      if (list) list.push(edge.to)
      else claimsByQuestion.set(edge.from, [edge.to])
    } else if (edge.type === 'plants') {
      plantedByQuestion.set(edge.from, edge.to)
    } else if (edge.type === 'targets') {
      const list = targetsByQuestion.get(edge.from)
      if (list) list.push(edge.to)
      else targetsByQuestion.set(edge.from, [edge.to])
    }
  }

  // Mutable accumulators per node kind.
  const claimStates = new Map<string, ClaimNodeState>()
  const claimLastFirstScore = new Map<string, number>()
  const misconceptionStates = new Map<string, MisconceptionNodeState>()
  const questionStates = new Map<string, QuestionNodeState>()

  for (const node of graph.nodes) {
    if (node.kind === 'claim') {
      claimStates.set(node.id, {
        status: 'unseen',
        strength: 0,
        firstCoveredCount: 0,
        finalCoveredCount: 0,
        exposureCount: 0,
        lastEvidence: null,
        lastSeenTs: null,
      })
    } else if (node.kind === 'misconception') {
      misconceptionStates.set(node.id, {
        status: 'unseen',
        timesEndorsed: 0,
        timesResisted: 0,
        lastEndorsedTs: null,
        lastResolvedTs: null,
      })
    } else if (node.kind === 'question') {
      questionStates.set(node.id, {
        status: 'unseen',
        attemptsCount: 0,
        bestFirstScore: null,
        lastFinalScore: null,
        spottedMistake: false,
        lastSeenTs: null,
      })
    }
  }

  // Fold attempts oldest -> newest.
  for (const attempt of state.attempts) {
    // 1. Update claims.
    if (attempt.claimOutcomes && attempt.claimOutcomes.length > 0) {
      for (const outcome of attempt.claimOutcomes) {
        const cur = claimStates.get(outcome.claimId)
        if (!cur) continue
        const { status, strength } = claimRoundObservation(outcome.firstStatus, outcome.finalStatus)
        cur.strength =
          cur.exposureCount === 0
            ? strength
            : round2((1 - CLAIM_EMA_WEIGHT) * cur.strength + CLAIM_EMA_WEIGHT * strength)
        cur.status = status
        cur.exposureCount += 1
        if (outcome.firstStatus === 'covered') cur.firstCoveredCount += 1
        if (outcome.finalStatus === 'covered') cur.finalCoveredCount += 1
        if (outcome.evidence) cur.lastEvidence = outcome.evidence
        cur.lastSeenTs = attempt.ts
        claimLastFirstScore.set(outcome.claimId, statusToScore(outcome.firstStatus))
      }
    } else {
      const qClaims = claimsByQuestion.get(attempt.questionId) ?? []
      const { status, strength } = legacyClaimObservation(attempt.firstScore, attempt.finalScore)
      for (const claimId of qClaims) {
        const cur = claimStates.get(claimId)
        if (!cur) continue
        cur.strength =
          cur.exposureCount === 0
            ? strength
            : round2((1 - CLAIM_EMA_WEIGHT) * cur.strength + CLAIM_EMA_WEIGHT * strength)
        cur.status = status
        cur.exposureCount += 1
        if (attempt.firstScore >= 0.8) cur.firstCoveredCount += 1
        if (attempt.finalScore >= 0.8) cur.finalCoveredCount += 1
        cur.lastSeenTs = attempt.ts
        claimLastFirstScore.set(claimId, attempt.firstScore)
      }
    }

    // 2. Update misconceptions.
    const endorsedAny = new Set(attempt.misconceptionIds)
    const endorsedFinal = new Set<string>()
    if (attempt.finalMisconceptionIds !== undefined) {
      for (const id of attempt.finalMisconceptionIds) endorsedFinal.add(id)
    } else if (attempt.plantedBelief) {
      if (attempt.plantedBelief.finalStatus === 'reinforced') {
        endorsedFinal.add(attempt.plantedBelief.misconceptionId)
      }
      for (const id of endorsedAny) {
        if (id !== attempt.plantedBelief.misconceptionId) endorsedFinal.add(id)
      }
    } else {
      // Legacy fallback: if the score improved substantially by round end, treat endorsed beliefs as fragile (fixed with help).
      const recoveredWithHelp = attempt.finalScore > attempt.firstScore && attempt.finalScore >= 0.5
      if (!recoveredWithHelp) {
        for (const id of endorsedAny) endorsedFinal.add(id)
      }
    }

    // 2a. Endorsed misconceptions this round.
    for (const mid of endorsedAny) {
      const cur = misconceptionStates.get(mid)
      if (!cur) continue
      cur.timesEndorsed += 1
      cur.lastEndorsedTs = attempt.ts
      cur.status = endorsedFinal.has(mid) ? 'active' : 'fragile'
    }

    // 2b. Planted misconception when NOT endorsed.
    const plantedId = attempt.plantedBelief?.misconceptionId ?? plantedByQuestion.get(attempt.questionId)
    if (plantedId && !endorsedAny.has(plantedId)) {
      const cur = misconceptionStates.get(plantedId)
      if (cur) {
        const spotted = attempt.spottedMistake
        const correctedByEnd = attempt.plantedBelief
          ? attempt.plantedBelief.finalStatus === 'corrected'
          : attempt.spottedMistake

        if (spotted) {
          cur.timesResisted += 1
          cur.lastResolvedTs = attempt.ts
          // Preserve 'resolved' if the learner previously fell for this misconception and fixed it.
          cur.status =
            cur.status === 'active' || cur.status === 'fragile' || cur.status === 'resolved'
              ? 'resolved'
              : 'resisted'
        } else if (correctedByEnd) {
          cur.lastResolvedTs = attempt.ts
          if (cur.status === 'unseen') cur.status = 'resolved'
          else if (cur.status === 'active') cur.status = 'fragile'
        }
      }
    }

    // 2c. Cross-question transfer resolution via `targets` edges.
    // Uses question-level firstScore (coarse by design) so transfer works even when the targeting
    // question probes related claims without a direct primary contradiction edge, and degrades
    // uniformly for legacy attempts that lack claimOutcomes.
    for (const targetMid of targetsByQuestion.get(attempt.questionId) ?? []) {
      if (endorsedAny.has(targetMid)) continue
      const cur = misconceptionStates.get(targetMid)
      if (!cur || (cur.status !== 'active' && cur.status !== 'fragile')) continue
      if (attempt.firstScore >= 0.8) {
        cur.status = 'resolved'
        cur.lastResolvedTs = attempt.ts
      } else if (attempt.finalScore >= 0.8 && endorsedFinal.size === 0 && cur.status === 'active') {
        cur.status = 'fragile'
        cur.lastResolvedTs = attempt.ts
      }
    }

    // 3. Update question state.
    const qState = questionStates.get(attempt.questionId)
    if (qState) {
      qState.attemptsCount += 1
      qState.bestFirstScore =
        qState.bestFirstScore === null ? attempt.firstScore : Math.max(qState.bestFirstScore, attempt.firstScore)
      qState.lastFinalScore = attempt.finalScore
      qState.spottedMistake = qState.spottedMistake || attempt.spottedMistake
      qState.lastSeenTs = attempt.ts
      const plantedOk = attempt.plantedBelief ? attempt.plantedBelief.finalStatus === 'corrected' : true
      qState.status = qState.bestFirstScore >= 0.8 && attempt.finalScore >= 0.8 && plantedOk ? 'mastered' : 'attempted'
    }
  }

  // 4. Build student nodes (compute concept rollups from claims, misconceptions, and attempts).
  const studentNodes: StudentGraphNode[] = []
  const studentNodeById = new Map<string, StudentGraphNode>()

  // Pre-collect non-concept nodes first so concept rollups can aggregate them cleanly.
  const claimNodes: StudentClaimNode[] = []
  const misconceptionNodes: StudentMisconceptionNode[] = []
  const questionNodes: StudentQuestionNode[] = []

  for (const node of graph.nodes) {
    if (node.kind === 'claim') {
      const sn: StudentClaimNode = { ...node, state: claimStates.get(node.id)! }
      claimNodes.push(sn)
      studentNodeById.set(sn.id, sn)
    } else if (node.kind === 'misconception') {
      const sn: StudentMisconceptionNode = { ...node, state: misconceptionStates.get(node.id)! }
      misconceptionNodes.push(sn)
      studentNodeById.set(sn.id, sn)
    } else if (node.kind === 'question') {
      const sn: StudentQuestionNode = { ...node, state: questionStates.get(node.id)! }
      questionNodes.push(sn)
      studentNodeById.set(sn.id, sn)
    }
  }

  const conceptNodes: StudentConceptNode[] = []
  for (const node of graph.nodes) {
    if (node.kind !== 'concept') continue

    const isTopic = node.level === 'topic'
    const memberClaims = claimNodes.filter((c) => (isTopic ? c.topicId === node.id : c.conceptId === node.id))
    const memberMisconceptions = misconceptionNodes.filter((m) =>
      isTopic ? m.topicId === node.id : m.conceptId === node.id,
    )
    const memberAttempts: AttemptRecord[] = state.attempts.filter((a) => {
      const qMeta = questionById.get(a.questionId)
      if (isTopic) return (qMeta?.topicId ?? a.conceptId) === node.id
      return qMeta?.conceptId === node.id
    })

    const seenClaims = memberClaims.filter((c) => c.state.exposureCount > 0)
    const mastery =
      seenClaims.length > 0
        ? round2(seenClaims.reduce((sum, c) => sum + c.state.strength, 0) / seenClaims.length)
        : state.mastery[node.id] !== undefined
          ? state.mastery[node.id]
          : null

    let unassistedMastery: number | null = null
    const seenFirstScores = seenClaims
      .map((c) => claimLastFirstScore.get(c.id))
      .filter((v): v is number => v !== undefined)
    if (seenFirstScores.length > 0) {
      unassistedMastery = round2(seenFirstScores.reduce((s, v) => s + v, 0) / seenFirstScores.length)
    } else if (memberAttempts.length > 0) {
      unassistedMastery = round2(memberAttempts.reduce((s, a) => s + a.firstScore, 0) / memberAttempts.length)
    }

    const gap = calibrationGap(memberAttempts)
    const activeMisconceptionCount = memberMisconceptions.filter(
      (m) => m.state.status === 'active' || m.state.status === 'fragile',
    ).length
    const hasActiveMisconception = memberMisconceptions.some((m) => m.state.status === 'active')

    let status: ConceptStatus
    if (memberAttempts.length === 0 && seenClaims.length === 0 && mastery === null) {
      status = 'unseen'
    } else if ((mastery ?? 0) < 0.5 || hasActiveMisconception) {
      status = 'shaky'
    } else if ((mastery ?? 0) >= 0.8 && activeMisconceptionCount === 0 && (unassistedMastery ?? 0) >= 0.8) {
      status = 'mastered'
    } else {
      status = 'developing'
    }

    const conceptState: ConceptNodeState = {
      status,
      mastery,
      unassistedMastery,
      calibrationGap: gap,
      calibrationLabel: gap === null ? null : calibrationLabel(gap),
      mistakesSpotted: mistakesSpotted(memberAttempts),
      activeMisconceptionCount,
      attemptsCount: memberAttempts.length,
      lastSeenTs: memberAttempts.length > 0 ? Math.max(...memberAttempts.map((a) => a.ts)) : null,
    }

    const sn: StudentConceptNode = { ...node, state: conceptState }
    conceptNodes.push(sn)
    studentNodeById.set(sn.id, sn)
  }

  // Preserve original node ordering.
  for (const node of graph.nodes) {
    studentNodes.push(studentNodeById.get(node.id)!)
  }

  // 5. Compute edge runtime statuses.
  const studentEdges: StudentGraphEdge[] = graph.edges.map((edge) => {
    let status: EdgeRuntimeStatus = 'static'
    const from = studentNodeById.get(edge.from)
    const to = studentNodeById.get(edge.to)

    if (edge.type === 'prerequisite_of' && from && to) {
      const fromMet =
        (from.kind === 'concept' &&
          (from.state.status === 'mastered' || (from.state.mastery !== null && from.state.mastery >= 0.7))) ||
        (from.kind === 'claim' && (from.state.status === 'mastered' || from.state.status === 'assisted'))
      const toWeak =
        (to.kind === 'concept' && to.state.status === 'shaky') ||
        (to.kind === 'claim' && (to.state.status === 'missing' || to.state.status === 'partial'))

      if (fromMet) status = 'satisfied'
      else if (toWeak) status = 'blocking'
      else status = 'pending'
    } else if (edge.type === 'contradicts' && from?.kind === 'misconception') {
      const ms = from.state.status
      if (ms === 'active' || ms === 'fragile') status = 'active_conflict'
      else if (ms === 'resolved' || ms === 'resisted') status = 'resolved'
      else status = 'latent'
    }

    return { ...edge, status }
  })

  // 6. Compute overall summary.
  const seenTopics = conceptNodes.filter((c) => c.level === 'topic' && c.state.mastery !== null)
  const overallMastery =
    seenTopics.length > 0
      ? round2(seenTopics.reduce((s, c) => s + (c.state.mastery ?? 0), 0) / seenTopics.length)
      : null
  const totalGap = calibrationGap(state.attempts)

  return {
    version: 1,
    nodes: studentNodes,
    edges: studentEdges,
    summary: {
      overallMastery,
      calibrationGap: totalGap,
      calibrationLabel: totalGap === null ? null : calibrationLabel(totalGap),
      mistakesSpotted: mistakesSpotted(state.attempts),
      activeMisconceptionIds: misconceptionNodes.filter((m) => m.state.status === 'active').map((m) => m.id),
      fragileMisconceptionIds: misconceptionNodes.filter((m) => m.state.status === 'fragile').map((m) => m.id),
      resolvedMisconceptionIds: misconceptionNodes.filter((m) => m.state.status === 'resolved').map((m) => m.id),
      resistedMisconceptionIds: misconceptionNodes.filter((m) => m.state.status === 'resisted').map((m) => m.id),
      masteredClaimCount: claimNodes.filter((c) => c.state.status === 'mastered').length,
      assistedClaimCount: claimNodes.filter((c) => c.state.status === 'assisted').length,
      totalClaimCount: claimNodes.length,
    },
  }
}

// ─── Graph-aware next-question selection ───────────────────────────────────

export interface GraphNextPick {
  questionId: string
  reason: NextReason
  /** Node ids (misconception, claim, or concept) that motivated this pick. */
  targetNodeIds: string[]
}

/**
 * Graph-aware adaptation rule, in priority order:
 *  1. Any active or fragile misconception anywhere in the graph (active before fragile,
 *     most recently endorsed first) → unseen question with a `targets` edge to it.
 *  2. Last first-score < 0.5 with a `blocking` prerequisite_of edge into that question's
 *     claims or subconcept → unseen question assessing the unmet prerequisite.
 *  3. Last first-score ≥ 0.8 → harder unseen question in the same topic (preferring met prerequisites).
 *  4. Last first-score < 0.5 → unseen question in same topic at same or lower level.
 *  5. Otherwise → unseen question from the weakest unlocked concept.
 *  6. Everything seen → review question tied to active/fragile misconceptions, assisted-only claims,
 *     or lowest final score.
 */
export function selectNextFromGraph(graph: StudentKnowledgeGraph, state: LearnerState): GraphNextPick | null {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const questions = graph.nodes.filter((n): n is StudentQuestionNode => n.kind === 'question')
  if (questions.length === 0) return null

  const unseen = questions.filter((q) => q.state.status === 'unseen')
  const last = state.attempts.at(-1)

  const incomingConceptPrereqs = (conceptId: string) =>
    graph.edges.filter((e) => e.type === 'prerequisite_of' && e.to === conceptId)

  const prereqsSatisfied = (conceptId: string) =>
    incomingConceptPrereqs(conceptId).every((e) => e.status === 'satisfied')

  const hasNoPrereqs = (conceptId: string) => incomingConceptPrereqs(conceptId).length === 0

  // 0. Fresh learner: easiest foundational question.
  if (!last) {
    const first = [...questions].sort(
      (a, b) =>
        Number(hasNoPrereqs(b.conceptId)) - Number(hasNoPrereqs(a.conceptId)) || a.difficulty - b.difficulty,
    )[0]
    return { questionId: first.id, reason: 'unseen', targetNodeIds: [first.conceptId] }
  }

  // 1. Active or fragile misconception anywhere in the graph (active before fragile, newest first).
  const unresolvedMisconceptions = graph.nodes
    .filter(
      (n): n is StudentMisconceptionNode =>
        n.kind === 'misconception' && (n.state.status === 'active' || n.state.status === 'fragile'),
    )
    .sort((a, b) => {
      const rank = (s: StudentMisconceptionNode['state']['status']) => (s === 'active' ? 0 : 1)
      return rank(a.state.status) - rank(b.state.status) || (b.state.lastEndorsedTs ?? 0) - (a.state.lastEndorsedTs ?? 0)
    })

  for (const mc of unresolvedMisconceptions) {
    const targetingIds = new Set(
      graph.edges.filter((e) => e.type === 'targets' && e.to === mc.id).map((e) => e.from),
    )
    const targetQ = unseen
      .filter((q) => targetingIds.has(q.id))
      .sort((a, b) => a.difficulty - b.difficulty)[0]
    if (targetQ) {
      return { questionId: targetQ.id, reason: 'targets-misconception', targetNodeIds: [mc.id] }
    }
  }

  // 2. Blocking prerequisite gap after a weak first answer.
  const lastQ = byId.get(last.questionId)
  if (last.firstScore < 0.5 && lastQ?.kind === 'question') {
    const lastClaimIds = new Set(
      graph.edges.filter((e) => e.type === 'assesses' && e.from === lastQ.id).map((e) => e.to),
    )
    const blockingEdges = graph.edges.filter(
      (e) =>
        e.type === 'prerequisite_of' &&
        e.status === 'blocking' &&
        (e.to === lastQ.conceptId || lastClaimIds.has(e.to)),
    )
    for (const edge of blockingEdges) {
      const fromNode = byId.get(edge.from)
      if (!fromNode) continue
      const candidate = unseen
        .filter((q) => {
          if (fromNode.kind === 'concept') return q.conceptId === fromNode.id || q.topicId === fromNode.id
          if (fromNode.kind === 'claim') {
            return graph.edges.some((e) => e.type === 'assesses' && e.from === q.id && e.to === fromNode.id)
          }
          return false
        })
        .sort((a, b) => a.difficulty - b.difficulty)[0]
      if (candidate) {
        return {
          questionId: candidate.id,
          reason: 'prerequisite-gap',
          targetNodeIds: [edge.from, edge.to],
        }
      }
    }
  }

  // 3 & 4. Same-topic progression or reinforcement.
  const lastTopicId = lastQ?.kind === 'question' ? lastQ.topicId : last.conceptId
  const sameTopic = unseen.filter((q) => q.topicId === lastTopicId)

  if (last.firstScore >= 0.8) {
    const harder = sameTopic
      .filter((q) => q.difficulty > last.difficulty)
      .sort(
        (a, b) =>
          Number(prereqsSatisfied(b.conceptId)) - Number(prereqsSatisfied(a.conceptId)) || a.difficulty - b.difficulty,
      )[0]
    if (harder) {
      return { questionId: harder.id, reason: 'harder-same-concept', targetNodeIds: [harder.conceptId] }
    }
  } else if (last.firstScore < 0.5) {
    const retry = sameTopic
      .filter((q) => q.difficulty <= last.difficulty)
      .sort((a, b) => b.difficulty - a.difficulty)[0]
    if (retry) {
      return { questionId: retry.id, reason: 'retry-same-level', targetNodeIds: [retry.conceptId] }
    }
  }

  // 5. Weakest unlocked concept among unseen questions.
  if (unseen.length > 0) {
    const masteryOf = (conceptId: string) => {
      const node = byId.get(conceptId)
      return node?.kind === 'concept' ? (node.state.mastery ?? 0) : 0
    }
    const unlocked = unseen.filter((q) => prereqsSatisfied(q.conceptId))
    const pool = unlocked.length > 0 ? unlocked : unseen
    const weakest = [...pool].sort(
      (a, b) => masteryOf(a.topicId) - masteryOf(b.topicId) || masteryOf(a.conceptId) - masteryOf(b.conceptId) || a.difficulty - b.difficulty,
    )[0]
    return { questionId: weakest.id, reason: 'weakest-concept', targetNodeIds: [weakest.conceptId] }
  }

  // 6. All seen: review by unresolved misconception > weak/assisted claims > lowest final score.
  const unresolvedSet = new Set(unresolvedMisconceptions.map((m) => m.id))
  const questionRisk = (q: StudentQuestionNode) => {
    const linkedMcs = graph.edges
      .filter(
        (e) =>
          e.from === q.id &&
          (e.type === 'plants' || e.type === 'detects' || e.type === 'targets') &&
          unresolvedSet.has(e.to),
      )
      .map((e) => e.to)
    const assessedClaims = graph.edges
      .filter((e) => e.type === 'assesses' && e.from === q.id)
      .map((e) => byId.get(e.to))
      .filter((n): n is StudentClaimNode => n?.kind === 'claim')
    const avgStrength =
      assessedClaims.length > 0
        ? assessedClaims.reduce((s, c) => s + c.state.strength, 0) / assessedClaims.length
        : (q.state.lastFinalScore ?? 0)
    return {
      hasUnresolvedMc: linkedMcs.length > 0,
      linkedMcs,
      avgStrength,
      finalScore: q.state.lastFinalScore ?? 0,
    }
  }

  const ranked = [...questions].sort((a, b) => {
    const ra = questionRisk(a)
    const rb = questionRisk(b)
    return (
      Number(rb.hasUnresolvedMc) - Number(ra.hasUnresolvedMc) ||
      ra.finalScore - rb.finalScore ||
      ra.avgStrength - rb.avgStrength
    )
  })
  const review = ranked[0]
  const risk = questionRisk(review)
  return {
    questionId: review.id,
    reason: 'review',
    targetNodeIds: risk.linkedMcs.length > 0 ? risk.linkedMcs : [review.conceptId],
  }
}

// ─── View & query helpers for UI consumers ─────────────────────────────────

export function getNodeById(graph: StudentKnowledgeGraph, nodeId: string): StudentGraphNode | undefined {
  return graph.nodes.find((n) => n.id === nodeId)
}

/**
 * Filter out `question` nodes (and, by default, unseen misconceptions so upcoming
 * Kai openings are never spoiled) for student-facing knowledge map views.
 */
export function getKnowledgeOnlyView(
  graph: StudentKnowledgeGraph,
  opts: { includeUnseenMisconceptions?: boolean } = {},
): StudentKnowledgeGraph {
  const includeUnseen = opts.includeUnseenMisconceptions ?? false
  const nodes = graph.nodes.filter((n) => {
    if (n.kind === 'question') return false
    if (n.kind === 'misconception' && !includeUnseen && n.state.status === 'unseen') return false
    return true
  })
  const kept = new Set(nodes.map((n) => n.id))
  const edges = graph.edges.filter((e) => kept.has(e.from) && kept.has(e.to))
  return { ...graph, nodes, edges }
}

/** Slice the graph to a single topic or subconcept and its attached claims, misconceptions, and questions. */
export function getConceptSubgraph(graph: StudentKnowledgeGraph, conceptId: string): StudentKnowledgeGraph {
  const target = getNodeById(graph, conceptId)
  if (!target || target.kind !== 'concept') {
    return { ...graph, nodes: [], edges: [] }
  }
  const isTopic = target.level === 'topic'
  const nodes = graph.nodes.filter((n) => {
    if (n.kind === 'concept') {
      return n.id === conceptId || (isTopic && n.parentId === conceptId)
    }
    return isTopic ? n.topicId === conceptId : n.conceptId === conceptId
  })
  const kept = new Set(nodes.map((n) => n.id))
  const edges = graph.edges.filter((e) => kept.has(e.from) && kept.has(e.to))
  return { ...graph, nodes, edges }
}

/** Return every currently `blocking` prerequisite_of edge along with its endpoints. */
export function getBlockingPrerequisites(
  graph: StudentKnowledgeGraph,
): Array<{ edge: StudentGraphEdge; from: StudentGraphNode; to: StudentGraphNode }> {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const result: Array<{ edge: StudentGraphEdge; from: StudentGraphNode; to: StudentGraphNode }> = []
  for (const edge of graph.edges) {
    if (edge.type !== 'prerequisite_of' || edge.status !== 'blocking') continue
    const from = byId.get(edge.from)
    const to = byId.get(edge.to)
    if (from && to) result.push({ edge, from, to })
  }
  return result
}

/** Find all "Teach Kai" questions linked to a concept, claim, misconception, or question node. */
export function getQuestionsForNode(graph: StudentKnowledgeGraph, nodeId: string): StudentQuestionNode[] {
  const target = getNodeById(graph, nodeId)
  if (!target) return []
  const questions = graph.nodes.filter((n): n is StudentQuestionNode => n.kind === 'question')

  if (target.kind === 'question') return [target]
  if (target.kind === 'concept') {
    return questions.filter((q) => (target.level === 'topic' ? q.topicId === target.id : q.conceptId === target.id))
  }
  if (target.kind === 'claim') {
    const qIds = new Set(graph.edges.filter((e) => e.type === 'assesses' && e.to === target.id).map((e) => e.from))
    return questions.filter((q) => qIds.has(q.id))
  }
  // misconception: prioritize targeting questions, then planting/detecting questions
  const priority = new Map<string, number>()
  for (const e of graph.edges) {
    if (e.to !== target.id) continue
    if (e.type === 'targets') priority.set(e.from, Math.min(priority.get(e.from) ?? 9, 0))
    else if (e.type === 'plants') priority.set(e.from, Math.min(priority.get(e.from) ?? 9, 1))
    else if (e.type === 'detects') priority.set(e.from, Math.min(priority.get(e.from) ?? 9, 2))
  }
  return questions
    .filter((q) => priority.has(q.id))
    .sort((a, b) => (priority.get(a.id) ?? 9) - (priority.get(b.id) ?? 9) || a.difficulty - b.difficulty)
}
