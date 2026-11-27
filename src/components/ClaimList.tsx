/** Key-idea checklist (what Kai understands). Uncovered claims show only their non-revealing label. OWNER: Teammate B. */
import type { ClaimResult } from '../types/contracts'

const STYLE = {
  covered: { icon: '✓', cls: 'border-emerald-300 bg-emerald-50 text-emerald-900', word: 'Kai gets it' },
  partial: { icon: '◐', cls: 'border-amber-300 bg-amber-50 text-amber-900', word: 'Kai half gets it' },
  missing: { icon: '✗', cls: 'border-rose-300 bg-rose-50 text-rose-900', word: 'Kai is still lost' },
} as const

export function ClaimList({ claims }: { claims: ClaimResult[] }) {
  return (
    <ul className="space-y-2" aria-label="Key ideas Kai understands">
      {claims.map((c) => {
        const s = STYLE[c.status]
        return (
          <li key={c.claimId} className={`rounded-lg border px-3 py-2 ${s.cls}`}>
            <div className="flex items-start gap-2">
              <span aria-hidden className="mt-0.5 font-bold">{s.icon}</span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  <span className="sr-only">{s.word}: </span>
                  {c.label}
                </p>
                {c.text && <p className="mt-0.5 text-sm">{c.text}</p>}
                {c.evidence && c.status !== 'missing' && (
                  <p className="mt-0.5 text-xs opacity-75">Evidence: {c.evidence}</p>
                )}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
