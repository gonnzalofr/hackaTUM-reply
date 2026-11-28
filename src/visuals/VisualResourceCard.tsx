/**
 * Drop-in embeddable Visual Resource Card for any student session UI
 * (Visual tutor mode chat card, Socratic follow-up, or Practice exercise hint).
 * Uses Linear-style minimal card chrome (branding #29 palette) wrapping an
 * always-dark obsidian math stage (#08090A).
 */
import { useState } from 'react'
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
  initialMode = 'video',
  initialLabParams,
  templateCall,
  coachingPrompt,
  rationale,
  compact = false,
}: VisualResourceCardProps) {
  const [mode, setMode] = useState<'video' | 'interactive'>(initialMode === 'interactive' ? 'interactive' : 'video')
  const chapter = asset.chapters.find((c) => c.id === initialChapterId) ?? asset.chapters[0]
  const startSec = chapter?.startSec ?? 0
  const labConfig = templateCall ? toInteractiveLabConfig(templateCall) : null
  const resolvedLabParams = initialLabParams ?? labConfig?.initialParams

  return (
    <div
      className={`space-y-2.5 rounded-xl border border-[#E6E7EA] bg-[#FBFBFC] shadow-2xs ${compact ? 'p-3' : 'p-4'}`}
      data-viz-card={asset.id}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded bg-[#08090A] px-1.5 py-0.5 font-mono font-semibold text-[#F7F8F8]">
              {asset.courseCode}
            </span>
            <span className="font-semibold leading-snug text-[#0F1011]">{asset.title}</span>
          </div>
          {chapter && mode === 'video' && (
            <p className="mt-0.5 font-mono text-[11px] text-[#62666D]">
              Step: <span className="text-[#5E6AD2]">{chapter.title}</span> ({formatSec(startSec)}) · {asset.keyFormula}
            </p>
          )}
          {mode === 'interactive' && (
            <p className="mt-0.5 font-mono text-[11px] text-[#62666D]">
              Interactive lab · <span className="text-[#5E6AD2]">{asset.keyFormula}</span>
            </p>
          )}
          {rationale && <p className="mt-1 text-xs text-[#62666D]">{rationale}</p>}
        </div>

        <div className="inline-flex shrink-0 rounded-lg border border-[#E6E7EA] bg-white p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setMode('video')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              mode === 'video' ? 'bg-[#5E6AD2] text-white' : 'text-[#62666D] hover:text-[#0F1011]'
            }`}
          >
            Animation
          </button>
          <button
            type="button"
            onClick={() => setMode('interactive')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              mode === 'interactive' ? 'bg-[#5E6AD2] text-white' : 'text-[#62666D] hover:text-[#0F1011]'
            }`}
          >
            Interactive Lab
          </button>
        </div>
      </div>

      {coachingPrompt && (
        <div className="rounded-lg border border-[#5E6AD2]/25 bg-[#5E6AD2]/5 px-3 py-2 text-xs text-[#0F1011]">
          <span className="font-semibold text-[#5E6AD2]">Try this:</span> {coachingPrompt}
        </div>
      )}

      {mode === 'video' ? (
        <VideoStage key={`${asset.id}-${startSec}`} asset={asset} initialStartSec={startSec} compact={compact} />
      ) : (
        <InteractiveLab
          labId={labConfig?.labId ?? asset.interactiveLab}
          initialParams={resolvedLabParams}
        />
      )}
    </div>
  )
}
