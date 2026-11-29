/**
 * Demo entry (/): brand and pitch on the left, "Continue as" on the right. No sign-in: each persona row sets that user
 * and opens its home. The page has no top bar; the sandbox pill sits in the corner of the persona panel. The orb
 * loops through its moods (orb-cycle.ts).
 */
import { ArrowRight, CircleHelp, FileText, Shapes } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { User } from '@shared/core'
import { Orb } from '@/components/brand/Orb'
import { useOrbCycle } from '@/components/brand/orb-cycle'
import { Symbol } from '@/components/brand/Logo'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { describeEnterError } from '../lib/demo-access'
import { useUser } from '../lib/user-state'

const PITCH =
  'Teachers upload a lecture and agree a roadmap with an AI. Every student prepares before the lecture with an AI tutor, then practises on past exams afterwards.'

const MODES = [
  { icon: Shapes, name: 'Visual', line: 'Explanations you can play with.' },
  { icon: CircleHelp, name: 'Socratic', line: 'Questions that find the exact gap.' },
  { icon: FileText, name: 'Practice', line: 'Past exams, hints that never give the answer.' },
] as const

const TEACHER_NOTE = 'See class readiness, review the Socratic report, draft a lesson plan.'

/** "Prof. Müller" -> "M", "Alex" -> "A": the initial of the last word of the name. */
const initialOf = (name: string) => (name.trim().split(/\s+/).pop() ?? name).charAt(0).toUpperCase()

/** The profile pill ("Strong", "Struggling") and the description, from the seeded persona data. */
function personaLine(u: User): { tag: string | null; note: string } {
  const persona = typeof u.profile.persona === 'string' ? u.profile.persona : null
  const note = typeof u.profile.note === 'string' ? u.profile.note : null
  return {
    tag: persona ? persona.charAt(0).toUpperCase() + persona.slice(1) : null,
    note: note ?? (u.role === 'teacher' ? TEACHER_NOTE : ''),
  }
}

function PersonaRow({ user, onPick }: { user: User; onPick: (u: User) => void }) {
  const { tag, note } = personaLine(user)
  return (
    <Card
      interactive
      render={<button type="button" onClick={() => onPick(user)} />}
      className="group w-full flex-row items-center gap-3 px-3.5 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-selected font-semibold text-sm text-foreground surface-ring"
      >
        {initialOf(user.name)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2 font-semibold text-sm text-foreground">
          {user.name}
          {tag && <Chip size="sm">{tag}</Chip>}
        </span>
        {note && <span className="text-muted-foreground text-xs leading-snug">{note}</span>}
      </span>
      <ArrowRight
        aria-hidden
        className="size-3.5 shrink-0 text-text-quaternary transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-foreground"
      />
    </Card>
  )
}

function Group({ label, users, onPick }: { label: string; users: User[]; onPick: (u: User) => void }) {
  if (users.length === 0) return null
  return (
    <section className="mb-5 last:mb-0">
      <h3 className="mb-1 flex h-6 items-center pl-0.5 font-medium text-muted-foreground text-xs">{label}</h3>
      <div className="flex flex-col gap-2">
        {users.map((u) => (
          <PersonaRow key={u.id} user={u} onPick={onPick} />
        ))}
      </div>
    </section>
  )
}

export function EntryPage() {
  const { users, status, setUserId, reload } = useUser()
  const navigate = useNavigate()
  const orbMood = useOrbCycle()
  const pick = (u: User) => {
    setUserId(u.id)
    navigate(u.role === 'teacher' ? '/teacher' : '/student')
  }
  return (
    <main className="flex min-h-dvh flex-col bg-background text-foreground min-[900px]:flex-row">
      <section className="relative flex flex-col justify-center px-8 py-24 min-[900px]:w-5/9 min-[900px]:py-0 min-[900px]:pr-10 min-[900px]:pl-24">
        <div aria-hidden className="bloom pointer-events-none absolute inset-x-0 -top-28 h-[680px]" />
        <Link to="/" aria-label="Vitruvian" className="absolute top-[22px] left-8 inline-flex items-center gap-2">
          <Symbol size={16} />
          <span className="font-semibold text-sm tracking-[-0.035em]">Vitruvian</span>
        </Link>
        <div className="relative max-w-[560px]">
          <Orb mood={orbMood} size={300} scale={0.26} className="relative -mt-8 -mb-7 -ml-10" />
          <h1 className="relative font-semibold text-5xl leading-[1.1] tracking-[-0.035em] md:text-6xl">Prepare to learn.</h1>
          <p className="relative mt-[18px] max-w-[520px] text-lg text-text-secondary">{PITCH}</p>
          <ul className="relative mt-8 max-w-[520px] border-border border-t">
            {MODES.map(({ icon: Icon, name, line }) => (
              <li key={name} className="flex h-11 items-center gap-3 border-border border-b text-muted-foreground text-sm">
                <Icon aria-hidden className="size-4 shrink-0 text-text-secondary" strokeWidth={1.5} />
                <b className="w-[72px] shrink-0 font-semibold text-foreground">{name}</b>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="relative m-2 flex flex-1 flex-col rounded-xl bg-card surface-ring min-[900px]:ml-0">
        <div className="flex h-12 shrink-0 items-center justify-end px-4">
          <DemoCorner />
        </div>
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center px-4 pt-6 pb-16 min-[900px]:px-0 min-[900px]:pt-0">
          <h2 className="font-semibold text-2xl">Continue as</h2>
          <p className="mt-0.5 mb-6 text-muted-foreground text-sm">No sign-in in the demo. Pick who you want to be.</p>
          {status === 'ready' && (
            <>
              <Group label="Teacher" users={users.filter((u) => u.role === 'teacher')} onPick={pick} />
              <Group label="Students" users={users.filter((u) => u.role === 'student')} onPick={pick} />
            </>
          )}
          {status === 'loading' && (
            <p role="status" className="text-muted-foreground text-sm">
              Loading…
            </p>
          )}
          {status === 'error' && (
            <p role="alert" className="text-destructive-foreground text-sm">
              The server did not answer.{' '}
              <button type="button" onClick={reload} className="underline">
                Try again
              </button>
            </p>
          )}
          <Link to="/visuals" className="mt-8 text-muted-foreground text-sm underline hover:text-foreground">
            Browse the visual library
          </Link>
        </div>
      </section>
    </main>
  )
}

/** The sandbox pill and, in the public demo, Reset (the server's limit messages point the visitor at it). */
function DemoCorner() {
  const { demo, reset } = useUser()
  const [resetting, setResetting] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)
  if (!demo) return null
  const doReset = async () => {
    if (resetting || !window.confirm('Reset the demo? Your conversations and progress in this sandbox are cleared.')) return
    setResetting(true)
    setResetError(null)
    try {
      await reset()
    } catch (err) {
      setResetError(describeEnterError(err))
    } finally {
      setResetting(false)
    }
  }
  return (
    <div className="flex items-center gap-3 text-xs">
      {resetError && <span role="alert" className="text-destructive-foreground">{resetError}</span>}
      {demo.tier === 'demo' && ( // the presenter works on the canonical users, which a reset does not touch
        <button type="button" onClick={() => void doReset()} disabled={resetting} className="text-muted-foreground underline hover:text-foreground disabled:opacity-50">
          Reset demo
        </button>
      )}
      <Chip className="bg-surface-2 text-foreground">{demo.tier === 'presenter' ? 'Presenter' : 'Demo sandbox'}</Chip>
    </div>
  )
}
