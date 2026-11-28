/**
 * Drop-in embeddable Visual Resource Card for any student session UI
 * (Socratic follow-up, Practice exercise hint, or Agent Harness visual action).
 */
import { useState } from 'react'
import type { VisualMode } from './cookbook'
import { InteractiveLab } from './labs/InteractiveLab'
import { toInteractiveLabConfig, type VisualTemplateCall } from './templates'
import { formatSec, type VisualAsset } from './types'
import { VideoStage } from './VideoStage'

export interface VisualResourceCardProps {
  asset: VisualAsset
  initialChapterId?: string
  initialMode?: VisualMode
  /** Optional validated agent template call used to seed the Interactive Lab with custom values. */
  templateCall?: VisualTemplateCall
  coachingPrompt?: string
  rationale?: string
}

export function VisualResourceCard({
  asset,
  initialChapterId,
  initialMode = 'video',
  templateCall,
  coachingPrompt,
  rationale,
}: VisualResourceCardProps) {
  const [mode, setMode] = useState<'video' | 'interactive'>(initialMode === 'interactive' ? 'interactive' : 'video')
  const chapter = asset.chapters.find((c) => c.id === initialChapterId) ?? asset.chapters[0]
  const startSec = chapter?.startSec ?? 0
  const labConfig = templateCall ? toInteractiveLabConfig(templateCall) : null

  return (
    <div className="space-y-3 rounded-xl border border-sky-200 bg-white p-4 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono font-semibold text-white">
              {asset.courseCode}
            </span>
            <span className="font-semibold text-sky-700">{asset.shortTitle}</span>
            {chapter && (
              <span className="font-mono text-slate-400">
                · cued to {chapter.title} ({formatSec(startSec)})
              </span>
            )}
          </div>
          {rationale && <p className="mt-1 text-xs text-slate-600">{rationale}</p>}
        </div>

        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setMode('video')}
            className={`rounded px-2.5 py-1 font-medium ${mode === 'video' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
          >
            Clip
          </button>
          <button
            type="button"
            onClick={() => setMode('interactive')}
            className={`rounded px-2.5 py-1 font-medium ${mode === 'interactive' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
          >
            Interactive Lab
          </button>
        </div>
      </div>

      {coachingPrompt && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
          <span className="font-semibold">Try this:</span> {coachingPrompt}
        </div>
      )}

      {mode === 'video' ? (
        <VideoStage key={`${asset.id}-${startSec}`} asset={asset} initialStartSec={startSec} />
      ) : (
        <InteractiveLab
          labId={labConfig?.labId ?? asset.interactiveLab}
          initialParams={labConfig?.initialParams}
        />
      )}
    </div>
  )
}
