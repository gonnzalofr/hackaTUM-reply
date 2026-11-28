/** What `roadmap_extend` added to this student's roadmap: a short notice, never the raw payload. */
import { z } from 'zod'
import { OverlayNodeSchema } from '@shared/roadmap'
import { Markdown } from '../../../components/Markdown'
import type { ToolCardProps } from '../types'

const RoadmapExtendUiSchema = z.object({ addedNodes: z.array(OverlayNodeSchema).min(1) })

export function RoadmapExtendCard(props: ToolCardProps) {
  const parsed = RoadmapExtendUiSchema.safeParse(props.ui)
  if (!parsed.success) return null
  return (
    <div className="space-y-2 rounded-lg border border-border bg-card p-4 text-sm">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Added to your roadmap</p>
      <ul className="space-y-1.5">
        {parsed.data.addedNodes.map((n) => (
          <li key={n.id}>
            <span className="font-medium text-foreground">{n.title}</span>
            <Markdown className="text-muted-foreground">{n.reason}</Markdown>
          </li>
        ))}
      </ul>
    </div>
  )
}
