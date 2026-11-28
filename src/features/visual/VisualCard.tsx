/**
 * show_visual: renders the scene named by `ShowVisualUi` (shared/modes/visual.ts) with the Visual Hub's own
 * `VisualResourceCard` (src/visuals/). `kind: 'asset'` opens the clip cued to `focusStep`; `kind: 'lab'`, or any
 * scene given `params`, opens on the interactive lab tab with `initialLabParams` forwarded, while keeping the
 * Animation/Interactive Lab toggle, chapter navigation, and compact Linear-style chat chrome. A bad scene or bad
 * params degrade to a message, never a blank transcript.
 */
import { useEffect, useState } from 'react'
import { ShowVisualUiSchema, type ShowVisualUi } from '@shared/modes/visual'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { JsonCard } from '../session/JsonCard'
import type { ToolCardProps } from '../session/types'
import type { AnyLabParams } from '../../visuals/labParams'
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
  <div className="rounded-xl border border-[#E6E7EA] bg-[#FBFBFC] px-3.5 py-2.5 text-xs text-[#62666D]">{children}</div>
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
      <VisualResourceCard
        asset={asset}
        initialChapterId={ui.focusStep}
        initialMode={opensLab(ui) ? 'interactive' : 'video'}
        initialLabParams={labParams}
        compact
      />
    </ErrorBoundary>
  )
}
