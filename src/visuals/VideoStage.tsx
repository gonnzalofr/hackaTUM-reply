/** Synchronized Manim Community video player with clickable chapter steps. */
import { useRef, useState } from 'react'
import { formatSec, type VisualAsset } from './types'

const SPEEDS = [0.75, 1, 1.25] as const

export function VideoStage({
  asset,
  initialStartSec = 0,
  autoPlay = false,
}: {
  asset: VisualAsset
  initialStartSec?: number
  autoPlay?: boolean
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
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#04060A] shadow-sm">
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
            className="aspect-video w-full bg-[#04060A] object-contain"
          />
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-2 p-6 text-center text-slate-300">
            <p className="text-sm font-medium text-white">Manim clip not rendered yet</p>
            <p className="max-w-md text-xs text-slate-400">
              Run <code className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-300">./visuals/render.sh {asset.id}</code> to generate the MP4 and poster frame.
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-[#0F172A] px-3.5 py-2 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <span className="rounded bg-sky-500/15 px-2 py-0.5 font-medium text-sky-300 ring-1 ring-sky-500/30">
              {asset.renderType}
            </span>
            <span className="font-mono text-slate-400">
              {formatSec(currentTime)} / {formatSec(asset.durationSec)}
            </span>
            {asset.sizeKb > 0 && <span className="text-slate-500">· {asset.sizeKb} KB</span>}
          </div>
          <div className="flex items-center gap-1">
            <span className="mr-1 text-slate-500">Speed</span>
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => changeSpeed(s)}
                className={`rounded px-2 py-0.5 font-mono transition ${
                  speed === s
                    ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Synchronized 3-step chapter timeline */}
      <div className="grid gap-2 sm:grid-cols-3">
        {asset.chapters.map((ch, idx) => {
          const active = idx === activeChapterIdx
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => jumpTo(ch.startSec)}
              className={`group rounded-lg border p-3 text-left transition ${
                active
                  ? 'border-sky-500/70 bg-sky-50/70 ring-1 ring-sky-500/30'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[11px] font-semibold uppercase tracking-wide ${active ? 'text-sky-700' : 'text-slate-500'}`}>
                  Step {idx + 1}
                </span>
                <span className="font-mono text-[11px] text-slate-400">{formatSec(ch.startSec)}</span>
              </div>
              <p className="mt-1 text-xs font-semibold text-slate-900">{ch.title}</p>
              <p className="mt-1 font-mono text-[11px] text-indigo-700">{ch.formula}</p>
            </button>
          )
        })}
      </div>

      {activeChapter && (
        <div className="rounded-lg border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 text-xs text-slate-700">
          <span className="font-semibold text-slate-900">Step insight:</span> {activeChapter.note}
        </div>
      )}
    </div>
  )
}
