/** The floating pane of the Knowledge page ("reading card"): where a concept comes from, its note, and where it leads. */
import { useState, type Ref } from 'react'
import { ArrowUpRight, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Row } from '@/components/ui/row'
import { Markdown } from '../../components/Markdown'
import { PANE_WIDTH } from './camera'
import { CHART_DOT, lectureDate, splitSlip, type ConceptState, type GraphCourse, type GraphNode } from './graph'


const WORD: Record<ConceptState, string> = { consolidated: 'Consolidated', introduced: 'Introduced', struggling: 'Struggling', upcoming: 'Upcoming' }
const LIMIT = 3

function Relations({ label, ids, nodes, course, courses, onGo }: { label: string; ids: string[]; nodes: Map<string, GraphNode>; course: string; courses: Map<string, GraphCourse>; onGo: (id: string) => void }) {
  const [all, setAll] = useState(false)
  if (!ids.length) return null
  const shown = all ? ids : ids.slice(0, LIMIT)
  return (
    <section className="mt-4 border-t border-border pt-3">
      <h3 className="mb-1 text-xs font-medium text-muted-foreground">{label}</h3>
      <div className="-mx-2 flex flex-col">
        {shown.map((id) => {
          const m = nodes.get(id)!
          return (
            <Row key={id} onClick={() => onGo(id)} className="gap-2.5 px-2">
              <span className="min-w-0 flex-1 truncate">{m.title}</span>
              {m.courseId !== course && <span className="shrink-0 text-xs font-normal text-muted-foreground">{courses.get(m.courseId)?.short}</span>}
            </Row>
          )
        })}
      </div>
      {ids.length > LIMIT && !all && (
        <button type="button" onClick={() => setAll(true)} className="mt-0.5 rounded-md text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          +{ids.length - LIMIT} more
        </button>
      )}
    </section>
  )
}

export function NotePane({
  node,
  nodes,
  courses,
  open,
  asideRef,
  onGo,
  onClose,
  onOpenLecture,
}: {
  /** The concept to show; the pane keeps the last one while it fades out. */
  node: GraphNode | null
  nodes: Map<string, GraphNode>
  courses: Map<string, GraphCourse>
  open: boolean
  /** Lets the page move focus to the pane when a concept is opened from the keyboard. */
  asideRef?: Ref<HTMLElement>
  onGo: (id: string) => void
  onClose: () => void
  onOpenLecture: (lectureId: string) => void
}) {
  const course = node ? courses.get(node.courseId) : undefined
  const parts = node?.markdown != null ? splitSlip(node.markdown) : null
  const date = node ? lectureDate(node.lectureDate) : null
  return (
    <aside
      ref={asideRef}
      tabIndex={-1}
      aria-label="Concept note"
      inert={!open}
      style={{ width: PANE_WIDTH }}
      className={`absolute right-3.5 top-3.5 z-10 flex max-w-[calc(100%-28px)] outline-none max-h-[calc(100%-28px)] flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-floating transition-[opacity,transform] ${open ? 'translate-x-0 opacity-100 duration-250 ease-out' : 'pointer-events-none translate-x-2.5 opacity-0 duration-150 ease-in'}`}
    >
      <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose} className="absolute right-3 top-3 z-10">
        <X />
      </Button>
      {node && (
        // Keyed by concept so the "+n more" state and the scroll position start over for each one.
        <div key={node.id} className="overflow-y-auto p-5 [scrollbar-color:var(--scrollbar)_transparent] [scrollbar-width:thin]">
          <p className="mb-2 flex items-center gap-1.5 pr-8 text-xs font-medium text-muted-foreground">
            <span className={`size-2 shrink-0 rounded-full ${CHART_DOT[(course?.chart ?? 1) - 1]}`} aria-hidden />
            {course?.short}
            {node.lectureNumber !== null && <> · Lecture {node.lectureNumber}</>}
          </p>
          <h2 className="mb-2 pr-8 text-xl font-semibold text-foreground">{node.title}</h2>
          <p className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>{WORD[node.state]}</span>
            {date && (
              <>
                <span aria-hidden>·</span>
                <span>{date}</span>
              </>
            )}
          </p>
          {parts ? (
            <Markdown className="text-base text-text-secondary">{parts.body}</Markdown>
          ) : (
            <p className="text-sm text-muted-foreground">No note yet: the tutor writes it after you finish this concept.</p>
          )}
          {parts?.slip && (
            <div className="mt-4 border-l-2 border-red py-px pl-3">
              <p className="mb-0.5 text-xs font-medium text-muted-foreground">Where you slip</p>
              <Markdown className="text-sm text-text-secondary">{parts.slip}</Markdown>
            </div>
          )}
          <Relations label="Builds on" ids={node.requires} nodes={nodes} course={node.courseId} courses={courses} onGo={onGo} />
          <Relations label="Leads to" ids={node.leadsTo} nodes={nodes} course={node.courseId} courses={courses} onGo={onGo} />
        </div>
      )}
      {node?.lectureId && (
        <div className="flex gap-2 border-t border-border px-5 pb-4 pt-3">
          <Button size="md" className="flex-1" onClick={() => onOpenLecture(node.lectureId!)}>
            <ArrowUpRight />
            Open in lecture
          </Button>
        </div>
      )}
    </aside>
  )
}
