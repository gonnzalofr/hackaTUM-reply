/**
 * The orb mascot (A1): Jaime's branding/mascot/orb.js used as is, so his improvements show up in the app.
 * orb.js registers window.VitruvianOrb; moods are set by the app from what it knows about the turn, never by the model.
 */
import { useEffect, useRef } from 'react'
import '../../../branding/mascot/orb.js'
import { cn } from '@/lib/utils'

export type OrbMood = 'idle' | 'wrong' | 'confused' | 'corrected'
type OrbHandle = { setMood: (m: OrbMood) => void; destroy: () => void }
declare global {
  interface Window {
    VitruvianOrb?: { create: (c: HTMLCanvasElement, o?: { scale?: number; mood?: OrbMood }) => OrbHandle }
  }
}

export function Orb({ mood = 'idle', size = 64, scale, className }: { mood?: OrbMood; size?: number; scale?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const orb = useRef<OrbHandle | null>(null)
  useEffect(() => {
    if (!ref.current || !window.VitruvianOrb) return
    orb.current = window.VitruvianOrb.create(ref.current, { scale: scale ?? (size <= 40 ? 0.42 : 0.3), mood })
    return () => {
      orb.current?.destroy()
      orb.current = null
    }
    // mood is applied by the effect below; recreating on mood change would restart the animation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, size])
  useEffect(() => {
    orb.current?.setMood(mood)
  }, [mood])
  return <canvas ref={ref} aria-hidden className={cn('shrink-0', className)} style={{ width: size, height: size }} />
}
