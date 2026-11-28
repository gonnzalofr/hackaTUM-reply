/** Learner progress persisted in localStorage (per browser). OWNER: Teammate B. */
import { useCallback, useState } from 'react'
import { LearnerStateSchema, type AttemptRecord, type LearnerState } from '../types/contracts'
import { EMPTY_STATE, recordAttempt } from '../lib/learning'

// v2: AttemptRecord gained `spottedMistake` (Teach Kai frame); v1 data is ignored.
const KEY = 'vitruvian:learner:v2'
// The app was briefly called Socrates (#10); fall back to its key until the first save so progress isn't lost.
const LEGACY_KEY = 'socrates:learner:v2'

function load(): LearnerState {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY)
    if (!raw) return EMPTY_STATE
    const parsed = LearnerStateSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : EMPTY_STATE
  } catch {
    return EMPTY_STATE
  }
}

function save(s: LearnerState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // Private mode / blocked storage: progress just won't survive a reload.
  }
}

export function useLearnerState() {
  const [state, setState] = useState<LearnerState>(load)
  const add = useCallback((a: AttemptRecord) => {
    setState((prev) => {
      const next = recordAttempt(prev, a)
      save(next)
      return next
    })
  }, [])
  const reset = useCallback(() => {
    save(EMPTY_STATE)
    setState(EMPTY_STATE)
  }, [])
  return { state, add, reset }
}
