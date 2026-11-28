/**
 * ask_check: options, "I don't know", confidence, optional reasoning; after the server grades the answer the
 * explanation and the correct option(s) are revealed (`grade`). Before that the card never holds an answer key.
 */
import { useState } from 'react'
import { AskCheckPublicSchema, type AskCheckAnswer, type AskCheckPublic } from '@shared/core'
import { Markdown } from '../../../components/Markdown'
import { JsonCard } from '../JsonCard'
import type { ToolCardProps } from '../types'
import { ConfidencePicker } from './ConfidencePicker'

export function AskCheckCard(props: ToolCardProps) {
  const parsed = AskCheckPublicSchema.safeParse(props.ui)
  if (!parsed.success) return <JsonCard name={props.name} ui={props.ui} state={props.state} />
  return <AskCheckBody {...props} q={parsed.data} />
}

function AskCheckBody({ q, ...props }: ToolCardProps & { q: AskCheckPublic }) {
  const { state, grade, answer, onAnswer } = props

  const [picked, setPicked] = useState<string[]>([])
  const [confidence, setConfidence] = useState<number | null>(null)
  const [thinking, setThinking] = useState('')

  const answeredValues = answer && !answer.dontKnow && 'values' in answer ? answer.values : grade?.selected ?? []
  const dontKnow = answer?.dontKnow === true
  const pending = state === 'pending'

  function toggle(value: string) {
    setPicked((p) => (q.multiSelect ? (p.includes(value) ? p.filter((v) => v !== value) : [...p, value]) : [value]))
  }

  const submit = (payload: AskCheckAnswer) => onAnswer(payload)

  const thinkingField = thinking.trim() ? { thinking: thinking.trim() } : {}

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 text-sm">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-slate-500">
        <span>{q.type === 'predict' ? 'Predict' : 'Check'}</span>
        {state === 'dismissed' && <span>Skipped</span>}
      </div>
      <Markdown className="font-medium text-slate-900">{q.question}</Markdown>
      {q.details && <Markdown className="text-slate-600">{q.details}</Markdown>}

      <ul className="space-y-1.5">
        {q.options.map((o) => {
          const isPicked = pending ? picked.includes(o.value) : answeredValues.includes(o.value)
          const isCorrect = grade?.correctAnswer.includes(o.value) ?? false
          let tone = 'border-slate-200 bg-white'
          if (grade) tone = isCorrect ? 'border-emerald-400 bg-emerald-50' : isPicked ? 'border-rose-400 bg-rose-50' : 'border-slate-200 bg-white opacity-70'
          else if (isPicked) tone = 'border-slate-900 bg-slate-50'
          return (
            <li key={o.value}>
              <button
                type="button"
                disabled={!pending}
                aria-pressed={isPicked}
                onClick={() => toggle(o.value)}
                className={`flex w-full items-start gap-2 rounded-md border px-3 py-2 text-left ${tone} ${pending ? 'hover:border-slate-500' : 'cursor-default'}`}
              >
                <span className={`mt-1 h-3 w-3 shrink-0 border ${q.multiSelect ? 'rounded-sm' : 'rounded-full'} ${isPicked ? 'border-slate-900 bg-slate-900' : 'border-slate-400'}`} />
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
            placeholder="Your reasoning (optional)"
            className="w-full rounded-md border border-slate-300 p-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={picked.length === 0 || confidence === null}
              onClick={() => submit({ dontKnow: false, values: picked, confidence: confidence ?? 0, ...thinkingField })}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
            >
              Submit answer
            </button>
            <button
              type="button"
              onClick={() => submit({ dontKnow: true, ...thinkingField })}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:border-slate-500"
            >
              I don't know
            </button>
          </div>
        </div>
      )}

      {state === 'answered' && (
        <div className="space-y-1 border-t border-slate-100 pt-2">
          {dontKnow && <p className="text-xs text-slate-500">You said you don't know.</p>}
          {answer && !answer.dontKnow && 'confidence' in answer && <p className="text-xs text-slate-500">Your confidence: {answer.confidence}%</p>}
          {grade ? (
            <>
              <p className={`font-medium ${grade.correct ? 'text-emerald-700' : 'text-rose-700'}`}>{grade.correct ? 'Correct' : 'Not quite'}</p>
              <Markdown className="text-slate-700">{grade.explanation}</Markdown>
            </>
          ) : (
            <p className="text-xs text-slate-500">Checking your answer…</p>
          )}
        </div>
      )}
    </div>
  )
}
