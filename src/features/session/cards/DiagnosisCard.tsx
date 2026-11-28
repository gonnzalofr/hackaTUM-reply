/** The verdicts of the diagnostic round (`finish_diagnosis`, decision F1) and the suggested start. */
import { FinishDiagnosisUiSchema } from '@shared/modes/diagnose'
import { JsonCard } from '../JsonCard'
import { Markdown } from '../../../components/Markdown'
import { Badge } from '@/components/ui/badge'
import type { ToolCardProps } from '../types'
import { SuggestionButton } from './SuggestModeCard'

// Status colours are the theme's (success / warning / neutral), through the Badge variants.
const VERDICT_VARIANT: Record<string, 'success' | 'warning' | 'secondary'> = { holds: 'success', shaky: 'warning', unseen: 'secondary' }

export function DiagnosisCard(props: ToolCardProps) {
  const parsed = FinishDiagnosisUiSchema.safeParse(props.ui)
  if (!parsed.success) return <JsonCard name={props.name} ui={props.ui} state={props.state} />
  const ui = parsed.data
  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4 text-sm">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Where you stand</p>
      <ul className="space-y-1.5">
        {ui.verdicts.map((v) => (
          <li key={v.nodeId} className="flex items-start gap-2">
            <Badge variant={VERDICT_VARIANT[v.verdict] ?? 'secondary'} className="shrink-0">
              {v.verdict}
            </Badge>
            <div className="min-w-0">
              <span className="font-medium text-foreground">{v.title}</span>
              <Markdown className="text-muted-foreground">{`${v.evidence}${v.inferred ? ' (inferred)' : ''}`}</Markdown>
            </div>
          </li>
        ))}
      </ul>
      {ui.suggestion && <SuggestionButton ui={ui.suggestion} onSwitchMode={props.onSwitchMode} activeMode={props.activeMode} />}
    </div>
  )
}
