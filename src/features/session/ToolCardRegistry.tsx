/**
 * FROZEN registry (Step 0): tool name -> card renderer. Every card lives in its owner's folder, so a mode
 * owner replaces its stub card without touching this file. Unknown tools fall back to the JSON preview.
 */
import type { ComponentType } from 'react'
import { PoseProblemCard, ConcludeProblemCard } from '../practice/PracticeCard'
import { SocraticCard } from '../socratic/SocraticCard'
import { RoadmapProposalCard } from '../teacher/RoadmapProposalCard'
import { VisualCard } from '../visual/VisualCard'
import { AskCheckCard } from './cards/AskCheckCard'
import { DiagnosisCard } from './cards/DiagnosisCard'
import { RoadmapExtendCard } from './cards/RoadmapExtendCard'
import { SuggestModeCard } from './cards/SuggestModeCard'
import { JsonCard } from './JsonCard'
import type { ToolCardProps } from './types'

const TOOL_CARD_RENDERERS: Record<string, ComponentType<ToolCardProps>> = {
  ask_check: AskCheckCard,
  ask_socratic: SocraticCard,
  show_visual: VisualCard,
  pose_exam_problem: PoseProblemCard,
  conclude_problem: ConcludeProblemCard,
  propose_roadmap: RoadmapProposalCard,
  suggest_mode: SuggestModeCard,
  finish_diagnosis: DiagnosisCard,
  roadmap_extend: RoadmapExtendCard,
}

export function ToolCard(props: ToolCardProps) {
  const Card = TOOL_CARD_RENDERERS[props.name]
  return Card ? <Card {...props} /> : <JsonCard name={props.name} ui={props.ui} state={props.state} />
}
