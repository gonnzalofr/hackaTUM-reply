/** Placeholder card body for a tool with no renderer: a quiet JSON preview. */
import { Card } from '@/components/ui/card'
import type { ToolCardProps } from './types'

export function JsonCard({ name, ui, state }: Pick<ToolCardProps, 'name' | 'ui' | 'state'>) {
  return (
    <Card className="gap-1 p-3">
      <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
        <span>{name}</span>
        <span>{state}</span>
      </div>
      <pre className="overflow-x-auto font-mono text-xs text-text-secondary">{JSON.stringify(ui, null, 2)}</pre>
    </Card>
  )
}
