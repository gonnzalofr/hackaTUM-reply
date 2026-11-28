/** Synchronized Manim Community video player with clickable chapter steps. */
import { useId, useRef, useState } from 'react'
import { Tag } from '../components/ui/chip'
import { Segmented } from '../components/ui/segmented'
import { cn } from '../lib/utils'
import { formatSec, type VisualAsset } from './types'

const SPEEDS = [0.75, 1, 1.25] as const

export function VideoStage({
  asset,
  initialStartSec = 0,
  autoPlay = false,
  compact = false,
}: {
  asset: VisualAsset
  initialStartSec?: number
  autoPlay?: boolean
  compact?: boolean
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const speedLayoutId = useId()
  const [currentTime, setCurrentTime] = useState(initialStartSec)
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1)
  const [videoError, setVideoError] = useState(false)

  const activeChapterIdx = asset.chapters.reduce(
    (best, ch, idx) => (currentTime >= ch.startSec - 0.15 ? idx : best),
    0,
  )
  const activeChapter = asset.chapters[activeChapterIdx]

  function jumpTo(startSec: number) {
    const v = videoRef.current
    if (!v) return
    v.currentTime = startSec
    setCurrentTime(startSec)
    void v.play().catch(() => {
      /* autoplay may require gesture */
    })
  }

  function changeSpeed(next: (typeof SPEEDS)[number]) {
    setSpeed(next)
    if (videoRef.current) videoRef.current.playbackRate = next
  }

  return (
    <div className="space-y-2" data-viz-stage={asset.id}>
      {/* Obsidian stage: scoped `dark` so the primitives inside keep dark tokens in both themes (E24). */}
      <div className="dark overflow-hidden rounded-xl border border-[#1C1D21] bg-[#08090A] text-foreground">
        {!videoError && asset.ready ? (
          <video
            ref={videoRef}
            src={asset.videoUrl}
            poster={asset.posterUrl}
            controls
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = speed
              if (initialStartSec > 0) {
                e.currentTarget.currentTime = initialStartSec
              }
              if (autoPlay) {
                void e.currentTarget.play().catch(() => {
                  /* autoplay may require gesture */
                })
              }
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onError={() => setVideoError(true)}
            className="aspect-video w-full bg-[#08090A] object-contain"
          />
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-1.5 p-6 text-center">
            <p className="font-medium text-foreground text-sm">Manim clip not rendered yet</p>
            <p className="max-w-md text-muted-foreground text-xs">
              Run <code className="rounded-sm bg-surface-3 px-1.5 py-0.5 font-mono text-text-secondary">./visuals/render.sh {asset.id}</code> to
              generate the MP4 and poster frame.
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-[#1C1D21] border-t px-2.5 py-1.5 text-muted-foreground text-xs">
          <div className="flex items-center gap-2">
            <Tag>{asset.renderType}</Tag>
            <span className="font-mono tabular-nums">
              {formatSec(currentTime)} / {formatSec(asset.durationSec)}
            </span>
            {!compact && asset.sizeKb > 0 && <span className="text-text-quaternary">· {asset.sizeKb} KB</span>}
          </div>
          <Segmented
            aria-label="Playback speed"
            layoutId={`speed-${speedLayoutId}`}
            size="xs"
            value={String(speed)}
            onValueChange={(v) => {
              const next = SPEEDS.find((s) => String(s) === v)
              if (next) changeSpeed(next)
            }}
            items={SPEEDS.map((s) => ({ value: String(s), label: <span className="font-mono">{s}×</span> }))}
          />
        </div>
      </div>

      {/* Synchronized chapter step navigation */}
      <div className={cn('grid gap-1.5', compact ? 'grid-cols-1 sm:grid-cols-3' : 'sm:grid-cols-3')}>
        {asset.chapters.map((ch, idx) => {
          const active = idx === activeChapterIdx
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => jumpTo(ch.startSec)}
              data-viz-chapter={ch.id}
              aria-current={active ? 'step' : undefined}
              className={cn(
                'rounded-lg text-left outline-none transition-colors duration-100 focus-visible:ring-2 focus-visible:ring-ring',
                compact ? 'px-2.5 py-2' : 'px-3 py-2.5',
                active
                  ? 'bg-selected shadow-[inset_0_0_0_1px_var(--hairline-strong)]'
                  : 'bg-surface-2 surface-ring hover:bg-surface-3 hover:duration-0',
              )}
            >
              <span className="flex items-center justify-between gap-2 font-mono text-xs">
                <span className={active ? 'text-text-secondary' : 'text-muted-foreground'}>{String(idx + 1).padStart(2, '0')}</span>
                <span className="text-muted-foreground tabular-nums">{formatSec(ch.startSec)}</span>
              </span>
              <span className="mt-1 block font-medium text-foreground text-sm">{ch.title}</span>
              {!compact && <span className="mt-0.5 block truncate font-mono text-muted-foreground text-xs">{ch.formula}</span>}
            </button>
          )
        })}
      </div>

      {activeChapter && (
        <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-text-secondary surface-ring">
          <span className="font-medium text-foreground">Step insight:</span> {activeChapter.note}
        </p>
      )}
    </div>
  )
}
