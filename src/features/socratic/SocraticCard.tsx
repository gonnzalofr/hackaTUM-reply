/**
 * ask_socratic v2: a multiple-choice question built on the professor's foundational questions (or a follow-up
 * after a wrong answer), with confidence, "I don't know" and an optional "explain your thinking".
 * After a RIGHT answer the explanation is revealed; after a wrong one nothing is (the follow-up comes next).
 * The card never holds an answer key. OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 */
import { useState } from 'react'
import type { AskCheckAnswer } from '@shared/core'
import { MAX_INPUT_CHARS } from '@shared/core'
import { AskSocraticPublicSchema, type AskSocraticPublic } from '@shared/modes/socratic'
import { Markdown } from '../../components/Markdown'
import { ConfidencePicker } from '../session/cards/ConfidencePicker'
import { JsonCard } from '../session/JsonCard'
import type { ToolCardProps } from '../session/types'
import { cheer } from './encouragement'

export function SocraticCard(props: ToolCardProps) {
  const parsed = AskSocraticPublicSchema.safeParse(props.ui)
  if (!parsed.success) return <JsonCard name={props.name} ui={props.ui} state={props.state} />
  return <SocraticBody {...props} q={parsed.data} />
}

function SocraticBody({ q, state, grade, answer, onAnswer }: ToolCardProps & { q: AskSocraticPublic }) {
  const [picked, setPicked] = useState<string | null>(null)
  const [confidence, setConfidence] = useState<number | null>(null)
  const [thinking, setThinking] = useState('')

  const pending = state === 'pending'
  const answeredValue = answer && !answer.dontKnow && 'values' in answer ? answer.values[0] : grade?.selected[0]
  const thinkingField = thinking.trim() ? { thinking: thinking.trim() } : {}
  const submit = (payload: AskCheckAnswer) => onAnswer(payload)

  const heading =
    q.source === 'foundational' ? `Socratic · Question${q.progress ? ` ${q.progress.index} of ${q.progress.total}` : ''}` : 'Socratic · Follow-up'

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4 text-sm">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-muted-foreground">
        <span>{heading}</span>
        {state === 'dismissed' && <span>Skipped</span>}
      </div>
      {pending && q.source === 'followup' && <p className="text-xs text-text-secondary">{cheer('followup_open', q.question)}</p>}
      <Markdown className="font-medium text-foreground">{q.question}</Markdown>

      <ul className="space-y-1.5">
        {q.options.map((o) => {
          const isPicked = pending ? picked === o.value : answeredValue === o.value
          let tone = 'border-border bg-card'
          if (grade?.correct) tone = isPicked ? 'border-green/60 bg-green/10' : 'border-border bg-card opacity-70'
          else if (grade) tone = isPicked ? 'border-yellow/60 bg-yellow/10' : 'border-border bg-card'
          else if (isPicked) tone = 'border-foreground bg-background'
          return (
            <li key={o.value}>
              <button
                type="button"
                disabled={!pending}
                aria-pressed={isPicked}
                onClick={() => setPicked(o.value)}
                className={`flex w-full items-start gap-2 rounded-md border px-3 py-2 text-left ${tone} ${pending ? 'hover:border-line-strong' : 'cursor-default'}`}
              >
                <span className={`mt-1 h-3 w-3 shrink-0 rounded-full border ${isPicked ? 'border-foreground bg-foreground' : 'border-line-strong'}`} />
                <Markdown>{o.label}</Markdown>
              </button>
            </li>
          )
        })}
      </ul>

      {pending && (
        <div className="space-y-2">
          <ConfidencePicker value={confidence} onChange={setConfidence} />
          <textarea
            value={thinking}
            onChange={(e) => setThinking(e.target.value)}
            rows={2}
            maxLength={MAX_INPUT_CHARS}
            placeholder="Explain your thinking (optional)"
            className="w-full rounded-md border border-line-strong p-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={picked === null || confidence === null}
              onClick={() => submit({ dontKnow: false, values: [picked!], confidence: confidence ?? 0, ...thinkingField })}
              className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-40"
            >
              Submit answer
            </button>
            <button
              type="button"
              onClick={() => submit({ dontKnow: true, ...thinkingField })}
              className="rounded-md border border-line-strong px-3 py-1.5 text-sm text-text-secondary hover:border-line-strong"
            >
              I don't know
            </button>
          </div>
        </div>
      )}

      {state === 'answered' && (
        <div className="space-y-1 border-t border-border pt-2">
          {answer?.dontKnow && <p className="text-xs text-muted-foreground">You said you don't know. That's fine: let's take a smaller step.</p>}
          {answer && !answer.dontKnow && 'confidence' in answer && <p className="text-xs text-muted-foreground">Your confidence: {answer.confidence}%</p>}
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
