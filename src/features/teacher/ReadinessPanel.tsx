/**
 * Class-level readiness overview for a lecture (`GET /api/lectures/:id/readiness`).
 * Strictly class-level only (#55): never displays student names, student IDs, or groups smaller than 3.
 * Uses #60 data-display components (`StatTile`, `StateDistributionBar`, `RadialChart`, `BarChart`, `BarList`)
 * and coss primitives on semantic design-system tokens.
 */
import { Clock, ShieldCheck } from 'lucide-react'
import type { LectureReadiness, ReadinessNode } from '@shared/readiness'
import { BarChart, BarList, ChartFooter, RadialChart, STATE_ORDER, StatTile, StateDistributionBar, type StateCounts } from '@/components/data'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Segmented } from '@/components/ui/segmented'
import { Tag } from '@/components/ui/chip'
import type { ReadinessCohort } from '@shared/readiness'
import { getLectureReadiness } from '@/lib/api'
import { useAsync } from '@/lib/use-async'
import { useState } from 'react'

function formatSchedule(iso: string | null): string | null {
  if (!iso) return null
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return null
  const diffHours = Math.ceil((ms - Date.now()) / 3_600_000)
  if (diffHours > 0 && diffHours <= 48) return `Lecture in ${diffHours} h`
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function sumVisibleCounts(nodes: readonly ReadinessNode[]): Required<StateCounts> | null {
  const visible = nodes.filter((n) => n.counts !== null)
  if (visible.length === 0) return null
  const total = { consolidated: 0, introduced: 0, struggling: 0, upcoming: 0 }
  for (const n of visible) {
    for (const k of STATE_ORDER) total[k] += n.counts![k]
  }
  return total
}

function nodeTotal(node: ReadinessNode): number {
  if (!node.counts) return 0
  return STATE_ORDER.reduce((sum, k) => sum + node.counts![k], 0)
}

export interface ReadinessViewProps {
  readiness?: LectureReadiness | null
  loading?: boolean
  error?: string | null
  /** Called with the cohort the teacher picks; the switch shows only when the lecture has a simulated class. */
  onCohortChange?: (cohort: ReadinessCohort) => void
}

/** Pure presentational class-level readiness dashboard (renders loading, error, suppressed, and aggregate states). */
export function ReadinessView({ readiness, loading, error, onCohortChange }: ReadinessViewProps) {
  if (loading) {
    return (
      <section aria-label="Class readiness" className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Active students" loading />
          <StatTile label="Students ready" loading />
          <StatTile label="Key concepts" loading />
          <StatTile label="Visible accuracy" loading />
        </div>
        <Card className="gap-3 p-4">
          <p className="text-sm font-medium text-foreground">Concept readiness</p>
          <StateDistributionBar loading label="Concept readiness" />
          <StateDistributionBar loading label="Concept readiness" />
        </Card>
      </section>
    )
  }

  if (error || !readiness) {
    return (
      <Card className="gap-2 p-5">
        <h2 className="text-base font-semibold text-foreground">Class readiness</h2>
        <p className="text-sm text-muted-foreground">
          {error ? `Could not load class readiness: ${error}` : 'No published roadmap or readiness data for this lecture yet.'}
        </p>
      </Card>
    )
  }

  const keyNodes = readiness.nodes.filter((n) => n.isKey)
  const schedule = formatSchedule(readiness.scheduledAt)
  const visibleAnswerNodes = readiness.nodes.filter((n) => n.answered !== null && n.answered > 0 && n.correct !== null)
  const totalAnswered = visibleAnswerNodes.reduce((s, n) => s + n.answered!, 0)
  const totalCorrect = visibleAnswerNodes.reduce((s, n) => s + n.correct!, 0)
  const overallAccuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : null
  const aggregateCounts = sumVisibleCounts(readiness.nodes)

  const accuracyChartData = visibleAnswerNodes.map((n) => ({
    label: n.title,
    value: Math.round((n.correct! / n.answered!) * 100),
  }))

  const missedItems = visibleAnswerNodes
    .map((n) => ({
      id: n.nodeId,
      label: n.title,
      value: n.answered! - n.correct!,
      state: (n.counts && n.counts.struggling > 0 ? 'struggling' : undefined) as 'struggling' | undefined,
    }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)

  const readySuppressed = !readiness.hidden && readiness.summary.ready === null

  return (
    <section aria-label="Class readiness" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-lg font-semibold text-foreground">Class readiness</h2>
          <p className="text-sm text-muted-foreground">
            Class-level concept states across active students. Groups smaller than 3 students are withheld for privacy.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {schedule && (
            <Badge variant="outline">
              <Clock aria-hidden />
              {schedule}
            </Badge>
          )}
          <Badge variant="secondary">Roadmap v{readiness.roadmapVersion}</Badge>
          {readiness.simulatedAvailable && onCohortChange && (
            <Segmented
              aria-label="Whose progress to show"
              layoutId={`readiness-cohort-${readiness.lectureId}`}
              size="xs"
              value={readiness.cohort}
              onValueChange={(next) => onCohortChange(next as ReadinessCohort)}
              items={[
                { value: 'simulated', label: 'Demo class (simulated)' },
                { value: 'students', label: 'Your students' },
              ]}
            />
          )}
        </div>
      </div>

      {readiness.cohort === 'simulated' && (
        <div
          role="note"
          className="flex flex-wrap items-center gap-2 rounded-lg bg-warning/8 px-3 py-2 text-xs text-warning-foreground surface-ring dark:bg-warning/16"
        >
          <Badge variant="warning" size="sm">
            Simulated
          </Badge>
          <span>
            {readiness.summary.students ?? readiness.simulatedStudents} of {readiness.simulatedStudents} simulated students have started, not real data. Your students' progress is shown separately.
          </span>
        </div>
      )}

      {readiness.hidden && (
        <Card className="flex-row items-start gap-3 p-4" role="status">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-info-foreground" aria-hidden />
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">Hidden while fewer than 3 students are active</p>
            <p className="text-xs text-muted-foreground">
              To keep individual student progress private, class counts and state distributions appear once at least 3 students have worked on this lecture.
            </p>
          </div>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Active students" value={readiness.summary.students} />
        <StatTile
          label="Students ready"
          value={readiness.summary.ready}
          unit={readiness.summary.ready !== null && readiness.summary.students !== null ? `/ ${readiness.summary.students}` : undefined}
        />
        <StatTile label="Key concepts" value={keyNodes.length} unit={`/ ${readiness.nodes.length}`} />
        <StatTile label="Class accuracy" value={overallAccuracy} unit={overallAccuracy !== null ? '%' : undefined} />
      </div>

      {readySuppressed && (
        <p className="text-xs text-muted-foreground">
          Ready student count is hidden while fewer than 3 students fall into either the ready or not-yet-ready group.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="gap-3 p-4 lg:col-span-7">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold text-foreground">Concept readiness</h3>
            <span className="text-xs text-muted-foreground">Class-level · minimum 3 per group</span>
          </div>

          {readiness.nodes.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No roadmap concepts published yet.</p>
          ) : (
            <div className="flex flex-col">
              {readiness.nodes.map((node) => {
                const total = nodeTotal(node)
                const answerNote =
                  node.answered === null
                    ? null
                    : node.correct === null
                      ? `${node.answered} answers · accuracy hidden (< 3 in group)`
                      : `${node.answered} answers · ${Math.round((node.correct / node.answered) * 100)}% correct`
                return (
                  <div
                    key={node.nodeId}
                    className="grid grid-cols-1 gap-2 border-t border-border py-3 first:border-t-0 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_auto] sm:items-center sm:gap-4"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-medium text-foreground">{node.title}</span>
                        {node.isKey && <Tag>Key</Tag>}
                      </div>
                      {answerNote && <p className="text-xs text-muted-foreground">{answerNote}</p>}
                    </div>

                    {node.counts !== null ? (
                      <>
                        <StateDistributionBar counts={node.counts} label={node.title} />
                        <span className="tabular text-xs text-muted-foreground sm:text-right">
                          {node.counts.consolidated} / {total}
                        </span>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground sm:col-span-2 sm:text-right">
                        Hidden while fewer than 3 students per state
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {aggregateCounts && (
            <div className="border-t border-border pt-3">
              <StateDistributionBar variant="legend" size="sm" counts={aggregateCounts} label="Visible concepts combined" />
            </div>
          )}
        </Card>

        <div className="flex flex-col gap-4 lg:col-span-5">
          {readiness.summary.ready !== null && readiness.summary.students !== null && readiness.summary.students > 0 ? (
            <RadialChart
              value={readiness.summary.ready}
              total={readiness.summary.students}
              caption="ready"
              label="Students ready"
              title="Class readiness"
              description="Consolidated every key concept"
              footer={
                <ChartFooter note={`${keyNodes.length} key concepts tracked`}>
                  {Math.round((readiness.summary.ready / readiness.summary.students) * 100)}% of active students ready
                </ChartFooter>
              }
            />
          ) : (
            <Card className="gap-2 p-4">
              <h3 className="text-sm font-semibold text-foreground">Class readiness share</h3>
              <p className="text-xs text-muted-foreground">
                {readiness.hidden
                  ? 'Hidden while fewer than 3 students are active on this lecture.'
                  : 'Hidden while fewer than 3 students are in the ready or not-yet-ready group.'}
              </p>
            </Card>
          )}

          {accuracyChartData.length > 0 && (
            <BarChart
              data={accuracyChartData}
              label="Answer accuracy by concept"
              title="Answer accuracy by concept"
              description="Visible concepts with at least 3 students"
              valueFormat={(n) => `${n}%`}
              height={180}
              tone="blue"
            />
          )}

          {missedItems.length > 0 && (
            <Card className="gap-3 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">Most-missed concepts</h3>
                <span className="text-xs text-muted-foreground">Wrong answers</span>
              </div>
              <BarList
                label="Most-missed concepts"
                items={missedItems}
                tone="bad"
                valueFormat={(n) => `${n} wrong`}
                maxRows={5}
              />
            </Card>
          )}
        </div>
      </div>
    </section>
  )
}

export function ReadinessPanel({ lectureId }: { lectureId: string }) {
  const [cohort, setCohort] = useState<ReadinessCohort | null>(null) // null = the server's default
  const { data, error, loading } = useAsync((signal) => getLectureReadiness(lectureId, cohort, signal), `${lectureId}:${cohort ?? ''}`)
  return <ReadinessView readiness={data} loading={loading} error={error} onCohortChange={setCohort} />
}
