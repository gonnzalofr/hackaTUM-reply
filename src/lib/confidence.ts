/**
 * How sure the student says they are: six stops, 50 being a coin flip. The slider only ever holds a stop index.
 * The stops are the contract's (`shared/core.ts`), so the UI and the server agree on the values sent.
 */
import { CONFIDENCE_STOPS } from '@shared/core'

export { CONFIDENCE_STOPS }

/** Index of the stop closest to a raw 0-100 value (ties go to the lower stop). */
export function nearestStop(value: number): number {
  let best = 0
  for (let i = 1; i < CONFIDENCE_STOPS.length; i++) {
    if (Math.abs(CONFIDENCE_STOPS[i] - value) < Math.abs(CONFIDENCE_STOPS[best] - value)) best = i
  }
  return best
}

const LAST = CONFIDENCE_STOPS.length - 1
const MOVES: Record<string, (i: number) => number> = {
  ArrowRight: (i) => i + 1,
  ArrowUp: (i) => i + 1,
  PageUp: (i) => i + 1,
  ArrowLeft: (i) => i - 1,
  ArrowDown: (i) => i - 1,
  PageDown: (i) => i - 1,
  Home: () => 0,
  End: () => LAST,
}

/** Keys the slider moves on; the handler prevents the native range's 1% steps for exactly these. */
export function isStopKey(key: string): boolean {
  return key in MOVES
}

/** The stop after a key: one stop per arrow or Page key, the ends on Home/End, clamped; other keys change nothing. */
export function stepStop(index: number, key: string): number {
  const move = MOVES[key]
  return move ? Math.min(LAST, Math.max(0, move(index))) : index
}
