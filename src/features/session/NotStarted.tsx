/** A lecture the student has not opened yet: its title, the goal, a preview of the roadmap and one Start button. */
import { useEffect } from 'react'
import type { EffectiveRoadmap } from '@shared/roadmap'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Kbd } from '@/components/ui/kbd'
import { goalOf } from '../student/roadmap-utils'
import { RoadmapMap } from '../student/RoadmapView'

export function NotStarted({ title, goal: givenGoal = null, roadmap, error = null, onStart }: { title: string; goal?: string | null; roadmap: EffectiveRoadmap | null; error?: string | null; onStart: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && el?.tagName !== 'BUTTON' && el?.tagName !== 'A') {
        e.preventDefault()
        onStart()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onStart])
  const goal = givenGoal ?? goalOf(roadmap)
  return (
    <div className="flex h-full overflow-y-auto">
      <div className="m-auto flex w-full max-w-[34rem] flex-col gap-6 px-6 py-12">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Prepare</p>
          <h1 className="text-3xl font-semibold text-foreground">{title}</h1>
          {goal && <p className="text-base text-text-secondary">{goal}</p>}
          {error && <p role="alert" className="text-sm text-destructive-foreground">{error}</p>}
        </div>
        {roadmap && (
          <Card className="gap-2 p-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Roadmap</p>
            <RoadmapMap roadmap={roadmap} />
          </Card>
        )}
        <div className="flex flex-col items-start gap-2">
          <Button size="lg" variant="primary" onClick={onStart} autoFocus>
            Start
            <Kbd className="bg-transparent text-primary-foreground">↵</Kbd>
          </Button>
          <p className="text-sm text-muted-foreground">A short check-in first: a few questions to see what you already know.</p>
        </div>
      </div>
    </div>
  )
}
