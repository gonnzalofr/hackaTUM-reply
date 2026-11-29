/**
 * The transcript: tutor prose with no box (capped at ~72ch), the student's messages as right-aligned bubbles, cards
 * through the frozen ToolCard registry, and mode changes as small centred divider pills. The thinking state is the
 * orb with a shimmering label; after the turn, "Worked for N sec".
 */
import { ChevronRight, RotateCw } from 'lucide-react'
import type { AnswerPayload, ModeId, SuggestedAction } from '@shared/core'
import { Markdown } from '@/components/Markdown'
import { Orb } from '@/components/brand/Orb'
import { Button } from '@/components/ui/button'
import { Dialog, DialogPopup, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { SuggestionButton } from './cards/SuggestModeCard'
import { splitPhotoMessage } from './photo'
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
  locked,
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
  /** A reply runs or a photo is being read: no control may start a turn. `busy` alone drives the thinking line. */
  locked: boolean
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
  // The "Check-in" pill opens a transcript whose first message was written in the check-in round (a session opened
  // straight in Visual or Practice has none); the later modes get their pill from the switch markers.
  const opensWithCheckIn = items.length > 0 && items[0]!.role !== 'marker' && items[0]!.mode === 'diagnose'

  return (
    <div className="mx-auto flex w-full max-w-[52rem] flex-col gap-5 px-6 pb-8 pt-6">
      {opensWithCheckIn && <DividerPill>Check-in</DividerPill>}
      {items.map((it) => (
        <ItemView key={it.id} item={it} showWorked={!busy && worked !== null && it === lastAssistant ? worked.sec : null} onAnswer={onAnswer} onSwitchMode={locked ? undefined : onSwitchMode} activeMode={mode ?? undefined} />
      ))}
      {thinking && (
        <div role="status" aria-label="The tutor is thinking" className="flex items-center gap-2.5">
          <Orb size={20} mood="confused" />
          <span className="text-shimmer text-sm font-medium">Thinking…</span>
        </div>
      )}
      {canContinue && !locked && (
        <div>
          <Button variant="ghost" size="sm" onClick={onContinue}>
            Continue
          </Button>
        </div>
      )}
      {suggestion && !locked && <SuggestionButton ui={suggestion} onSwitchMode={onSwitchMode} activeMode={mode ?? undefined} />}
      {error && (
        <div role="alert" className="flex items-center gap-3 text-sm text-destructive-foreground">
          <span className="min-w-0">{error.message}</span>
          {error.retryable && (
            <Button variant="ghost" size="sm" onClick={onRetry} disabled={locked} className="shrink-0 text-foreground">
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
    return <StudentBubble text={text} photoUrl={item.photoUrl} />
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

/** The student's message: the attached image above their words, and what the tutor read off it collapsed under a disclosure. */
function StudentBubble({ text, photoUrl }: { text: string; photoUrl?: string }) {
  const { typed, transcription } = splitPhotoMessage(text)
  return (
    <div className="flex justify-end">
      <div className="flex max-w-[80%] flex-col gap-2 rounded-xl bg-surface-2 px-3.5 py-2 text-sm text-foreground surface-ring">
        {photoUrl && (
          <Dialog>
            <DialogTrigger render={<button type="button" aria-label="Open the attached photo" className="w-fit cursor-zoom-in overflow-hidden rounded-lg surface-ring outline-none focus-visible:ring-2 focus-visible:ring-ring" />}>
              <img src={photoUrl} alt="Photo of my handwritten working" className="max-h-40 max-w-full object-cover" />
            </DialogTrigger>
            <DialogPopup className="max-w-3xl p-2" closeProps={{ className: 'absolute end-3 top-3 bg-popover/80 hover:bg-popover' }}>
              <DialogTitle className="sr-only">Photo of my handwritten working</DialogTitle>
              <img src={photoUrl} alt="Photo of my handwritten working, enlarged" className="max-h-[80vh] w-full rounded-lg object-contain" />
            </DialogPopup>
          </Dialog>
        )}
        {typed && <p className="whitespace-pre-wrap">{typed}</p>}
        {transcription !== null && (
          <details className="group text-xs text-muted-foreground">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <ChevronRight className="size-3 transition-transform group-open:rotate-90" />
              What the tutor read
            </summary>
            <Markdown className="mt-1.5 space-y-1 text-sm text-text-secondary">{transcription}</Markdown>
          </details>
        )}
      </div>
    </div>
  )
}
