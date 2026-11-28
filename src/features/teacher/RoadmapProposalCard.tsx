// TODO(E5, then the teacher-platform owner): the proposed roadmap (ProposeRoadmapInput) as an editable node graph with a publish button.
import { JsonCard } from '../session/JsonCard'
import type { ToolCardProps } from '../session/types'

export function RoadmapProposalCard({ name, ui, state }: ToolCardProps) {
  return <JsonCard name={name} ui={ui} state={state} />
}
