/**
 * show_visual: renders the interactive lab named by `ShowVisualUi` (shared/modes/visual.ts) inside Vitruvian's
 * Linear-style card chrome (Section E: always interactive lab in tutor chat, never a passive `<video>`).
 * Both `kind: 'asset'` and `kind: 'lab'` map directly to the asset's interactive lab with `ui.params` forwarded,
 * and `focusStep` renders a compact "Look for" cue banner with clickable focus steps above the obsidian math stage.
 */
import { useEffect, useState } from 'react'
import { ShowVisualUiSchema, type ShowVisualUi } from '@shared/modes/visual'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { Eye } from 'lucide-react'
import { Markdown } from '../../components/Markdown'
import { formulaToMarkdown } from './formula'
import { Button } from '../../components/ui/button'
import { Card } from '../../components/ui/card'
import { Tag } from '../../components/ui/chip'
import { cn } from '../../lib/utils'
import { JsonCard } from '../session/JsonCard'
import type { ToolCardProps } from '../session/types'
import type { AnyLabParams } from '../../visuals/labParams'
import { InteractiveLab } from '../../visuals/labs/InteractiveLab'
import { fetchVisualManifest, type VisualAsset, type VisualManifest } from '../../visuals/types'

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
  <Card className="px-3 py-2.5 text-muted-foreground text-sm" role="status">
    {children}
  </Card>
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
      <InteractiveVisualCard asset={asset} initialFocusStep={ui.focusStep} labParams={labParams} />
    </ErrorBoundary>
  )
}

/** Pure synchronous card body (also directly unit-testable for lab-only / zero-`<video>` enforcement). */
export function InteractiveVisualCard({
  asset,
  initialFocusStep,
  labParams,
}: {
  asset: VisualAsset
  initialFocusStep?: string
  labParams?: AnyLabParams
}) {
  const initialChapter =
    (initialFocusStep ? asset.chapters.find((c) => c.id === initialFocusStep) : undefined) ?? asset.chapters[0]
  const [activeStepId, setActiveStepId] = useState<string | undefined>(initialChapter?.id)
  const activeStep = asset.chapters.find((c) => c.id === activeStepId) ?? initialChapter

  return (
    <Card className="gap-3 p-3" data-viz-card={asset.id} data-viz-mode="interactive">
      {/* Header: course tag, scene title, key formula */}
      <header className="min-w-0 space-y-1 px-0.5">
        <div className="flex min-w-0 items-center gap-2">
          <Tag className="font-mono">{asset.courseCode}</Tag>
          <h3 className="min-w-0 truncate font-semibold text-foreground text-sm">{asset.title}</h3>
        </div>
        <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
          <span className="shrink-0">Interactive lab</span>
          <span aria-hidden className="shrink-0 text-text-quaternary">
            ·
          </span>
          <StepFormula formula={asset.keyFormula} slot="key" singleLine className="min-w-0 text-text-secondary" />
        </div>
      </header>

      {/* Focus step selector (button group with aria-pressed) and "Look for" cue */}
      {asset.chapters.length > 0 && activeStep && (
        <div className="space-y-2 rounded-lg bg-card p-2 surface-ring">
          <div className="flex flex-wrap items-center gap-0.5" role="group" aria-label="Focus steps">
            {asset.chapters.map((ch, idx) => {
              const selected = ch.id === activeStep.id
              return (
                <Button
                  key={ch.id}
                  variant="ghost"
                  size="xs"
                  aria-pressed={selected}
                  data-viz-focus-step={ch.id}
                  onClick={() => setActiveStepId(ch.id)}
                  className={cn(selected && 'bg-selected text-foreground surface-ring hover:bg-selected')}
                >
                  <span className={cn('font-mono tabular-nums', selected ? 'text-muted-foreground' : 'text-text-quaternary')}>
                    {idx + 1}
                  </span>
                  {ch.title}
                </Button>
              )
            })}
          </div>
          <div className="flex gap-2 px-1 text-sm text-text-secondary leading-relaxed">
            <Eye aria-hidden className="mt-[3px] size-3.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <span className="font-medium text-foreground">Look for:</span> {activeStep.note}
              {activeStep.formula ? <StepFormula formula={activeStep.formula} slot="step" /> : null}
            </div>
          </div>
        </div>
      )}

      {/* Always-dark obsidian interactive math stage */}
      <InteractiveLab labId={asset.interactiveLab} initialParams={labParams} />
    </Card>
  )
}

/** A focus step's (or the header's key) formula: TeX-shaped ones through KaTeX, Unicode ones as plain text (never raw TeX source). */
function StepFormula({
  formula,
  slot = 'step',
  singleLine = false,
  className = 'ml-1.5 text-muted-foreground',
}: {
  formula: string
  slot?: 'key' | 'step'
  singleLine?: boolean
  className?: string
}) {
  const md = formulaToMarkdown(formula)
  if (md === null) {
    return (
      <span data-step-formula data-formula-slot={slot} className={cn(singleLine && 'truncate', className)}>
        {formula}
      </span>
    )
  }
  return (
    <div
      data-step-formula
      data-formula-slot={slot}
      className={cn(
        'inline-block max-w-full overflow-x-auto align-middle',
        singleLine && 'whitespace-nowrap',
        className,
      )}
    >
      <Markdown keepInlineMath className="inline-block space-y-0 [&_p]:inline">{md}</Markdown>
    </div>
  )
}
