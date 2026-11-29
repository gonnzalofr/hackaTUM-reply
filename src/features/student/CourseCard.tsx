/** One course as a card: title (opens the course page), its concepts by state, and a row per lecture. */
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { StateDistributionBar } from '@/components/data'
import { Card } from '@/components/ui/card'
import { StatusIcon } from '@/components/ui/status-icon'
import { cn } from '@/lib/utils'
import type { ApiCourse } from '../../lib/api'
import { ReadyPie } from './ReadyPie'
import { courseHref, courseProgress, formatDay, heldLabel, inLabel, lectureHref, nextLectureOf } from './courses'
import { readyCount } from './roadmap-utils'
import { useShell } from './shell-context'

export function CourseCard({ course, className }: { course: ApiCourse; className?: string }) {
  const { roadmaps, now } = useShell()
  const lectures = [...(course.lectures ?? [])].sort((a, b) => a.orderIndex - b.orderIndex)
  const next = nextLectureOf(course, now)
  const progress = courseProgress(course, roadmaps)
  return (
    <Card className={cn('gap-0 p-3', className)}>
      <Link
        to={courseHref(course.id)}
        className="group flex items-center gap-2 rounded-md px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <h3 className="min-w-0 flex-1 truncate text-base font-medium text-foreground">{course.title}</h3>
        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
      </Link>
      <p className="px-1 pb-2 pt-0.5 text-sm text-muted-foreground">
        {lectures.length} {lectures.length === 1 ? 'lecture' : 'lectures'}
        {progress && ` · ${progress.done} of ${progress.total} concepts consolidated`}
      </p>
      {progress && <StateDistributionBar className="mx-1 mb-2" counts={progress.counts} unit="concepts" label={`${course.title} concepts`} />}
      <div className="flex flex-col gap-0.5">
        {lectures.map((l) => {
          const held = heldLabel(l.scheduledAt, now)
          const isNext = l.id === next?.id
          const day = formatDay(l.scheduledAt)
          const when = inLabel(l.scheduledAt, now)
          const { done, total } = readyCount(roadmaps[l.id] ?? null)
          return (
            <Link
              key={l.id}
              to={lectureHref(l.id)}
              className={cn(
                'flex items-center gap-2.5 rounded-lg px-2 py-1.5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
                isNext && 'bg-surface-3',
              )}
            >
              {held ? <StatusIcon state="consolidated" /> : <ReadyPie done={done} total={total} />}
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate text-sm font-medium', held ? 'text-text-secondary' : 'text-foreground')}>{l.title}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  Lecture {l.orderIndex} · {held ?? day ?? 'Date to be set'}
                  {isNext && when && <span className="font-medium text-warning-foreground"> · {when.replace(/^In/, 'in')}</span>}
                </span>
              </span>
              {total > 0 && <span className="w-8 text-right text-xs tabular-nums text-muted-foreground">{done}/{total}</span>}
            </Link>
          )
        })}
      </div>
    </Card>
  )
}
