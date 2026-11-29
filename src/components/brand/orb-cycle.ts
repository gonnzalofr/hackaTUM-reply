import { useEffect, useState } from 'react'
import type { OrbMood } from './Orb'

/**
 * The entry page's orb walks through its moods on a loop; orb.js eases colour, twinkle and glow between them, so a
 * step change here reads as a smooth transition. No 'confused': it is being removed from the branding.
 */
export const ENTRY_ORB_CYCLE: readonly { mood: OrbMood; ms: number }[] = [
  { mood: 'idle', ms: 4000 },
  { mood: 'corrected', ms: 2500 },
  { mood: 'idle', ms: 3000 },
  { mood: 'wrong', ms: 2200 },
]

const CYCLE_MS = ENTRY_ORB_CYCLE.reduce((s, step) => s + step.ms, 0)

/** The mood shown `elapsed` ms after the cycle started. */
export function orbMoodAt(elapsed: number): OrbMood {
  let t = ((elapsed % CYCLE_MS) + CYCLE_MS) % CYCLE_MS
  for (const step of ENTRY_ORB_CYCLE) {
    if (t < step.ms) return step.mood
    t -= step.ms
  }
  return 'idle'
}

/** The current mood of the cycle; stays idle when the user prefers reduced motion. */
export function useOrbCycle(): OrbMood {
  const [mood, setMood] = useState<OrbMood>('idle')
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const start = performance.now()
    const id = window.setInterval(() => setMood(orbMoodAt(performance.now() - start)), 250)
    return () => window.clearInterval(id)
  }, [])
  return mood
}
