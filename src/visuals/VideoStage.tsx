/** Synchronized Manim Community video player with clickable chapter steps. */
import { useRef, useState } from 'react'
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
    <div className="space-y-2.5" data-viz-stage={asset.id}>
      <div className="relative overflow-hidden rounded-xl border border-[#1C1D21] bg-[#08090A] shadow-sm">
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
          <div className="flex aspect-video flex-col items-center justify-center gap-2 p-6 text-center text-[#F7F8F8]">
            <p className="text-sm font-medium text-[#F7F8F8]">Manim clip not rendered yet</p>
            <p className="max-w-md text-xs text-[#8A8F98]">
              Run <code className="rounded bg-[#1C1D21] px-1.5 py-0.5 text-[#828FFF]">./visuals/render.sh {asset.id}</code> to generate the MP4 and poster frame.
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1C1D21] bg-[#0E1015] px-3 py-1.5 text-xs text-[#8A8F98]">
          <div className="flex items-center gap-2">
            <span className="rounded bg-[#5E6AD2]/15 px-2 py-0.5 font-medium text-[#828FFF] ring-1 ring-[#828FFF]/30">
              {asset.renderType}
            </span>
            <span className="font-mono text-[#8A8F98]">
              {formatSec(currentTime)} / {formatSec(asset.durationSec)}
            </span>
            {!compact && asset.sizeKb > 0 && <span className="text-[#62666D]">· {asset.sizeKb} KB</span>}
          </div>
          <div className="flex items-center gap-1">
            <span className="mr-1 text-[#62666D]">Speed</span>
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => changeSpeed(s)}
                className={`rounded px-1.5 py-0.5 font-mono transition ${
                  speed === s
                    ? 'bg-[#5E6AD2]/25 text-[#F7F8F8] ring-1 ring-[#828FFF]/45'
                    : 'text-[#8A8F98] hover:bg-[#1C1D21] hover:text-[#F7F8F8]'
                }`}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Synchronized chapter step navigation */}
      <div className={`grid gap-2 ${compact ? 'grid-cols-1 sm:grid-cols-3' : 'sm:grid-cols-3'}`}>
        {asset.chapters.map((ch, idx) => {
          const active = idx === activeChapterIdx
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => jumpTo(ch.startSec)}
              data-viz-chapter={ch.id}
              className={`group rounded-lg border text-left transition ${compact ? 'p-2' : 'p-3'} ${
                active
                  ? 'border-primary bg-primary/10 ring-1 ring-primary/25'
                  : 'border-border bg-background hover:border-line-strong hover:bg-accent'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[10px] font-semibold uppercase tracking-wide ${active ? 'text-link' : 'text-muted-foreground'}`}>
                  Step {idx + 1}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">{formatSec(ch.startSec)}</span>
              </div>
              <p className="mt-0.5 text-xs font-semibold text-foreground">{ch.title}</p>
              {!compact && <p className="mt-1 font-mono text-[11px] text-link">{ch.formula}</p>}
            </button>
          )
        })}
      </div>

      {activeChapter && (
        <div className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Step insight:</span> {activeChapter.note}
        </div>
      )}
    </div>
  )
}
