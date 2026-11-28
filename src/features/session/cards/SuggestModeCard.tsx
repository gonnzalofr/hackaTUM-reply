/** The tutor's one-click mode suggestion (`suggest_mode`, decision F2): one line, one click, the student decides. */
import { ArrowRight } from 'lucide-react'
import { SuggestedActionSchema } from '@shared/core'
import { Button } from '@/components/ui/button'
import type { ToolCardProps } from '../types'

export function SuggestionButton({
  ui,
  onSwitchMode,
  activeMode,
  busy,
  variant = 'secondary',
}: {
  ui: unknown
  onSwitchMode?: ToolCardProps['onSwitchMode']
  activeMode?: ToolCardProps['activeMode']
  busy?: boolean
  variant?: 'secondary' | 'primary'
}) {
  const parsed = SuggestedActionSchema.safeParse(ui)
  if (!parsed.success) return null
  const s = parsed.data
  const taken = activeMode === s.switchTo
  return (
    <div className="flex justify-start">
      <Button variant={variant} shape="pill" size="md" disabled={!onSwitchMode || taken || busy} onClick={() => onSwitchMode?.(s.switchTo, s.nodeId)}>
        {s.label}
        <ArrowRight />
      </Button>
    </div>
  )
}

export function SuggestModeCard(props: ToolCardProps) {
  return <SuggestionButton ui={props.ui} onSwitchMode={props.onSwitchMode} activeMode={props.activeMode} />
}
