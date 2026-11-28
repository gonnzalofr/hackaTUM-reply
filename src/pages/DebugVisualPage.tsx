/** /debug/visual/:id : renders one scene exactly as a session's show_visual card would (for persona testing). */
import { useParams, useSearchParams } from 'react-router'
import { focusStepOf } from '../features/visual/scene-params'
import { SceneView } from '../features/visual/VisualCard'

export function DebugVisualPage() {
  const { id = '' } = useParams()
  const [q] = useSearchParams()
  const kind = q.get('kind') === 'lab' ? 'lab' : 'asset'
  return (
    <main className="mx-auto max-w-4xl space-y-3 px-4 py-6">
      <p className="text-xs text-muted-foreground">
        Debug view of scene <code>{id}</code> (add <code>?kind=lab</code> for an interactive lab id, <code>?step=</code> or <code>?focusStep=</code> for a chapter).
      </p>
      <SceneView ui={{ nodeId: 'debug', sceneId: id, kind, title: id, focusStep: focusStepOf(q) }} />
    </main>
  )
}
