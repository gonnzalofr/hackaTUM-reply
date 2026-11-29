/**
 * The bottom dock: one floating surface where the student always answers. It shows the composer, or, while a question
 * is open, the question itself (stem, options with number-key hints, "I don't know", confidence, the thinking field,
 * Submit); "I don't know" is always offered but needs the student to say where they are stuck (answer.ts); in Practice, the answer panel while a problem is open and "Next problem" once it is concluded.
 * What it shows is decided by `dockState` (dock.ts).
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, Send } from 'lucide-react'
import { AskCheckPublicSchema, type AnswerPayload, MAX_INPUT_CHARS } from '@shared/core'
import { AskSocraticPublicSchema, EXPLAIN_MAX_CHARS } from '@shared/modes/socratic'
import { Markdown } from '@/components/Markdown'
import { Button } from '@/components/ui/button'
import { ConfidenceSlider } from '@/components/ui/confidence-slider'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { Row } from '@/components/ui/row'
import { Hint } from '@/components/ui/tooltip'
import { Textarea } from '@/components/ui/textarea'
import { stepStop } from '@/lib/confidence'
import { cn } from '@/lib/utils'
import { canSubmitCheck, checkAnswer, reasoningOk, reasoningShortfall } from './answer'
import { explainMessage, type DockState } from './dock'
import { DOCK_SURFACE, MOD } from './keys'
import { AttachButton, PhotoChip, PhotoError, type PhotoProps } from './PhotoAttach'
import { photoHandlers, TYPED_MAX_WITH_PHOTO } from './photo'
import { cheer } from '../socratic/encouragement'

export interface DockProps extends PhotoProps {
  state: DockState
  busy: boolean
  draft: string
  onDraft: (v: string) => void
  /** `nodeId` makes the message about that concept (an explanation is about the concept of its answer). */
  onSend: (text?: string, nodeId?: string) => void
  onAnswer: (toolUseId: string, a: AnswerPayload) => void
  onNext: () => void
  /** Socratic: offer "Explain my thinking" beside a Socratic question ('nudge' opens the field); `explainOffer` in dock.ts. */
  explain?: 'none' | 'offer' | 'nudge'
  /** Title of the concept a question is about (from the roadmap), shown in its header. */
  conceptTitle: (nodeId: string) => string | undefined
}

export function Dock(props: DockProps) {
  const { state } = props
  if (state.kind === 'question') {
    if (state.tool === 'ask_check') {
      const q = AskCheckPublicSchema.safeParse(state.ui)
      if (q.success) return <CheckDock key={state.toolUseId} q={q.data} busy={props.busy || props.reading} concept={props.conceptTitle(q.data.nodeId)} onSubmit={(a) => props.onAnswer(state.toolUseId, a)} />
    } else {
      // Socratic questions are multiple choice and answered like a check (one option + confidence, or "I don't know")
      const q = AskSocraticPublicSchema.safeParse(state.ui)
      if (q.success) {
        const asCheck = { type: 'check' as const, nodeId: q.data.nodeId, question: q.data.question, options: q.data.options, multiSelect: false }
        const label = q.data.source === 'followup' ? 'Socratic · Follow-up' : q.data.progress ? `Socratic · Question ${q.data.progress.index} of ${q.data.progress.total}` : 'Socratic'
        return <CheckDock key={state.toolUseId} q={asCheck} label={label} lead={q.data.source === 'followup' ? cheer('followup_open', q.data.question) : undefined} busy={props.busy || props.reading} concept={props.conceptTitle(q.data.nodeId)} onSubmit={(a) => props.onAnswer(state.toolUseId, a)} explain={props.explain && props.explain !== 'none' ? { nudge: props.explain === 'nudge', onExplain: (text) => { const m = explainMessage(text, q.data.nodeId); props.onSend(m.text, m.nodeId) } } : undefined} />
      }
    }
    // A question whose payload does not parse: answer it with "I don't know" so the session is never stuck.
    return (
      <div className={cn(DOCK_SURFACE, 'flex items-center justify-between gap-3 p-3')}>
        <p className="text-sm text-muted-foreground">This question could not be shown.</p>
        <Button disabled={props.busy || props.reading} onClick={() => props.onAnswer(state.toolUseId, { dontKnow: true })}>Skip it</Button>
      </div>
    )
  }
  if (state.kind === 'practice-answer') return <PracticeAnswerDock {...props} />
  return <Composer {...props} lead={state.kind === 'next-problem' ? <Button variant="primary" disabled={props.busy || props.reading} onClick={props.onNext}>Next problem</Button> : undefined} />
}

// --- shared pieces ------------------------------------------------------------------------------------------------

/** Keys that must reach a text field untouched. */
function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' || el.isContentEditable)
}

function DockHeader({ label, concept }: { label: string; concept?: string }) {
  return (
    <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
      {label}
      {concept && <span className="text-text-quaternary"> · </span>}
      {concept && <span className="normal-case tracking-normal">{concept}</span>}
    </p>
  )
}

function SubmitButton({ disabled, onClick, label = 'Submit' }: { disabled: boolean; onClick: () => void; label?: string }) {
  return (
    <Button variant="primary" disabled={disabled} onClick={onClick}>
      {label}
      <KbdGroup className="ml-0.5 opacity-80">
        <Kbd className="bg-transparent text-primary-foreground">{MOD}</Kbd>
        <Kbd className="bg-transparent text-primary-foreground">↵</Kbd>
      </KbdGroup>
    </Button>
  )
}

/** The confidence slider as a student-driven control: dimmed and required until moved (nothing is preselected on purpose). */
function Confidence({ index, touched, onMove, dontKnow }: { index: number; touched: boolean; onMove: (i: number) => void; dontKnow: boolean }) {
  return (
    <div className={cn('transition-opacity duration-160', !touched && !dontKnow && 'opacity-60')} onPointerDown={() => onMove(index)}>
      <ConfidenceSlider index={index} onIndexChange={onMove} dontKnow={dontKnow} />
    </div>
  )
}

/** The student's reasoning. Optional beside an answer ("Why this answer?"), required with "I don't know" (where they get stuck). */
function ThinkingField({ value, onChange, required, disabled, inputRef, label, maxLength = MAX_INPUT_CHARS }: { value: string; onChange: (v: string) => void; required: boolean; disabled?: boolean; inputRef?: React.Ref<HTMLTextAreaElement>; /** Replaces the "Why this answer?" label (Explain my thinking). */ label?: string; maxLength?: number }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-text-secondary">
        {label ?? (required ? 'Where do you get stuck? Walk through what you tried.' : 'Why this answer?')}
        {!required && <span className="font-normal text-text-quaternary"> · optional</span>}
      </label>
      <Textarea
        maxLength={maxLength}
        id={id}
        ref={inputRef}
        size="sm"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        placeholder={required ? 'What did you try, and at which step did it stop making sense?' : 'A line on how you got there helps the tutor help you.'}
        aria-required={required}
        className="[&_textarea]:min-h-14 [&_textarea]:resize-none"
      />
    </div>
  )
}

/** What is still missing before Submit works, as a quiet hint next to it. */
function missing(dontKnow: boolean, text: string, hasAnswer: boolean, confidenceTouched: boolean): string {
  if (dontKnow) {
    if (reasoningOk(text)) return ''
    const n = reasoningShortfall(text)
    return n > 0 ? `Say where you are stuck to continue · ${n} more characters` : 'Say where you are stuck to continue · a few more words'
  }
  return hasAnswer && !confidenceTouched ? 'Set your confidence to submit' : ''
}

/** The footer of a question: what is still missing, and Submit. */
function QuestionFooter({ hint, canSubmit, onSubmit, left }: { hint: string; canSubmit: boolean; onSubmit: () => void; left?: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      {left}
      <span className="ml-auto text-xs text-muted-foreground" aria-live="polite">{hint}</span>
      <SubmitButton disabled={!canSubmit} onClick={onSubmit} />
    </div>
  )
}

// --- ask_check ----------------------------------------------------------------------------------------------------

function CheckDock({ q, label, lead, busy, concept, onSubmit, explain }: { q: ReturnType<typeof AskCheckPublicSchema.parse>; label?: string; /** A short encouraging line under the header (a Socratic follow-up). */ lead?: string; busy: boolean; concept?: string; onSubmit: (a: AnswerPayload) => void; /** Socratic question after a wrong answer: the optional "Explain my thinking" about that answer. */ explain?: { nudge: boolean; onExplain: (text: string) => void } }) {
  const [picked, setPicked] = useState<string[]>([])
  const [dontKnow, setDontKnow] = useState(false)
  const [conf, setConf] = useState(2)
  const [touched, setTouched] = useState(false)
  const [thinking, setThinking] = useState('')
  const thinkingRef = useRef<HTMLTextAreaElement>(null)
  const [explaining, setExplaining] = useState(explain?.nudge ?? false)
  const [explanation, setExplanation] = useState('')

  const pick = (value: string) => {
    setDontKnow(false)
    setPicked((p) => (q.multiSelect ? (p.includes(value) ? p.filter((v) => v !== value) : [...p, value]) : [value]))
  }
  const move = (i: number) => {
    setConf(i)
    setTouched(true)
  }
  const toggleDontKnow = () => {
    setDontKnow((v) => !v)
    setPicked([])
  }
  const draft = { busy, dontKnow, picked, confidenceTouched: touched, confidenceIndex: conf, thinking }
  const canSubmit = canSubmitCheck(draft)
  const submit = () => {
    const a = checkAnswer(draft)
    if (a) onSubmit(a)
  }
  // Choosing "I don't know" leads straight to the field it requires.
  useEffect(() => {
    if (dontKnow) thinkingRef.current?.focus()
  }, [dontKnow])

  const latest = useRef({ pick, move, submit, conf, toggleDontKnow })
  useEffect(() => {
    latest.current = { pick, move, submit, conf, toggleDontKnow }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const L = latest.current
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault()
        L.submit()
        return
      }
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === '0') L.toggleDontKnow()
      else if (/^[1-9]$/.test(e.key) && Number(e.key) <= q.options.length) L.pick(q.options[Number(e.key) - 1]!.value)
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        // The slider handles its own arrows when focused; elsewhere they move it too.
        if ((e.target as HTMLElement | null)?.tagName === 'INPUT') return
        e.preventDefault()
        L.move(stepStop(L.conf, e.key))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [q.options])

  return (
    <div className={cn(DOCK_SURFACE, 'flex flex-col gap-3 p-4')}>
      <DockHeader label={label ?? (q.type === 'predict' ? 'Predict' : 'Check')} concept={concept} />
      {lead && <p className="text-xs text-text-secondary">{lead}</p>}
      <Markdown className="text-base font-medium text-foreground">{q.question}</Markdown>
      {q.details && <Markdown className="text-sm text-muted-foreground">{q.details}</Markdown>}
      <div className="flex flex-col gap-0.5" role={q.multiSelect ? 'group' : 'radiogroup'} aria-label="Answer options">
        {q.options.map((o, i) => {
          const on = picked.includes(o.value)
          return (
            <Row key={o.value} size="md" selected={on} role={q.multiSelect ? 'checkbox' : 'radio'} aria-checked={on} onClick={() => pick(o.value)} className="h-auto min-h-8 items-start py-1.5">
              <Kbd className="mt-px">{i + 1}</Kbd>
              <Markdown className="flex-1 space-y-0 text-sm">{o.label}</Markdown>
              {on && <Check className="mt-0.5 text-foreground" />}
            </Row>
          )
        })}
        <Row size="md" selected={dontKnow} role={q.multiSelect ? 'checkbox' : 'radio'} aria-checked={dontKnow} onClick={toggleDontKnow} className="text-muted-foreground">
          <Kbd>0</Kbd>
          <span className="flex-1">I don't know</span>
          {dontKnow && <Check className="text-foreground" />}
        </Row>
      </div>
      <Confidence index={conf} touched={touched} onMove={move} dontKnow={dontKnow} />
      <ThinkingField value={thinking} onChange={setThinking} required={dontKnow} inputRef={thinkingRef} />
      {explain && explaining && (
        <div className="flex flex-col gap-1.5">
          {explain.nudge && <p className="text-xs text-text-secondary">Two misses in a row. A line on how you are thinking helps the tutor pick a better next question.</p>}
          <ThinkingField value={explanation} onChange={setExplanation} required={false} maxLength={EXPLAIN_MAX_CHARS} label="How were you thinking about your last answer?" />
          <Button disabled={busy || explanation.trim().length === 0} onClick={() => explain.onExplain(explanation.trim())} className="self-end">
            Send my thinking
          </Button>
        </div>
      )}
      <QuestionFooter
        hint={missing(dontKnow, thinking, picked.length > 0, touched)}
        canSubmit={canSubmit}
        onSubmit={submit}
        left={explain && !explaining ? <Button variant="ghost" disabled={busy} onClick={() => setExplaining(true)}>Explain my thinking</Button> : undefined}
      />
    </div>
  )
}

// --- composer and Practice ----------------------------------------------------------------------------------------

function Composer({ busy, draft, onDraft, onSend, lead, photo, onPhoto, reading, photoError }: DockProps & { lead?: ReactNode }) {
  const has = draft.trim().length > 0 || photo !== null
  const locked = busy || reading
  return (
    <div
      className={cn(DOCK_SURFACE, 'p-1 focus-within:shadow-[inset_0_0_0_1px_var(--hairline-strong),var(--shadow-floating)]')}
      {...photoHandlers(onPhoto, locked)}
    >
      {photo && <PhotoChip key={photo.previewUrl} file={photo.file} previewUrl={photo.previewUrl} reading={reading} onRemove={() => onPhoto(null)} />}
      <Textarea
        maxLength={photo ? TYPED_MAX_WITH_PHOTO : MAX_INPUT_CHARS}
        unstyled
        className="w-full [&_textarea]:min-h-11 [&_textarea]:resize-none"
        value={draft}
        disabled={locked}
        onChange={(e) => onDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            onSend()
          }
        }}
        placeholder={busy ? 'The tutor is working…' : photo ? 'Add a note about your photo (optional)…' : 'Ask or reply…'}
        aria-label="Message"
      />
      <PhotoError message={photoError} />
      <div className="flex items-center justify-between gap-2 px-1.5 pb-1">
        <div className="flex min-w-0 items-center gap-2">
          <AttachButton onPhoto={onPhoto} disabled={locked} />
          {lead}
          <span className="truncate text-xs text-text-quaternary">Enter to send · Shift+Enter for a new line</span>
        </div>
        <Hint label="Send" shortcut={['↵']}>
          <Button size="icon-sm" variant={has ? 'primary' : 'ghost'} aria-label="Send" disabled={locked || !has} onClick={() => onSend()}>
            <Send />
          </Button>
        </Hint>
      </div>
    </div>
  )
}

// The working field is the session's shared draft, so a send that never reached the server comes back into it.
function PracticeAnswerDock({ busy, draft, onDraft, onSend, photo, onPhoto, reading, photoError }: DockProps) {
  const has = draft.trim().length > 0 || photo !== null
  const locked = busy || reading
  const send = () => {
    if (!has || locked) return
    onSend() // sends the draft (and the attached photo) and clears it; a failed send restores it
  }
  return (
    <div className={cn(DOCK_SURFACE, 'flex flex-col gap-2 p-3')} {...photoHandlers(onPhoto, locked)}>
      <DockHeader label="Practice · your working" />
      {photo && <PhotoChip key={photo.previewUrl} file={photo.file} previewUrl={photo.previewUrl} reading={reading} onRemove={() => onPhoto(null)} />}
      <Textarea
        maxLength={photo ? TYPED_MAX_WITH_PHOTO : MAX_INPUT_CHARS}
        autoFocus
        value={draft}
        disabled={locked}
        onChange={(e) => onDraft(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault()
            send()
          }
        }}
        className="[&_textarea]:resize-none"
        placeholder="Write your working and your answer. Stuck? Say where, and ask for a hint."
        aria-label="Your working"
      />
      <PhotoError message={photoError} />
      <div className="flex items-center justify-between">
        <AttachButton onPhoto={onPhoto} disabled={locked} />
        <SubmitButton disabled={!has || locked} onClick={send} label="Send" />
      </div>
    </div>
  )
}
