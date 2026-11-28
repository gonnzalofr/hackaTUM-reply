/** The roadmap column beside the conversation: shown by default, hidden on request, and remembered per browser. */
import { useCallback, useState } from 'react'

export const ROADMAP_COLUMN_KEY = 'vitruvian:roadmap-column'

/** Only an explicit "hidden" hides the column; anything else (nothing stored, junk) shows it. */
export function parseColumnShown(raw: string | null | undefined): boolean {
  return raw !== 'hidden'
}

function read(): boolean {
  try {
    return parseColumnShown(localStorage.getItem(ROADMAP_COLUMN_KEY))
  } catch {
    return true
  }
}

export function useRoadmapColumn(): [boolean, (shown: boolean) => void] {
  const [shown, set] = useState<boolean>(read)
  const update = useCallback((next: boolean) => {
    set(next)
    try {
      localStorage.setItem(ROADMAP_COLUMN_KEY, next ? 'shown' : 'hidden')
    } catch {
      /* storage unavailable: the choice holds for this visit */
    }
  }, [])
  return [shown, update]
}
