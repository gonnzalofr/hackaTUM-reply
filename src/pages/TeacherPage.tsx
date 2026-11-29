/**
 * /teacher : class-level readiness overview, Socratic insights, and lesson plan authoring per lecture.
 * Strictly class-level (#55): no student names, IDs, or groups below 3 ever appear here.
 */
import { BarChart3, BookOpen, ClipboardList, Lock, Moon, Sparkles, Sun } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsPanel, TabsTab } from '@/components/ui/tabs'
import { LessonPlanPanel } from '@/features/teacher/LessonPlanPanel'
import { ReadinessPanel } from '@/features/teacher/ReadinessPanel'
import { SocraticReport } from '@/features/teacher/SocraticReport'
import { listCoursesWithLectures, type ApiCourse, type ApiLecture } from '@/lib/api'
import { useTheme } from '@/lib/theme'
import { useAsync } from '@/lib/use-async'
import { useUser } from '@/lib/user-state'

type TeacherTab = 'readiness' | 'socratic' | 'lesson-plan'

function flattenLectures(courses: readonly ApiCourse[]): Array<{ courseTitle: string; lecture: ApiLecture }> {
  return courses.flatMap((course) =>
    (course.lectures ?? []).map((lecture) => ({
      courseTitle: course.title,
      lecture,
    })),
  )
}

export function TeacherPage() {
  const { user, demo } = useUser()
  const { theme, toggle } = useTheme()
  const readOnly = demo?.tier === 'demo' // the presenter tier may edit
  const { data, error, loading } = useAsync(() => listCoursesWithLectures(), user?.id)
  const [selectedLectureId, setSelectedLectureId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<TeacherTab>('readiness')

  const entries = flattenLectures(data ?? [])
  const currentEntry = entries.find((e) => e.lecture.id === selectedLectureId) ?? entries[0] ?? null

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Teacher</h1>
            {currentEntry && <Badge variant="secondary">{currentEntry.courseTitle}</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            Class-level readiness, Socratic insights, and lesson planning. No individual student is ever identified.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={toggle}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}
          {theme === 'dark' ? 'Light theme' : 'Dark theme'}
        </Button>
      </header>

      {readOnly && (
        <Card role="note" className="flex-row items-center gap-2.5 p-3.5 text-sm text-text-secondary">
          <Lock className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span>
            Teacher editing is read-only in the public demo: you can inspect readiness, reports, and drafts, but saving or publishing changes is off.
          </span>
        </Card>
      )}

      {loading ? (
        <Card className="gap-3 p-5" aria-busy="true">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-28 w-full" />
        </Card>
      ) : error ? (
        <Card role="alert" className="gap-2 p-5">
          <h2 className="text-base font-semibold text-foreground">Could not load courses</h2>
          <p className="text-sm text-destructive-foreground">{error}</p>
        </Card>
      ) : entries.length === 0 ? (
        <Card className="gap-2 p-5">
          <h2 className="text-base font-semibold text-foreground">No lectures yet</h2>
          <p className="text-sm text-muted-foreground">Once a course has lectures, class readiness and lesson planning appear here.</p>
        </Card>
      ) : (
        <>
          <nav aria-label="Lectures" className="flex flex-wrap items-center gap-2">
            {entries.map(({ lecture }) => {
              const selected = currentEntry?.lecture.id === lecture.id
              return (
                <Button
                  key={lecture.id}
                  variant={selected ? 'invert' : 'secondary'}
                  size="sm"
                  shape="pill"
                  aria-pressed={selected}
                  onClick={() => setSelectedLectureId(lecture.id)}
                >
                  <BookOpen aria-hidden />
                  <span>
                    L{lecture.orderIndex}: {lecture.title}
                  </span>
                </Button>
              )
            })}
          </nav>

          {currentEntry && (
            <Tabs
              value={activeTab}
              onValueChange={(value) => setActiveTab(value as TeacherTab)}
              className="gap-5"
            >
              <TabsList aria-label="Lecture views">
                <TabsTab value="readiness">
                  <BarChart3 className="size-3.5" aria-hidden />
                  Class Readiness
                </TabsTab>
                <TabsTab value="socratic">
                  <Sparkles className="size-3.5" aria-hidden />
                  Socratic Insights
                </TabsTab>
                <TabsTab value="lesson-plan">
                  <ClipboardList className="size-3.5" aria-hidden />
                  Lesson Plan
                </TabsTab>
              </TabsList>

              <TabsPanel value="readiness">
                <ReadinessPanel key={`readiness-${currentEntry.lecture.id}`} lectureId={currentEntry.lecture.id} />
              </TabsPanel>

              <TabsPanel value="socratic">
                <SocraticReport key={`socratic-${currentEntry.lecture.id}`} lectureId={currentEntry.lecture.id} />
              </TabsPanel>

              <TabsPanel value="lesson-plan">
                <LessonPlanPanel
                  key={`plan-${currentEntry.lecture.id}`}
                  lectureId={currentEntry.lecture.id}
                  readOnly={readOnly}
                />
              </TabsPanel>
            </Tabs>
          )}
        </>
      )}
    </main>
  )
}
