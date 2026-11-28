/** The tutor's one-click mode suggestion (`suggest_mode`, decision F2): the student decides. */
import { SuggestedActionSchema } from '@shared/core'
import type { ToolCardProps } from '../types'

export function SuggestionButton({ ui, onSwitchMode, activeMode, busy }: { ui: unknown; onSwitchMode?: ToolCardProps['onSwitchMode']; activeMode?: ToolCardProps['activeMode']; busy?: boolean }) {
  const parsed = SuggestedActionSchema.safeParse(ui)
  if (!parsed.success) return null
  const s = parsed.data
  const taken = activeMode === s.switchTo
  return (
    <div className="flex justify-start">
      <button
        type="button"
        disabled={!onSwitchMode || taken || busy}
        onClick={() => onSwitchMode?.(s.switchTo, s.nodeId)}
        className="rounded-full border border-sky-300 bg-sky-50 px-4 py-1.5 text-sm font-medium text-sky-900 hover:bg-sky-100 disabled:opacity-50"
      >
        {s.label}
      </button>
    </div>
  )
}

export function SuggestModeCard(props: ToolCardProps) {
  return <SuggestionButton ui={props.ui} onSwitchMode={props.onSwitchMode} activeMode={props.activeMode} />
}
