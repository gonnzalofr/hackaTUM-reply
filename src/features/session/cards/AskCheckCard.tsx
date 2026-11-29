/**
 * ask_check in the transcript. While it is open the question lives in the bottom dock (QuestionDock), so this renders
 * nothing; once answered it stays here as a card: badge, options tinted by correctness, the confidence given, the
 * student's thinking quoted, and the explanation behind "Why". The grade is revealed by the server, never held before.
 */
import { useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { AskCheckPublicSchema, type AskCheckPublic } from '@shared/core'
import { Markdown } from '@/components/Markdown'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { JsonCard } from '../JsonCard'
import type { ToolCardProps } from '../types'

export function AskCheckCard(props: ToolCardProps) {
  const parsed = AskCheckPublicSchema.safeParse(props.ui)
  if (!parsed.success) return <JsonCard name={props.name} ui={props.ui} state={props.state} />
  if (props.state === 'pending') return null
  return <AnsweredCard {...props} q={parsed.data} />
}

type Outcome = 'correct' | 'wrong' | 'unknown' | 'skipped' | 'checking'

export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  const map: Record<Outcome, { label: string; cls: string }> = {
    correct: { label: 'Correct', cls: 'text-success-foreground' },
    wrong: { label: 'Not quite', cls: 'text-destructive-foreground' },
    unknown: { label: "Didn't know", cls: 'text-muted-foreground' },
    skipped: { label: 'Skipped', cls: 'text-muted-foreground' },
    checking: { label: 'Checking…', cls: 'text-muted-foreground' },
  }
  const m = map[outcome]
  return <span className={cn('inline-flex h-5 items-center rounded-full px-2 text-xs font-medium surface-ring', m.cls)}>{m.label}</span>
}

function AnsweredCard({ q, state, answer, grade }: ToolCardProps & { q: AskCheckPublic }) {
  const [why, setWhy] = useState(false)
  const dontKnow = answer?.dontKnow === true
  const picked = answer && !answer.dontKnow && 'values' in answer ? answer.values : (grade?.selected ?? [])
  const thinking = answer?.thinking?.trim()
  const outcome: Outcome = state === 'dismissed' ? 'skipped' : dontKnow ? 'unknown' : !grade ? 'checking' : grade.correct ? 'correct' : 'wrong'
  const confidence = answer && !answer.dontKnow && 'confidence' in answer ? answer.confidence : null

  return (
    <Card className="gap-3 p-4">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{q.type === 'predict' ? 'Predict' : 'Check'}</span>
        <OutcomeBadge outcome={outcome} />
      </div>
      <Markdown className="text-base font-medium text-foreground">{q.question}</Markdown>
      {q.details && <Markdown className="text-sm text-muted-foreground">{q.details}</Markdown>}
      <ul className="flex flex-col gap-1">
        {q.options.map((o) => {
          const isPicked = picked.includes(o.value)
          const isCorrect = grade?.correctAnswer.includes(o.value) ?? false
          const tint = grade ? (isCorrect ? 'bg-green/10 text-foreground' : isPicked ? 'bg-red/10 text-foreground' : 'text-muted-foreground') : isPicked ? 'bg-selected text-foreground' : 'text-muted-foreground'
          return (
            <li key={o.value} className={cn('flex min-h-8 items-center gap-2 rounded-lg px-2 py-1.5 text-sm', tint)}>
              <span className="flex size-3.5 shrink-0 items-center justify-center">
                {grade && isCorrect ? <Check className="size-3.5 text-green" /> : grade && isPicked ? <X className="size-3.5 text-red" /> : isPicked ? <Check className="size-3.5" /> : null}
              </span>
              <Markdown keepInlineMath className="flex-1 space-y-0">{o.label}</Markdown>
            </li>
          )
        })}
      </ul>
      {(confidence !== null || dontKnow) && (
        <p className="text-xs text-muted-foreground">{dontKnow ? "You said you didn't know." : <>You were <span className="font-mono tabular-nums text-text-secondary">{confidence}%</span> sure.</>}</p>
      )}
      {thinking && <p className="border-l-2 border-border pl-3 text-sm italic text-text-secondary">“{thinking}”</p>}
      {grade && (
        <div>
          <button type="button" onClick={() => setWhy((v) => !v)} aria-expanded={why} className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
            Why <ChevronDown className={cn('size-3 transition-transform duration-160', why && 'rotate-180')} />
          </button>
          {why && <Markdown className="mt-2 text-sm text-text-secondary">{grade.explanation}</Markdown>}
        </div>
      )}
    </Card>
  )
}
