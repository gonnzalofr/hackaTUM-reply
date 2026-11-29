/** /teacher/lesson/:id : the report of one lesson in three tabs. The tab and the cohort live in the URL. */
import { ArrowLeft } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { Tabs, TabsList, TabsPanel, TabsTab } from '@/components/ui/tabs'
import { Briefing, Focus, Overview } from '@/features/teacher/professor/reports'
import { NextButton, WithReport } from '@/features/teacher/professor/shared'
import { listCoursesWithLectures } from '@/lib/api'
import { useAsync } from '@/lib/use-async'
import { useUser } from '@/lib/user-state'

export function ProfessorReportPage() {
  const { id = '' } = useParams()
  const { user } = useUser()
  const [params, setParams] = useSearchParams()
  const { data } = useAsync(() => listCoursesWithLectures(), user?.id)
  const title = (data ?? []).flatMap((c) => c.lectures ?? []).find((l) => l.id === id)?.title
  const tab = params.get('tab') ?? 'overview'
  const open = (next: string) =>
    setParams(
      (p) => {
        p.set('tab', next)
        return p
      },
      { replace: true },
    )
  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 pt-6 pb-24">
      <Link to="/teacher" className="inline-flex items-center gap-1.5 text-muted-foreground text-sm transition-colors hover:text-foreground">
        <ArrowLeft aria-hidden className="size-3.5" />
        Lessons
      </Link>
      <h1 className="font-semibold text-2xl">{title ?? 'Lesson'}</h1>
      <Tabs value={tab} onValueChange={(v) => open(String(v))} className="gap-5">
        <TabsList aria-label="Report views">
          <TabsTab value="overview">Overview</TabsTab>
          <TabsTab value="briefing">Briefing</TabsTab>
          <TabsTab value="focus">Focus</TabsTab>
        </TabsList>
        {/* One load for the three tabs: switching tabs neither refetches nor shows the skeleton again. */}
        <WithReport lectureId={id}>
          {(report) => (
            <>
              <TabsPanel value="overview">
                <Overview report={report} />
              </TabsPanel>
              <TabsPanel value="briefing">
                <Briefing report={report} />
              </TabsPanel>
              <TabsPanel value="focus">
                <Focus key={report.cohort} report={report} />
              </TabsPanel>
            </>
          )}
        </WithReport>
      </Tabs>
      {/* Focus has Back and Next inside its card: they move through the questions. */}
      {tab !== 'focus' && (
        <NextButton
          onClick={() => {
            open(tab === 'overview' ? 'briefing' : 'focus')
            window.scrollTo({ top: 0 })
          }}
        />
      )}
      <p className="text-muted-foreground text-xs">
        Class level only: no student is named.{' '}
        <Link to="/teacher/full" className="text-link hover:underline">
          Full report, class readiness and plan editor
        </Link>
      </p>
    </main>
  )
}
