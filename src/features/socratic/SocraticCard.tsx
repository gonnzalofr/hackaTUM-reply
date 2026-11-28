/**
 * ask_socratic: free-recall answer box with the confidence picker (AskSocraticAnswerSchema). Minimal on purpose:
 * the socratic owner restyles it; the answer contract and the pending/answered/dismissed states stay as they are.
 */
import { useState } from 'react'
import { AskSocraticPublicSchema, type AskSocraticPublic } from '@shared/modes/socratic'
import { Markdown } from '../../components/Markdown'
import { ConfidencePicker } from '../session/cards/ConfidencePicker'
import { JsonCard } from '../session/JsonCard'
import type { ToolCardProps } from '../session/types'

export function SocraticCard(props: ToolCardProps) {
  const parsed = AskSocraticPublicSchema.safeParse(props.ui)
  if (!parsed.success) return <JsonCard name={props.name} ui={props.ui} state={props.state} />
  return <SocraticBody {...props} q={parsed.data} />
}

function SocraticBody({ q, state, answer, onAnswer }: ToolCardProps & { q: AskSocraticPublic }) {
  const [text, setText] = useState('')
  const [confidence, setConfidence] = useState<number | null>(null)
  const [showHint, setShowHint] = useState(false)
  const answeredText = answer && !answer.dontKnow && 'text' in answer ? answer.text : null

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 text-sm">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-slate-500">
        <span>{q.type === 'predict' ? 'Socratic · Predict' : 'Socratic · Check'}</span>
        {state === 'dismissed' && <span>Skipped</span>}
      </div>
      <Markdown className="font-medium text-slate-900">{q.question}</Markdown>
      {state === 'pending' && (
        <div className="space-y-2">
          {q.hint &&
            (showHint ? (
              <Markdown className="rounded-md bg-amber-50 p-2 text-slate-700">{q.hint}</Markdown>
            ) : (
              <button type="button" onClick={() => setShowHint(true)} className="text-xs text-slate-500 underline">
                Show a hint
              </button>
            ))}
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder="Answer in your own words"
            className="w-full rounded-md border border-slate-300 p-2 text-sm"
          />
          <ConfidencePicker value={confidence} onChange={setConfidence} />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!text.trim() || confidence === null}
              onClick={() => onAnswer({ dontKnow: false, text: text.trim(), confidence: confidence ?? 0 })}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
            >
              Submit answer
            </button>
            <button
              type="button"
              onClick={() => onAnswer({ dontKnow: true })}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:border-slate-500"
            >
              I don't know
            </button>
          </div>
        </div>
      )}
      {state === 'answered' && (
        <p className="border-t border-slate-100 pt-2 text-slate-700">
          {answeredText ?? (answer?.dontKnow ? "You said you don't know." : 'Answered.')}
          {answer && !answer.dontKnow && 'confidence' in answer && <span className="ml-2 text-xs text-slate-500">({answer.confidence}% sure)</span>}
        </p>
      )}
    </div>
  )
}
