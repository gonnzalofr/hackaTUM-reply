/**
 * Pre-Lecture Visual + Interactive Studio (/visuals).
 * Styled with Vitruvian's Linear design system (src/index.css, dark default + light support)
 * framing an always-dark obsidian math stage (#08090A) per Section E (E24 & E26).
 * Opens directly on the Interactive Lab by default; pre-rendered Manim clips stay accessible
 * as a secondary preview tab for pitch/demo inspection.
 */
import { ArrowRight, Check, Columns2, Clapperboard, Lightbulb, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Markdown } from '../components/Markdown'
import { formulaToMarkdown } from '../features/visual/formula'
import { Button } from '../components/ui/button'
import { Card, SectionLabel } from '../components/ui/card'
import { Tag } from '../components/ui/chip'
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack, ProgressValue } from '../components/ui/progress'
import { Row } from '../components/ui/row'
import { Segmented } from '../components/ui/segmented'
import { Separator } from '../components/ui/separator'
import { StatusIcon } from '../components/ui/status-icon'
import type { VisualMode } from './cookbook'
import { InteractiveLab } from './labs/InteractiveLab'
import { fetchVisualManifest, type VisualAsset, type VisualManifest, type VisualTrackId } from './types'
import { VideoStage } from './VideoStage'

const STORAGE_KEY = 'vitruvian:visuals:ready:v1'

const TRACK_ORDER: { id: VisualTrackId; badge: string; label: string }[] = [
  { id: 'precalc', badge: 'Lec 1 · Prep', label: 'Pre-Calculus' },
  { id: 'calculus', badge: '2WBB0 · Q1 Core', label: 'Calculus & 3D' },
  { id: 'linalg', badge: '5EZA0 · Q2 Math 1', label: 'Linear Algebra' },
]

function loadCompleted(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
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
  const [stageView, setStageView] = useState<VisualMode>('interactive')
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
      <Card role="alert" className="bg-destructive/8 px-4 py-3 text-destructive-foreground text-sm dark:bg-destructive/16">
        {error}
      </Card>
    )
  }

  if (!manifest) {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        Loading pre-lecture visual studio…
      </p>
    )
  }

  const assets = manifest.assets
  const asset: VisualAsset | undefined = assets.find((a) => a.id === selectedId) ?? assets[0]
  const doneCount = assets.filter((a) => completed.includes(a.id)).length
  const pct = assets.length > 0 ? Math.round((doneCount / assets.length) * 100) : 0

  return (
    <div className="grid gap-6 lg:grid-cols-[18.5rem_1fr]">
      {/* Left rail: Professor's Pre-Lecture Prerequisite Skeleton */}
      <aside className="space-y-5">
        <Card className="gap-3 p-4">
          <div className="space-y-0.5">
            <p className="font-medium text-muted-foreground text-xs">Lecturer skeleton</p>
            <h2 className="font-semibold text-foreground text-sm">{manifest.courseSkeleton.title}</h2>
          </div>
          <Progress value={pct} className="gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <ProgressLabel className="font-normal text-muted-foreground text-xs">Pre-lecture readiness</ProgressLabel>
              <span className="font-mono text-text-secondary text-xs tabular-nums">
                {doneCount}/{assets.length}
                <ProgressValue className="sr-only" />
              </span>
            </div>
            <ProgressTrack className="h-1 bg-accent">
              <ProgressIndicator className="bg-green duration-250" />
            </ProgressTrack>
          </Progress>
        </Card>

        <nav className="space-y-4" aria-label="Pre-lecture visual modules">
          {TRACK_ORDER.map((track) => {
            const group = assets.filter((a) => a.trackId === track.id)
            if (group.length === 0) return null
            return (
              <div key={track.id} className="space-y-0.5">
                <SectionLabel className="justify-between">
                  <span>{track.label}</span>
                  <span className="font-mono font-normal text-[11px]">{track.badge}</span>
                </SectionLabel>
                <ul className="space-y-px">
                  {group.map((item) => {
                    const active = item.id === asset?.id
                    const isDone = completed.includes(item.id)
                    return (
                      <li key={item.id}>
                        <Row size="lg" selected={active} onClick={() => selectAsset(item.id)} className="h-auto gap-2.5 py-2">
                          <StatusIcon
                            state={isDone ? 'consolidated' : 'upcoming'}
                            label={isDone ? 'Ready' : 'Not ready yet'}
                          />
                          <span className="min-w-0 flex-1">
                            <span className={`block truncate ${active ? 'text-foreground' : ''}`}>{item.shortTitle}</span>
                            <span className="block font-mono font-normal text-muted-foreground text-xs">
                              {item.chapters.length} steps
                            </span>
                          </span>
                        </Row>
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
          <Card className="gap-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-muted-foreground text-xs">
                  <Tag className="font-mono">{asset.courseCode}</Tag>
                  <span className="font-medium text-text-secondary">{asset.term}</span>
                  <span aria-hidden className="text-text-quaternary">
                    ·
                  </span>
                  <span>{asset.lectureTarget}</span>
                </div>
                <h2 className="font-semibold text-foreground text-xl">{asset.title}</h2>
                <p className="max-w-[68ch] text-base text-text-secondary">{asset.summary}</p>
              </div>
              <KeyFormula formula={asset.keyFormula} />
            </div>

            <Separator />

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p className="text-muted-foreground text-sm">
                <span className="font-medium text-text-secondary">Lecturer goal:</span> {asset.professorGoal}
              </p>
              {asset.prerequisites.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="mr-1 text-muted-foreground text-xs">Builds on</span>
                  {asset.prerequisites.map((preId) => {
                    const pre = assets.find((a) => a.id === preId)
                    if (!pre) return null
                    return (
                      <Button key={preId} variant="secondary" size="xs" shape="pill" onClick={() => selectAsset(preId)}>
                        {pre.shortTitle}
                      </Button>
                    )
                  })}
                </div>
              )}
            </div>
          </Card>

          {/* Mode selector: Interactive Lab (default) / Manim Clip / Side-by-Side */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented
              aria-label="Stage view"
              layoutId="visual-hub-stage-view"
              value={stageView}
              onValueChange={(v) => setStageView(v as VisualMode)}
              items={[
                { value: 'interactive', label: 'Interactive lab', icon: <SlidersHorizontal aria-hidden /> },
                { value: 'video', label: 'Manim clip', icon: <Clapperboard aria-hidden />, title: 'Pre-rendered clip (pitch)' },
                { value: 'split', label: 'Side by side', icon: <Columns2 aria-hidden /> },
              ]}
            />

            <Button
              variant={completed.includes(asset.id) ? 'ghost' : 'secondary'}
              size="sm"
              aria-pressed={completed.includes(asset.id)}
              onClick={() => toggleCompleted(asset.id)}
              className={completed.includes(asset.id) ? 'text-text-secondary' : undefined}
            >
              {completed.includes(asset.id) ? (
                <>
                  <StatusIcon state="consolidated" />
                  Ready for lecture
                </>
              ) : (
                <>
                  <Check aria-hidden />
                  Mark concept ready
                </>
              )}
            </Button>
          </div>

          {/* Stage */}
          {stageView === 'interactive' && <InteractiveLab labId={asset.interactiveLab} />}
          {stageView === 'video' && <VideoStage key={asset.id} asset={asset} />}
          {stageView === 'split' && (
            <div className="grid gap-4 xl:grid-cols-2">
              <InteractiveLab labId={asset.interactiveLab} />
              <VideoStage key={asset.id} asset={asset} />
            </div>
          )}

          {/* Pre-Lecture Conceptual Checkpoint */}
          <Card className="gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-muted-foreground text-xs">Pre-lecture sanity check</p>
              {onSwitchToSocratic && (
                <Button variant="link" size="xs" onClick={onSwitchToSocratic}>
                  Continue in Socratic mode
                  <ArrowRight aria-hidden />
                </Button>
              )}
            </div>
            <p className="font-medium text-base text-foreground">{asset.quickCheck.prompt}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" aria-expanded={showHint} onClick={() => setShowHint((v) => !v)}>
                <Lightbulb aria-hidden />
                {showHint ? 'Hide hint' : 'Need a hint?'}
              </Button>
              <Button variant="secondary" size="sm" aria-expanded={showTakeaway} onClick={() => setShowTakeaway((v) => !v)}>
                {showTakeaway ? 'Hide intuition' : 'Check intuition'}
              </Button>
            </div>
            {showHint && (
              <p className="rounded-lg bg-card px-3 py-2 text-sm text-text-secondary surface-ring">
                <span className="font-medium text-foreground">Hint:</span> {asset.quickCheck.hint}
              </p>
            )}
            {showTakeaway && (
              <p className="flex gap-2 rounded-lg bg-card px-3 py-2 text-sm text-text-secondary surface-ring">
                <StatusIcon state="consolidated" className="mt-[3px]" />
                <span>
                  <span className="font-medium text-success-foreground">Key takeaway:</span> {asset.quickCheck.takeaway}
                </span>
              </p>
            )}
          </Card>
        </section>
      )}
    </div>
  )
}

/** The key formula as typeset math (same path as VisualCard); raw text only when it cannot be converted. */
function KeyFormula({ formula }: { formula: string }) {
  const md = formulaToMarkdown(formula)
  const box = 'shrink-0 max-w-full overflow-x-auto rounded-md bg-card px-2.5 py-1 text-sm text-text-secondary surface-ring'
  if (md === null) return <span className={box}>{formula}</span>
  return (
    <div className={box}>
      <Markdown className="inline-block space-y-0 [&_p]:inline">{md}</Markdown>
    </div>
  )
}
