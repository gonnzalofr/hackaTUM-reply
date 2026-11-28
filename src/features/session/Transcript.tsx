/**
 * The transcript: tutor prose with no box (capped at ~72ch), the student's messages as right-aligned bubbles, cards
 * through the frozen ToolCard registry, and mode changes as small centred divider pills. The thinking state is the
 * orb with a shimmering label; after the turn, "Worked for N sec".
 */
import { RotateCw } from 'lucide-react'
import type { AnswerPayload, ModeId, SuggestedAction } from '@shared/core'
import { Markdown } from '@/components/Markdown'
import { Orb } from '@/components/brand/Orb'
import { Button } from '@/components/ui/button'
import { SuggestionButton } from './cards/SuggestModeCard'
import { ToolCard } from './ToolCardRegistry'
import type { TurnError } from './useSession'
import type { Item } from './transcript'

const PILL_LABEL: Array<[RegExp, string]> = [
  [/diagnos|check-?in/i, 'Check-in'],
  [/visual/i, 'Visual'],
  [/socratic/i, 'Socratic'],
  [/practice/i, 'Practice'],
]
/** "Switched to Visual mode" -> "Visual". */
function pillText(raw: string): string {
  return PILL_LABEL.find(([re]) => re.test(raw))?.[1] ?? raw.replace(/^Switched to\s+/i, '').replace(/\s+mode$/i, '')
}

export function DividerPill({ children }: { children: string }) {
  return (
    <div className="flex items-center gap-3 py-1" role="separator">
      <span className="h-px flex-1 bg-border" />
      <span className="rounded-full px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground surface-ring">{children}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  )
}

export function Transcript({
  items,
  busy,
  mode,
  worked,
  canContinue,
  suggestion,
  error,
  onAnswer,
  onSwitchMode,
  onContinue,
  onRetry,
}: {
  items: Item[]
  busy: boolean
  mode: ModeId | null
  worked: { sec: number } | null
  canContinue: boolean
  suggestion: SuggestedAction | null
  error: TurnError | null
  onAnswer: (toolUseId: string, a: AnswerPayload) => void
  onSwitchMode: (m: ModeId, nodeId?: string) => void
  onContinue: () => void
  onRetry: () => void
}) {
  const last = items[items.length - 1]
  const lastBlock = last?.blocks[last.blocks.length - 1]
  const thinking = busy && (!last || last.role !== 'assistant' || !lastBlock || lastBlock.kind === 'tool_card')
  const lastAssistant = [...items].reverse().find((i) => i.role === 'assistant')
  // A session starts in the check-in round, so a transcript that opens with a reply opens under a "Check-in" pill.
  const opensWithCheckIn = items.length > 0 && items[0]!.role !== 'marker'

  return (
    <div className="mx-auto flex w-full max-w-[52rem] flex-col gap-5 px-6 pb-8 pt-6">
      {opensWithCheckIn && <DividerPill>Check-in</DividerPill>}
      {items.map((it) => (
        <ItemView key={it.id} item={it} showWorked={!busy && worked !== null && it === lastAssistant ? worked.sec : null} onAnswer={onAnswer} onSwitchMode={busy ? undefined : onSwitchMode} activeMode={mode ?? undefined} />
      ))}
      {thinking && (
        <div role="status" aria-label="The tutor is thinking" className="flex items-center gap-2.5">
          <Orb size={20} mood="confused" />
          <span className="text-shimmer text-sm font-medium">Thinking…</span>
        </div>
      )}
      {canContinue && !busy && (
        <div>
          <Button variant="ghost" size="sm" onClick={onContinue}>
            Continue
          </Button>
        </div>
      )}
      {suggestion && !busy && <SuggestionButton ui={suggestion} onSwitchMode={onSwitchMode} activeMode={mode ?? undefined} />}
      {error && (
        <div role="alert" className="flex items-center gap-3 text-sm text-destructive-foreground">
          <span className="min-w-0">{error.message}</span>
          {error.retryable && (
            <Button variant="ghost" size="sm" onClick={onRetry} disabled={busy} className="shrink-0 text-foreground">
              <RotateCw /> Retry
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

function ItemView({
  item,
  showWorked,
  onAnswer,
  onSwitchMode,
  activeMode,
}: {
  item: Item
  showWorked: number | null
  onAnswer: (toolUseId: string, a: AnswerPayload) => void
  onSwitchMode?: (mode: ModeId, nodeId?: string) => void
  activeMode?: ModeId
}) {
  if (item.role === 'marker') return <DividerPill>{pillText(item.blocks.map((b) => (b.kind === 'marker' ? b.text : '')).join(' '))}</DividerPill>
  if (item.role === 'user') {
    const text = item.blocks.map((b) => (b.kind === 'text' ? b.text : '')).join('')
    if (!text) return null
    return (
      <div className="flex justify-end">
        <p className="max-w-[80%] whitespace-pre-wrap rounded-xl bg-surface-2 px-3.5 py-2 text-sm text-foreground surface-ring">{text}</p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      {showWorked !== null && <p className="text-xs text-text-quaternary">Worked for {showWorked} sec</p>}
      {item.blocks.map((b, i) => {
        if (b.kind === 'text') return <Markdown key={i} className="max-w-[72ch] text-base text-text-secondary">{b.text}</Markdown>
        if (b.kind === 'marker') return <DividerPill key={i}>{pillText(b.text)}</DividerPill>
        // an open question is answered in the dock; it joins the transcript once answered
        if (b.state === 'pending' && (b.name === 'ask_check' || b.name === 'ask_socratic')) return null
        return (
          <ToolCard
            key={b.toolUseId}
            toolUseId={b.toolUseId}
            name={b.name}
            ui={b.ui}
            state={b.state}
            answer={b.answer}
            grade={b.grade}
            onAnswer={(a) => onAnswer(b.toolUseId, a)}
            onSwitchMode={onSwitchMode}
            activeMode={activeMode}
          />
        )
      })}
    </div>
  )
}
