/**
 * The lecture roadmap: teacher-approved base nodes in order, each followed by the nodes the tutor added for this
 * student (with the reason visible). The current node is highlighted, each node shows one of the four derived
 * states, and a click focuses a node (its summary opens and the session uses it for a mode switch).
 */
import type { EffectiveRoadmap } from '@shared/roadmap'
import { orderNodes, STATE_STYLE } from './roadmap-utils'

export function RoadmapPanel({
  roadmap,
  focusedNodeId,
  onFocusNode,
}: {
  roadmap: EffectiveRoadmap | null
  focusedNodeId?: string | null
  onFocusNode?: (id: string) => void
}) {
  if (!roadmap) return <p className="text-sm text-muted-foreground">No roadmap yet.</p>
  const done = roadmap.nodes.filter((n) => n.state === 'consolidated').length
  return (
    <div>
      <p className="mb-2 text-xs text-muted-foreground">
        {done}/{roadmap.nodes.length} consolidated
      </p>
      <ol className="space-y-1.5">
        {orderNodes(roadmap).map((n) => {
          const st = STATE_STYLE[n.state]
          const current = roadmap.currentNodeId === n.id
          const focused = focusedNodeId === n.id
          return (
            <li key={n.id} className={n.origin === 'student' ? 'ml-4' : ''}>
              <button
                type="button"
                onClick={() => onFocusNode?.(n.id)}
                aria-current={current ? 'step' : undefined}
                className={`w-full rounded-md border p-2 text-left text-sm ${
                  current ? 'border-foreground bg-card shadow-sm' : 'border-border bg-card/60 hover:border-line-strong'
                } ${focused ? 'ring-2 ring-blue/40' : ''}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">
                    {n.isKey && <span title="Key concept" className="mr-1 text-yellow">★</span>}
                    {n.title}
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${st.cls}`}>{st.label}</span>
                </span>
                {n.origin === 'student' && n.reason && (
                  <span className="mt-1 block text-xs text-link">Added for you: {n.reason}</span>
                )}
                {focused && n.summary && <span className="mt-1 block text-xs text-muted-foreground">{n.summary}</span>}
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
