/**
 * Drop-in embeddable Visual Resource Card for standalone previews / Visual Hub.
 * Uses Vitruvian's Linear semantic tokens (src/index.css) framing an always-dark
 * obsidian math stage (#08090A), defaulting to the Interactive Lab (Section E).
 */
import { Clapperboard, Lightbulb, SlidersHorizontal } from 'lucide-react'
import { useId, useState } from 'react'
import { Card } from '../components/ui/card'
import { Tag } from '../components/ui/chip'
import { Segmented } from '../components/ui/segmented'
import { cn } from '../lib/utils'
import type { VisualMode } from './cookbook'
import type { AnyLabParams } from './labParams'
import { InteractiveLab } from './labs/InteractiveLab'
import { toInteractiveLabConfig, type VisualTemplateCall } from './templates'
import { formatSec, type VisualAsset } from './types'
import { VideoStage } from './VideoStage'

export interface VisualResourceCardProps {
  asset: VisualAsset
  initialChapterId?: string
  initialMode?: VisualMode
  /** Direct interactive lab parameter overrides (e.g. from `show_visual.params`). */
  initialLabParams?: AnyLabParams
  /** Optional validated agent template call used to seed the Interactive Lab with custom values. */
  templateCall?: VisualTemplateCall
  coachingPrompt?: string
  rationale?: string
  /** Compact layout tuned for embedding inside a narrow chat column. */
  compact?: boolean
}

export function VisualResourceCard({
  asset,
  initialChapterId,
  initialMode = 'interactive',
  initialLabParams,
  templateCall,
  coachingPrompt,
  rationale,
  compact = false,
}: VisualResourceCardProps) {
  const layoutId = useId()
  const [mode, setMode] = useState<'video' | 'interactive'>(initialMode === 'video' ? 'video' : 'interactive')
  const chapter = asset.chapters.find((c) => c.id === initialChapterId) ?? asset.chapters[0]
  const startSec = chapter?.startSec ?? 0
  const labConfig = templateCall ? toInteractiveLabConfig(templateCall) : null
  const resolvedLabParams = initialLabParams ?? labConfig?.initialParams

  return (
    <Card className={cn('gap-3', compact ? 'p-3' : 'p-4')} data-viz-card={asset.id}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 items-center gap-2">
            <Tag className="font-mono">{asset.courseCode}</Tag>
            <h3 className="min-w-0 truncate font-semibold text-foreground text-sm">{asset.title}</h3>
          </div>
          <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-muted-foreground text-xs">
            {mode === 'video' && chapter ? (
              <>
                <span>
                  Step <span className="text-text-secondary">{chapter.title}</span>
                </span>
                <span className="font-mono tabular-nums">{formatSec(startSec)}</span>
              </>
            ) : (
              <span>Interactive lab</span>
            )}
            <span aria-hidden className="text-text-quaternary">
              ·
            </span>
            <span className="truncate font-mono text-text-secondary">{asset.keyFormula}</span>
          </p>
          {rationale && <p className="text-sm text-text-secondary">{rationale}</p>}
        </div>

        <Segmented
          aria-label="Visual format"
          layoutId={`vrc-mode-${layoutId}`}
          size="xs"
          value={mode}
          onValueChange={(v) => setMode(v === 'video' ? 'video' : 'interactive')}
          items={[
            { value: 'interactive', label: 'Interactive lab', icon: <SlidersHorizontal aria-hidden /> },
            { value: 'video', label: 'Clip', icon: <Clapperboard aria-hidden /> },
          ]}
        />
      </header>

      {coachingPrompt && (
        <p className="flex gap-2 rounded-lg bg-card px-3 py-2 text-sm text-text-secondary surface-ring">
          <Lightbulb aria-hidden className="mt-[3px] size-3.5 shrink-0 text-muted-foreground" />
          <span>
            <span className="font-medium text-foreground">Try this:</span> {coachingPrompt}
          </span>
        </p>
      )}

      {mode === 'video' ? (
        <VideoStage key={`${asset.id}-${startSec}`} asset={asset} initialStartSec={startSec} compact={compact} />
      ) : (
        <InteractiveLab
          labId={labConfig?.labId ?? asset.interactiveLab}
          initialParams={resolvedLabParams}
        />
      )}
    </Card>
  )
}
