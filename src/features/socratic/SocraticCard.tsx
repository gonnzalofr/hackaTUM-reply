/**
 * ask_socratic v2: a multiple-choice question built on the professor's foundational questions (or a follow-up
 * after a wrong answer). An open question is answered in the dock (Dock.tsx: options, confidence, "I don't know",
 * thinking), so this card is only the record of an answered or skipped one. After a RIGHT answer the explanation is revealed; after a wrong one nothing is (the follow-up comes next).
 * The card never holds an answer key. OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 */
import { AskSocraticPublicSchema, type AskSocraticPublic } from '@shared/modes/socratic'
import { Markdown } from '../../components/Markdown'
import { JsonCard } from '../session/JsonCard'
import type { ToolCardProps } from '../session/types'
import { cheer } from './encouragement'

export function SocraticCard(props: ToolCardProps) {
  const parsed = AskSocraticPublicSchema.safeParse(props.ui)
  if (!parsed.success) return <JsonCard name={props.name} ui={props.ui} state={props.state} />
  return <SocraticBody {...props} q={parsed.data} />
}

function SocraticBody({ q, state, grade, answer }: ToolCardProps & { q: AskSocraticPublic }) {
  const answeredValue = answer && !answer.dontKnow && 'values' in answer ? answer.values[0] : grade?.selected[0]
  const thinking = answer?.thinking?.trim()

  const heading =
    q.source === 'foundational' ? `Socratic · Question${q.progress ? ` ${q.progress.index} of ${q.progress.total}` : ''}` : 'Socratic · Follow-up'

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4 text-sm">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-muted-foreground">
        <span>{heading}</span>
        {state === 'dismissed' && <span>Skipped</span>}
      </div>
      <Markdown className="font-medium text-foreground">{q.question}</Markdown>

      <ul className="space-y-1.5">
        {q.options.map((o) => {
          const isPicked = answeredValue === o.value
          let tone = 'border-border bg-card'
          if (grade?.correct) tone = isPicked ? 'border-green/60 bg-green/10' : 'border-border bg-card opacity-70'
          else if (grade) tone = isPicked ? 'border-yellow/60 bg-yellow/10' : 'border-border bg-card'
          else if (isPicked) tone = 'border-foreground bg-background'
          return (
            <li key={o.value}>
              <button
                type="button"
                disabled
                aria-pressed={isPicked}
                className={`flex w-full cursor-default items-center gap-2 rounded-md border px-3 py-2 text-left ${tone}`}
              >
                <span className={`h-3 w-3 shrink-0 rounded-full border ${isPicked ? 'border-foreground bg-foreground' : 'border-line-strong'}`} />
                <Markdown keepInlineMath>{o.label}</Markdown>
              </button>
            </li>
          )
        })}
      </ul>

      {state === 'answered' && (
        <div className="space-y-1 border-t border-border pt-2">
          {answer?.dontKnow && <p className="text-xs text-muted-foreground">You said you don't know. That's fine: let's take a smaller step.</p>}
          {answer && !answer.dontKnow && 'confidence' in answer && <p className="text-xs text-muted-foreground">Your confidence: {answer.confidence}%</p>}
          {thinking && <p className="border-l-2 border-border pl-3 text-sm italic text-text-secondary">“{thinking}”</p>}
          {grade ? (
            grade.correct ? (
              <>
                <p className="font-medium text-success-foreground">Correct</p>
                <p className="text-text-secondary">{cheer(q.source === 'followup' ? 'right_followup' : 'right', q.question)}</p>
                <Markdown className="text-text-secondary">{grade.explanation}</Markdown>
              </>
            ) : (
              <>
                <p className="font-medium text-warning-foreground">Not quite yet. Let's look at it from another angle.</p>
                {!answer?.dontKnow && <p className="text-text-secondary">{cheer(q.source === 'followup' ? 'wrong_followup' : 'wrong', q.question)}</p>}
              </>
            )
          ) : (
            <p className="text-xs text-muted-foreground">Checking your answer…</p>
          )}
        </div>
      )}
    </div>
  )
}
