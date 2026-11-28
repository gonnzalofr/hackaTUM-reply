/** Practice cards: the posed problem (statement only, never the solution) and the conclusion (outcome badge, verdict, solution). */
import { Markdown } from '@/components/Markdown'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { ConcludeProblemUiSchema, PoseExamProblemUiSchema } from '@shared/modes/practice'
import { JsonCard } from '../session/JsonCard'
import type { ToolCardProps } from '../session/types'

const DEMAND: Record<string, string> = { recall: 'Recall', discrimination: 'Discriminate', composition: 'Compose' }

export function PoseProblemCard({ name, ui, state }: ToolCardProps) {
  const p = PoseExamProblemUiSchema.safeParse(ui)
  if (!p.success) return <JsonCard name={name} ui={ui} state={state} />
  return (
    <Card className="gap-3 p-4">
      <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
        <span>Practice · {DEMAND[p.data.mode] ?? p.data.mode}</span>
        <span>{state === 'pending' ? 'Open' : state === 'dismissed' ? 'Skipped' : 'Done'}</span>
      </div>
      <Markdown className="text-base text-foreground">{p.data.statement}</Markdown>
    </Card>
  )
}

const OUTCOME: Record<string, { label: string; tone: string }> = {
  solved: { label: 'Solved', tone: 'text-success-foreground' },
  solvedWithHints: { label: 'Solved with hints', tone: 'text-success-foreground' },
  movedOn: { label: 'Moved on', tone: 'text-warning-foreground' },
  surrendered: { label: 'Gave up', tone: 'text-destructive-foreground' },
  dismissed: { label: 'Skipped', tone: 'text-muted-foreground' },
}

export function ConcludeProblemCard({ name, ui, state }: ToolCardProps) {
  const p = ConcludeProblemUiSchema.safeParse(ui)
  if (!p.success) return <JsonCard name={name} ui={ui} state={state} />
  const o = OUTCOME[p.data.outcome] ?? OUTCOME.dismissed!
  return (
    <Card className="gap-3 p-4">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Practice · Result</span>
        <span className={cn('inline-flex h-5 items-center rounded-full px-2 text-xs font-medium surface-ring', o.tone)}>{o.label}</span>
      </div>
      <Markdown className="text-base text-foreground">{p.data.verdict}</Markdown>
      {p.data.modelSolution && (
        <div className="space-y-1.5 border-t border-border pt-3">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Solution</p>
          <Markdown className="text-sm text-text-secondary">{p.data.modelSolution}</Markdown>
        </div>
      )}
    </Card>
  )
}
