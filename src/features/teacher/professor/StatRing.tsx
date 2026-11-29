/**
 * A ring split into parts that unwinds clockwise from 12 o'clock when it appears, with the headline number in the middle
 * and a legend under it. The legend carries every number, so the ring is hidden from screen readers.
 * With reduced motion the ring is drawn in full at once.
 */
import { useId } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export interface RingPart {
  name: string
  value: number
  stroke: string
  dot: string
}

const R = 84
const C = 2 * Math.PI * R
const WIDTH = 16
const GAP = 3

export function StatRing({ title, main, sub, parts, note, delay = 0 }: { title: string; main: string; sub: string; parts: RingPart[]; note?: string; delay?: number }) {
  const mask = useId()
  const still = useReducedMotion()
  const total = parts.reduce((s, p) => s + p.value, 0)
  const shown = parts.filter((p) => p.value > 0)
  const arcs = shown.map((p, i) => ({
    ...p,
    start: (shown.slice(0, i).reduce((s, q) => s + q.value, 0) / total) * C,
    length: Math.max(0, (p.value / total) * C - (shown.length > 1 ? GAP : 0)),
  }))

  return (
    <Card className="items-center gap-3 p-4">
      <h3 className="font-medium text-sm text-text-secondary">{title}</h3>
      <div className="relative size-32">
        <svg aria-hidden viewBox="0 0 200 200" className="size-full -rotate-90">
          <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200">
            <motion.circle
              cx="100"
              cy="100"
              r={R}
              fill="none"
              stroke="white"
              strokeWidth={WIDTH + 4}
              initial={still ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.4, delay, ease: [0.455, 0.03, 0.515, 0.955] }}
            />
          </mask>
          <circle cx="100" cy="100" r={R} fill="none" strokeWidth={WIDTH} className="stroke-muted" />
          <g mask={`url(#${mask})`}>
            {arcs.map((a) => (
              <circle
                key={a.name}
                cx="100"
                cy="100"
                r={R}
                fill="none"
                strokeWidth={WIDTH}
                strokeDasharray={`${a.length} ${C - a.length}`}
                strokeDashoffset={-a.start}
                className={a.stroke}
              />
            ))}
          </g>
        </svg>
        <motion.div
          className="absolute inset-0 flex flex-col items-center justify-center"
          initial={still ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: delay + 0.3 }}
        >
          <span className="tabular font-semibold text-2xl">{main}</span>
          <span className="max-w-20 text-center text-muted-foreground text-xs leading-tight">{sub}</span>
        </motion.div>
      </div>
      {parts.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
          {parts.map((p) => (
            <li key={p.name} className="flex items-center gap-1.5">
              <span aria-hidden className={cn('size-2 rounded-full', p.dot)} />
              <span className="text-muted-foreground">{p.name}</span>
              <span className="tabular font-medium">{p.value}</span>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="text-center text-muted-foreground text-xs">{note}</p>}
    </Card>
  )
}
