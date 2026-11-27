/**
 * Kai's notes: what Kai understands so far (the key-claim checklist) and what happened
 * to the wrong belief Kai started with. Answers appear only once the server reveals them.
 * OWNER: Teammate B.
 */
import type { Assessment } from '../types/contracts'
import { ClaimList } from './ClaimList'

export function KaiAvatar() {
  return (
    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-amber-400 text-sm font-bold text-amber-950">
      K
    </span>
  )
}

const BELIEF = {
  reinforced: { cls: 'border-orange-300 bg-orange-50 text-orange-950', word: 'Still believes this, and you agreed' },
  unresolved: { cls: 'border-slate-300 bg-slate-50 text-slate-800', word: 'Still believes this' },
  corrected: { cls: 'border-emerald-300 bg-emerald-50 text-emerald-950', word: 'You set Kai straight' },
} as const

export function KaiNotes({ assessment: a }: { assessment: Assessment }) {
  const b = BELIEF[a.belief.status]
  const others = a.misconceptions.filter((m) => m.id !== a.belief.misconceptionId)
  const understood = a.claims.filter((c) => c.status === 'covered').length
  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold text-slate-900">Kai’s notes</h3>
        <span className="text-sm tabular-nums text-slate-500">
          Kai gets {understood}/{a.claims.length} key ideas
        </span>
      </div>

      <div className={`rounded-lg border px-3 py-2 text-sm ${b.cls}`}>
        <p className="text-xs font-semibold uppercase tracking-wide">Kai’s mistake · {b.word}</p>
        <p className={`mt-0.5 ${a.belief.status === 'corrected' ? 'line-through decoration-2' : ''}`}>{a.belief.text}</p>
        {a.belief.correction && <p className="mt-1">{a.belief.correction}</p>}
      </div>

      <ClaimList claims={a.claims} />

      {others.map((m) => (
        <div key={m.id} className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-sm text-orange-900">
          <p><span className="font-semibold">You taught Kai something wrong:</span> {m.text}</p>
          {m.correction && <p className="mt-1">{m.correction}</p>}
        </div>
      ))}
    </div>
  )
}
