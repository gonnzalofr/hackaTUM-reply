/** Placeholder card body: a clean JSON preview until the owner of a card replaces it. */
import type { ToolCardProps } from './types'

export function JsonCard({ name, ui, state }: Pick<ToolCardProps, 'name' | 'ui' | 'state'>) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
      <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
        <span className="font-mono">{name}</span>
        <span>{state}</span>
      </div>
      <pre className="overflow-x-auto text-xs text-slate-700">{JSON.stringify(ui, null, 2)}</pre>
    </div>
  )
}
