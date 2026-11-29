/** Which sidebar courses (and the Earlier group) the student folded or unfolded, remembered per browser. */
import { useCallback, useState } from 'react'

export const FOLDS_KEY = 'vitruvian:sidebar-folds'
export const EARLIER_FOLD = '__earlier'

export type Folds = Record<string, boolean>

/** Only boolean entries of a JSON object count; anything else is ignored. */
export function parseFolds(raw: string | null | undefined): Folds {
  try {
    const v: unknown = raw ? JSON.parse(raw) : null
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    return Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'boolean'))
  } catch {
    return {}
  }
}

/** A stored choice wins; otherwise the default (open for the course of the open lecture). */
export const isFoldOpen = (folds: Folds, id: string, dflt: boolean): boolean => folds[id] ?? dflt

function read(): Folds {
  try {
    return parseFolds(localStorage.getItem(FOLDS_KEY))
  } catch {
    return {}
  }
}

export function useFolds(): [Folds, (id: string, open: boolean) => void] {
  const [folds, setFolds] = useState<Folds>(read)
  const set = useCallback((id: string, open: boolean) => {
    setFolds((prev) => {
      const next = { ...prev, [id]: open }
      try {
        localStorage.setItem(FOLDS_KEY, JSON.stringify(next))
      } catch {
        /* storage unavailable: the choice holds for this visit */
      }
      return next
    })
  }, [])
  return [folds, set]
}
