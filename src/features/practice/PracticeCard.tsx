// TODO(E5, then the practice owner): the posed problem (PoseExamProblemUi) and the concluded verdict + solution reveal (ConcludeProblemUi).
import { JsonCard } from '../session/JsonCard'
import type { ToolCardProps } from '../session/types'

export function PoseProblemCard({ name, ui, state }: ToolCardProps) {
  return <JsonCard name={name} ui={ui} state={state} />
}

export function ConcludeProblemCard({ name, ui, state }: ToolCardProps) {
  return <JsonCard name={name} ui={ui} state={state} />
}
