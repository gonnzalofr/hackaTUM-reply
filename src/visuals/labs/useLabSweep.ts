/**
 * Smooth 60 fps interactive parameter sweep for Pre-Calculus labs.
 * Delivers 3Blue1Brown-style motion directly on the interactive SVG stage while
 * respecting `prefers-reduced-motion` and stopping immediately on user interaction.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

export function useLabSweep() {
  const [animating, setAnimating] = useState(false)
  const rafRef = useRef<number | null>(null)

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    setAnimating(false)
  }, [])

  const start = useCallback(
    (durationMs: number, onProgress: (t: number) => void) => {
      stop()
      const reduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (reduced) {
        onProgress(1)
        return
      }
      setAnimating(true)
      const t0 = performance.now()
      const tick = (now: number) => {
        const raw = Math.min(1, (now - t0) / durationMs)
        // Smooth ease-in-out cubic
        const eased = raw < 0.5 ? 4 * raw * raw * raw : 1 - (-2 * raw + 2) ** 3 / 2
        onProgress(eased)
        if (raw < 1) {
          rafRef.current = requestAnimationFrame(tick)
        } else {
          rafRef.current = null
          setAnimating(false)
        }
      }
      rafRef.current = requestAnimationFrame(tick)
    },
    [stop],
  )

  useEffect(() => stop, [stop])

  return { animating, start, stop }
}
