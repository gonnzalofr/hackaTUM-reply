/**
 * Pre-Lecture Visual + Interactive Studio.
 * Displays the professor's prerequisite skeleton (TU/e 2WBB0 Q1 + 5EZA0 Q2),
 * pairs each pre-rendered Manim Community animation (3Blue1Brown-inspired style)
 * with a real-time interactive lab, and tracks student pre-lecture readiness in localStorage.
 */
import { useEffect, useState } from 'react'
import type { VisualMode } from './cookbook'
import { InteractiveLab } from './labs/InteractiveLab'
import { fetchVisualManifest, type VisualAsset, type VisualManifest, type VisualTrackId } from './types'
import { VideoStage } from './VideoStage'

const STORAGE_KEY = 'vitruvian:visuals:ready:v1'
const LEGACY_STORAGE_KEYS = ['socrates.visuals.ready.v1', 'vitruvian.visuals.ready.v1']

const TRACK_ORDER: { id: VisualTrackId; badge: string; label: string }[] = [
  { id: 'precalc', badge: '2WBB0 · Q1 Prep', label: 'Pre-Calculus' },
  { id: 'calculus', badge: '2WBB0 · Q1 Core', label: 'Calculus & 3D' },
  { id: 'linalg', badge: '5EZA0 · Q2 Math 1', label: 'Linear Algebra' },
]

function loadCompleted(): string[] {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      LEGACY_STORAGE_KEYS.map((k) => localStorage.getItem(k)).find((v) => v !== null)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function VisualHub({ onSwitchToSocratic }: { onSwitchToSocratic?: () => void }) {
  const [manifest, setManifest] = useState<VisualManifest | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [stageView, setStageView] = useState<VisualMode>('video')
  const [completed, setCompleted] = useState<string[]>(() => loadCompleted())
  const [showHint, setShowHint] = useState(false)
  const [showTakeaway, setShowTakeaway] = useState(false)

  useEffect(() => {
    let alive = true
    fetchVisualManifest()
      .then((m) => {
        if (!alive) return
        setManifest(m)
        setSelectedId((prev) => prev ?? m.assets[0]?.id ?? null)
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : 'Failed to load visual catalog.')
      })
    return () => {
      alive = false
    }
  }, [])

  function selectAsset(id: string) {
    setSelectedId(id)
    setShowHint(false)
    setShowTakeaway(false)
  }

  function toggleCompleted(id: string) {
    setCompleted((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        /* ignore storage quota errors */
      }
      return next
    })
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900">
        {error}
      </div>
    )
  }

  if (!manifest) {
    return <p className="text-sm text-slate-500">Loading pre-lecture visual studio…</p>
  }

  const assets = manifest.assets
  const asset: VisualAsset | undefined = assets.find((a) => a.id === selectedId) ?? assets[0]
  const doneCount = assets.filter((a) => completed.includes(a.id)).length
  const pct = assets.length > 0 ? Math.round((doneCount / assets.length) * 100) : 0

  return (
    <div className="grid gap-6 lg:grid-cols-[18.5rem_1fr]">
      {/* Left rail: Professor's Pre-Lecture Prerequisite Skeleton */}
      <aside className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-700">
            Lecturer Skeleton
          </p>
          <h2 className="mt-1 text-sm font-bold text-slate-900">{manifest.courseSkeleton.title}</h2>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
            <span>Pre-lecture readiness</span>
            <span className="font-mono font-semibold text-slate-900">
              {doneCount}/{assets.length} ({pct}%)
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <nav className="space-y-4" aria-label="Pre-lecture visual modules">
          {TRACK_ORDER.map((track) => {
            const group = assets.filter((a) => a.trackId === track.id)
            if (group.length === 0) return null
            return (
              <div key={track.id} className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-slate-800">{track.label}</span>
                  <span className="font-mono text-[10px] text-slate-400">{track.badge}</span>
                </div>
                <ul className="space-y-1">
                  {group.map((item) => {
                    const active = item.id === asset?.id
                    const isDone = completed.includes(item.id)
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => selectAsset(item.id)}
                          className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition ${
                            active
                              ? 'border-sky-500 bg-sky-50/70 shadow-2xs'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                              isDone
                                ? 'bg-emerald-500 text-white'
                                : active
                                  ? 'border border-sky-500 text-sky-700'
                                  : 'border border-slate-300 text-slate-400'
                            }`}
                          >
                            {isDone ? '✓' : '·'}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold text-slate-900">{item.shortTitle}</span>
                            <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                              <span>{item.renderType}</span>
                              <span>·</span>
                              <span className="font-mono">{Math.round(item.durationSec)}s</span>
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </nav>
      </aside>

      {/* Main stage */}
      {asset && (
        <section className="min-w-0 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono font-semibold text-white">
                    {asset.courseCode}
                  </span>
                  <span className="font-medium text-sky-700">{asset.term}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600">{asset.lectureTarget}</span>
                </div>
                <h2 className="mt-1.5 text-lg font-bold text-slate-900">{asset.title}</h2>
                <p className="mt-1 text-sm text-slate-600">{asset.summary}</p>
              </div>
              <div className="rounded-lg border border-indigo-100 bg-indigo-50/70 px-3 py-1.5 font-mono text-xs font-semibold text-indigo-800">
                {asset.keyFormula}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <p className="text-xs text-slate-500">
                <span className="font-semibold text-slate-700">Lecturer goal:</span> {asset.professorGoal}
              </p>
              {asset.prerequisites.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-slate-400">Builds on:</span>
                  {asset.prerequisites.map((preId) => {
                    const pre = assets.find((a) => a.id === preId)
                    if (!pre) return null
                    return (
                      <button
                        key={preId}
                        type="button"
                        onClick={() => selectAsset(preId)}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-sky-400 hover:text-sky-700"
                      >
                        {pre.shortTitle}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Mode selector: Manim Clip / Interactive Lab / Side-by-Side */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs">
              {(
                [
                  ['video', 'Manim Animation'],
                  ['interactive', 'Interactive Lab'],
                  ['split', 'Side-by-Side'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setStageView(mode)}
                  className={`rounded-md px-3 py-1.5 font-medium transition ${
                    stageView === mode ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => toggleCompleted(asset.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                completed.includes(asset.id)
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border border-slate-300 bg-white text-slate-700 hover:border-emerald-500 hover:text-emerald-700'
              }`}
            >
              {completed.includes(asset.id) ? '✓ Ready for lecture' : 'Mark concept ready'}
            </button>
          </div>

          {/* Hybrid Stage */}
          {stageView === 'video' && <VideoStage key={asset.id} asset={asset} />}
          {stageView === 'interactive' && <InteractiveLab labId={asset.interactiveLab} />}
          {stageView === 'split' && (
            <div className="grid gap-4 xl:grid-cols-2">
              <VideoStage key={asset.id} asset={asset} />
              <InteractiveLab labId={asset.interactiveLab} />
            </div>
          )}

          {/* Pre-Lecture Conceptual Checkpoint (bridges Visual -> Socratic agent) */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                Pre-Lecture Sanity Check
              </span>
              {onSwitchToSocratic && (
                <button
                  type="button"
                  onClick={onSwitchToSocratic}
                  className="text-xs font-semibold text-indigo-700 underline hover:text-indigo-900"
                >
                  Continue with Socratic check (Kai) →
                </button>
              )}
            </div>
            <p className="mt-1.5 text-sm font-medium text-slate-900">{asset.quickCheck.prompt}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="rounded-md border border-indigo-200 bg-white px-3 py-1 text-xs font-medium text-indigo-800 hover:bg-indigo-50"
              >
                {showHint ? 'Hide hint' : 'Need a hint?'}
              </button>
              <button
                type="button"
                onClick={() => setShowTakeaway((v) => !v)}
                className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                {showTakeaway ? 'Hide intuition' : 'Check intuition'}
              </button>
            </div>
            {showHint && (
              <p className="mt-2.5 rounded-lg bg-white/90 px-3 py-2 text-xs text-slate-700 ring-1 ring-indigo-100">
                <span className="font-semibold text-indigo-800">Hint:</span> {asset.quickCheck.hint}
              </p>
            )}
            {showTakeaway && (
              <p className="mt-2.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-950 ring-1 ring-emerald-200">
                <span className="font-semibold text-emerald-800">Key takeaway:</span> {asset.quickCheck.takeaway}
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
