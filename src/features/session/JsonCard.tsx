/** Placeholder card body: a clean JSON preview until the owner of a card replaces it. */
import type { ToolCardProps } from './types'

export function JsonCard({ name, ui, state }: Pick<ToolCardProps, 'name' | 'ui' | 'state'>) {
  return (
    <div className="rounded-lg border border-border bg-card p-3 text-sm">
      <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-mono">{name}</span>
        <span>{state}</span>
      </div>
      <pre className="overflow-x-auto text-xs text-text-secondary">{JSON.stringify(ui, null, 2)}</pre>
    </div>
  )
}
