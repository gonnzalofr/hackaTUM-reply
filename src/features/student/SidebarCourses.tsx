/**
 * The sidebar's course part: the Up next card, this quartile's courses (name zone opens the course page, a bare chevron
 * folds the lectures) and the quiet Earlier fold. The open lecture expands into Prepare and Practice.
 */
import { ChevronRight, Clock, Sparkles, Target } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useMatch } from 'react-router'
import { modeGroupOf } from '@shared/core'
import { StatusIcon } from '@/components/ui/status-icon'
import { Button } from '@/components/ui/button'
import { Hint } from '@/components/ui/tooltip'
import { Row } from '@/components/ui/row'
import { SectionLabel } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { ApiCourse, ApiLecture } from '../../lib/api'
import { courseHref, lectureHref, nextLecture, nextLectureOf, segmentsFilled, shortCourseName, shortTime, splitCourses } from './courses'
import { EARLIER_FOLD, isFoldOpen, useFolds } from './folds'
import { ReadyPie } from './ReadyPie'
import { readyCount } from './roadmap-utils'
import { useShell } from './shell-context'

const byOrder = (a: ApiLecture, b: ApiLecture) => a.orderIndex - b.orderIndex

export function SidebarCourses({ openId }: { openId: string | null }) {
  const { courses, now, lecturesLoading, lecturesError } = useShell()
  const [folds, setFold] = useFolds()
  const { active, earlier } = useMemo(() => splitCourses(courses, now), [courses, now])
  const next = useMemo(() => nextLecture(courses, now), [courses, now])
  const holdsOpen = (c: ApiCourse) => (c.lectures ?? []).some((l) => l.id === openId)
  const earlierOpen = isFoldOpen(folds, EARLIER_FOLD, earlier.some(holdsOpen))

  return (
    <>
      {next && <UpNext course={next.course} lecture={next.lecture} openId={openId} />}
      <SectionLabel className="mt-2.5">Courses</SectionLabel>
      {lecturesError ? (
        <p role="alert" className="px-2 py-1 text-xs text-destructive-foreground">Could not load your courses.</p>
      ) : (
        courses.length === 0 && <p role="status" className="px-2 py-1 text-xs text-muted-foreground">{lecturesLoading ? 'Loading your courses…' : 'No courses yet.'}</p>
      )}
      {active.map((c) => (
        <CourseEntry key={c.id} course={c} openId={openId} open={isFoldOpen(folds, c.id, holdsOpen(c))} onToggle={(o) => setFold(c.id, o)} />
      ))}
      {earlier.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={earlierOpen}
            onClick={() => setFold(EARLIER_FOLD, !earlierOpen)}
            className="mt-2 flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 text-left text-xs font-medium text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex-1">Earlier</span>
            <span className="tabular-nums">{earlier.length}</span>
            <ChevronRight className={cn('size-3.5 transition-transform duration-160', earlierOpen && 'rotate-90')} />
          </button>
          {earlierOpen &&
            earlier.map((c) => (
              <CourseEntry key={c.id} course={c} openId={openId} earlier open={isFoldOpen(folds, c.id, holdsOpen(c))} onToggle={(o) => setFold(c.id, o)} />
            ))}
        </>
      )}
    </>
  )
}

/** The next lecture across all courses; a link to it, selected while that lecture is open. */
function UpNext({ course, lecture, openId }: { course: ApiCourse; lecture: ApiLecture; openId: string | null }) {
  const { roadmaps, now, chrome } = useShell()
  const open = lecture.id === openId
  const live = open && chrome?.lectureId === lecture.id ? chrome.ready : null
  const roadmap = roadmaps[lecture.id]
  const { done, total } = live ?? readyCount(roadmap ?? null)
  const when = shortTime(lecture.scheduledAt, now)
  return (
    <>
      <SectionLabel>Up next</SectionLabel>
      <Link
        to={lectureHref(lecture.id)}
        aria-current={open ? 'true' : undefined}
        data-selected={open ? '' : undefined}
        className="flex flex-col gap-px rounded-lg bg-surface-2 px-2.5 py-2 text-sm surface-ring outline-none transition-colors hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-ring data-selected:bg-selected"
      >
        <span className="truncate font-medium text-foreground">{lecture.title}</span>
        <span className="truncate text-xs text-muted-foreground">
          {shortCourseName(course.title)} · Lecture {lecture.orderIndex}
        </span>
        <span className="mt-1.5 flex items-center gap-1.5 text-xs">
          {when && !when.endsWith('ago') && (
            <span className="inline-flex items-center gap-1.5 font-medium text-warning-foreground">
              <Clock className="size-3 text-yellow" />
              {when}
            </span>
          )}
          <span className="flex-1" />
          {total > 0 && (
            <>
              <span aria-hidden className="flex gap-0.5">
                {[0, 1, 2, 3].map((i) => (
                  <i key={i} className={cn('block h-1 w-3 rounded-full', i < segmentsFilled(done, total) ? 'bg-green' : 'bg-line-strong')} />
                ))}
              </span>
              <span className="tabular-nums text-muted-foreground">{done}/{total} ready</span>
            </>
          )}
        </span>
      </Link>
    </>
  )
}

function CourseEntry({ course, openId, earlier, open, onToggle }: { course: ApiCourse; openId: string | null; earlier?: boolean; open: boolean; onToggle: (open: boolean) => void }) {
  const { now } = useShell()
  const onCoursePage = useMatch('/student/course/:id')?.params.id === course.id
  const lectures = [...(course.lectures ?? [])].sort(byOrder)
  const next = earlier ? null : nextLectureOf(course, now)
  const last = lectures.reduce<ApiLecture | null>((a, l) => ((l.scheduledAt ?? '') > (a?.scheduledAt ?? '') ? l : a), null)
  const time = shortTime((earlier ? last : next)?.scheduledAt ?? null, now)
  const name = shortCourseName(course.title)
  const holdsOpen = lectures.some((l) => l.id === openId)
  return (
    <div>
      <div className="flex items-center gap-0.5">
        <Row
          size="md"
          selected={onCoursePage}
          className={cn('flex-1', open || holdsOpen ? 'text-foreground' : '')}
          render={<Link to={courseHref(course.id)} title={`Open ${course.title}`} />}
        >
          <span className="flex-1 truncate">{name}</span>
          {time && <span className="text-xs font-normal tabular-nums text-muted-foreground">{time}</span>}
        </Row>
        <Hint label={`${open ? 'Fold' : 'Unfold'} lectures`}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-expanded={open}
            aria-label={`${open ? 'Fold' : 'Unfold'} the lectures of ${name}`}
            onClick={() => onToggle(!open)}
            className="shrink-0 hover:duration-100"
          >
            <ChevronRight className={cn('size-3.5 transition-transform duration-160', open && 'rotate-90')} />
          </Button>
        </Hint>
      </div>
      {open && (
        <div className="mb-1.5 ml-3 mt-0.5 flex flex-col gap-0.5 border-l border-border pl-1">
          {lectures.map((l) => (
            <LectureEntry key={l.id} lecture={l} open={l.id === openId} isNext={l.id === next?.id} />
          ))}
        </div>
      )}
    </div>
  )
}

/** A lecture row: state icon, title, time. Held lectures are dimmed with a check; the open one expands into Prepare and Practice. */
function LectureEntry({ lecture, open, isNext }: { lecture: ApiLecture; open: boolean; isNext: boolean }) {
  const { chrome, roadmaps, now } = useShell()
  const mine = open && chrome?.lectureId === lecture.id ? chrome : null
  const { done, total } = mine ? mine.ready : readyCount(roadmaps[lecture.id] ?? null)
  const held = lecture.scheduledAt !== null && Date.parse(lecture.scheduledAt) < now
  const time = shortTime(lecture.scheduledAt, now)
  const group = mine?.mode ? modeGroupOf(mine.mode) : null

  const prepareStatus = !mine ? '' : !mine.started ? 'new' : mine.mode === 'diagnose' ? 'check-in' : `${mine.ready.done}/${mine.ready.total} ready`
  const practiceStatus = !mine ? '' : mine.practiceDone > 0 ? `${mine.practiceDone} done` : 'new'

  return (
    <div>
      <Row size="md" selected={open && !mine} className={cn(held && 'text-muted-foreground', isNext && 'text-foreground')} render={<Link to={lectureHref(lecture.id)} />}>
        {held ? <StatusIcon state="consolidated" /> : <ReadyPie done={done} total={total} />}
        <span className="flex-1 truncate">{lecture.title}</span>
        {time && <span className={cn('text-xs tabular-nums', isNext ? 'font-medium text-warning-foreground' : 'font-normal text-muted-foreground')}>{time}</span>}
      </Row>
      {mine && (
        <div className="relative ml-[15px] mt-0.5 flex flex-col gap-0.5 border-l border-border pl-1.5">
          <Row size="md" selected={group === 'prepare'} onClick={() => mine.onGroup('prepare')}>
            <Sparkles />
            <span className="flex-1">Prepare</span>
            <span className={cn('text-xs', group === 'prepare' ? 'text-text-secondary' : 'text-muted-foreground')}>{prepareStatus}</span>
          </Row>
          <Row size="md" selected={group === 'practice'} onClick={() => mine.onGroup('practice')}>
            <Target />
            <span className="flex-1">Practice</span>
            <span className={cn('text-xs', group === 'practice' ? 'text-text-secondary' : 'text-muted-foreground')}>{practiceStatus}</span>
          </Row>
        </div>
      )}
    </div>
  )
}
