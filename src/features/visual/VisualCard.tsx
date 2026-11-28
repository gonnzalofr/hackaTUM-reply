/**
 * show_visual: renders the scene named by `ShowVisualUi` (shared/modes/visual.ts) with the Visual Hub's own
 * components (src/visuals/). `kind: 'asset'` opens the clip cued to `focusStep`; `kind: 'lab'`, or any scene given
 * `params`, opens the interactive lab with the model's `params` forwarded to it. A bad scene or bad params degrade to a message,
 * never a blank transcript.
 */
import { useEffect, useState } from 'react'
import { ShowVisualUiSchema, type ShowVisualUi } from '@shared/modes/visual'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { JsonCard } from '../session/JsonCard'
import type { ToolCardProps } from '../session/types'
import type { AnyLabParams } from '../../visuals/labParams'
import { InteractiveLab } from '../../visuals/labs/InteractiveLab'
import { opensLab } from './scene-params'
import { fetchVisualManifest, type VisualAsset, type VisualManifest } from '../../visuals/types'
import { VisualResourceCard } from '../../visuals/VisualResourceCard'

let manifestPromise: Promise<VisualManifest> | null = null
function loadManifest(): Promise<VisualManifest> {
  manifestPromise ??= fetchVisualManifest().catch((e: unknown) => {
    manifestPromise = null // let the next card retry
    throw e
  })
  return manifestPromise
}

function findAsset(m: VisualManifest, ui: ShowVisualUi): VisualAsset | undefined {
  return m.assets.find((a) => (ui.kind === 'asset' ? a.id === ui.sceneId : a.interactiveLab === ui.sceneId))
}

const Notice = ({ children }: { children: string }) => (
  <div className="rounded-lg border border-border bg-background p-3 text-sm text-muted-foreground">{children}</div>
)

export function VisualCard(props: ToolCardProps) {
  const parsed = ShowVisualUiSchema.safeParse(props.ui)
  if (!parsed.success) return <JsonCard name={props.name} ui={props.ui} state={props.state} />
  return <SceneView ui={parsed.data} />
}

export function SceneView({ ui }: { ui: ShowVisualUi }) {
  const [manifest, setManifest] = useState<VisualManifest | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    loadManifest().then(
      (m) => alive && setManifest(m),
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
    }
  }, [])

  if (failed) return <Notice>{`Could not load the visual "${ui.title}".`}</Notice>
  if (!manifest) return <Notice>{`Loading "${ui.title}"…`}</Notice>
  const asset = findAsset(manifest, ui)
  if (!asset) return <Notice>{`Visual "${ui.title}" is not in the catalog.`}</Notice>

  const labParams = ui.params && Object.keys(ui.params).length > 0 ? (ui.params as AnyLabParams) : undefined
  return (
    <ErrorBoundary fallback={<Notice>{`The visual "${ui.title}" could not be drawn.`}</Notice>}>
      {labParams ? (
        <div className="space-y-2 rounded-xl border border-blue/30 bg-card p-4">
          <p className="text-xs font-semibold text-info-foreground">{ui.title}</p>
          <InteractiveLab labId={asset.interactiveLab} initialParams={labParams} />
        </div>
      ) : (
        <VisualResourceCard
          asset={asset}
          initialChapterId={ui.focusStep}
          initialMode={opensLab(ui) ? 'interactive' : 'video'}
        />
      )}
    </ErrorBoundary>
  )
}
