/** Interactive Lab: Average Rate of Change & Secant Line on [a, b] (Pre-Calc Lec 1 & Exam Q1). */
import { useState } from 'react'
import type { SecantIntervalLabParams } from '../labParams'

type FnId = 'x2' | 'cubic' | 'sin' | 'sqrt'

const FUNCTIONS: Record<
  FnId,
  { label: string; f: (x: number) => number; xRange: [number, number]; yRange: [number, number]; defaultA: number; defaultB: number }
> = {
  x2: {
    label: 'x²',
    f: (x) => x * x,
    xRange: [-2.8, 3.5],
    yRange: [-0.8, 10.2],
    defaultA: 1,
    defaultB: 3,
  },
  cubic: {
    label: '0.25x³ − 0.8x + 1.5',
    f: (x) => 0.25 * x ** 3 - 0.8 * x + 1.5,
    xRange: [-2.6, 3.2],
    yRange: [-1.5, 4.5],
    defaultA: -1,
    defaultB: 2,
  },
  sin: {
    label: '1.6·sin(x) + 2',
    f: (x) => 1.6 * Math.sin(x) + 2,
    xRange: [-2.8, 3.4],
    yRange: [-0.4, 4.2],
    defaultA: 0,
    defaultB: 1.5,
  },
  sqrt: {
    label: '2·√(x + 2)',
    f: (x) => 2 * Math.sqrt(Math.max(0, x + 2)),
    xRange: [-2.2, 3.6],
    yRange: [-0.5, 5.2],
    defaultA: -1,
    defaultB: 2,
  },
}

const isFnId = (v: string | undefined): v is FnId => v === 'x2' || v === 'cubic' || v === 'sin' || v === 'sqrt'
const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo)

export function SecantIntervalLab({ initialParams }: { initialParams?: SecantIntervalLabParams }) {
  const initFn: FnId = isFnId(initialParams?.fnId) ? initialParams.fnId : 'x2'
  const [fnId, setFnId] = useState<FnId>(initFn)
  const spec = FUNCTIONS[fnId]
  const [a, setA] = useState(() => clamp(initialParams?.a ?? spec.defaultA, spec.xRange[0] + 0.2, spec.xRange[1] - 0.2))
  const [b, setB] = useState(() => clamp(initialParams?.b ?? spec.defaultB, spec.xRange[0] + 0.2, spec.xRange[1] - 0.2))
  const [showChordGap, setShowChordGap] = useState(initialParams?.showChordGap ?? true)

  const fa = spec.f(a)
  const fb = spec.f(b)
  const dx = b - a
  const dy = fb - fa
  const degenerate = Math.abs(dx) < 0.04
  const slope = degenerate ? null : dy / dx

  const [xMin, xMax] = spec.xRange
  const [yMin, yMax] = spec.yRange
  const sx = (x: number) => 46 + ((x - xMin) / (xMax - xMin)) * 556
  const sy = (y: number) => 246 - ((y - yMin) / (yMax - yMin)) * 214

  const samples = 130
  const curvePts = Array.from({ length: samples + 1 }, (_, i) => {
    const xv = xMin + (i / samples) * (xMax - xMin)
    return `${sx(xv).toFixed(1)},${sy(spec.f(xv)).toFixed(1)}`
  }).join(' ')

  const secLine =
    slope !== null
      ? (() => {
          const xa = xMin
          const xb = xMax
          return {
            x1: sx(xa),
            y1: sy(fa + slope * (xa - a)),
            x2: sx(xb),
            y2: sy(fa + slope * (xb - a)),
          }
        })()
      : null

  const chordPolygon = (() => {
    if (degenerate) return ''
    const lo = Math.min(a, b)
    const hi = Math.max(a, b)
    const pts: string[] = []
    for (let i = 0; i <= 28; i++) {
      const xv = lo + (i / 28) * (hi - lo)
      pts.push(`${sx(xv).toFixed(1)},${sy(spec.f(xv)).toFixed(1)}`)
    }
    pts.push(`${sx(hi).toFixed(1)},${sy(spec.f(hi)).toFixed(1)}`)
    pts.push(`${sx(lo).toFixed(1)},${sy(spec.f(lo)).toFixed(1)}`)
    return pts.join(' ')
  })()

  const yStep = yMax - yMin > 7 ? 2 : 1
  const yTicks: number[] = []
  for (let gy = Math.ceil(yMin / yStep) * yStep; gy <= yMax; gy += yStep) yTicks.push(gy)

  function switchFn(next: FnId) {
    setFnId(next)
    setA(FUNCTIONS[next].defaultA)
    setB(FUNCTIONS[next].defaultB)
  }

  return (
    <div className="space-y-3" data-viz-stage="secant-interval">
      <div className="overflow-hidden rounded-xl border border-[#1C1D21] bg-[#08090A] p-3">
        <svg viewBox="0 0 640 276" className="h-auto w-full select-none" role="img" aria-label="Secant line and average rate of change between a and b">
          <defs>
            <clipPath id="secant-plot-clip">
              <rect x="42" y="22" width="564" height="228" />
            </clipPath>
          </defs>

          {/* Grid */}
          {[-2, -1, 0, 1, 2, 3].map((gx) => (
            <g key={`gx-${gx}`}>
              <line x1={sx(gx)} y1={22} x2={sx(gx)} y2={250} stroke={gx === 0 ? '#62666D' : '#1C1D21'} strokeWidth={gx === 0 ? 1.4 : 1} />
              {gx !== 0 && (
                <text x={sx(gx)} y={264} textAnchor="middle" fill="#8A8F98" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  {gx}
                </text>
              )}
            </g>
          ))}
          {yTicks.map((gy) => (
            <g key={`gy-${gy}`}>
              <line x1={42} y1={sy(gy)} x2={606} y2={sy(gy)} stroke={gy === 0 ? '#62666D' : '#1C1D21'} strokeWidth={gy === 0 ? 1.4 : 1} />
              {gy !== 0 && (
                <text x={35} y={sy(gy) + 3.5} textAnchor="end" fill="#8A8F98" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  {gy}
                </text>
              )}
            </g>
          ))}

          <g clipPath="url(#secant-plot-clip)">
            {showChordGap && chordPolygon && <polygon points={chordPolygon} fill="#F9DC5C" opacity="0.11" />}
            <polyline fill="none" stroke="#58C4DD" strokeWidth="3" points={curvePts} />
            {secLine && <line x1={secLine.x1} y1={secLine.y1} x2={secLine.x2} y2={secLine.y2} stroke="#F9DC5C" strokeWidth="2.5" />}

            {/* Rise & run triangle */}
            {!degenerate && (
              <>
                <line x1={sx(a)} y1={sy(fa)} x2={sx(b)} y2={sy(fa)} stroke="#5CD0B3" strokeWidth="2.6" />
                <line x1={sx(b)} y1={sy(fa)} x2={sx(b)} y2={sy(fb)} stroke="#FC6255" strokeWidth="2.6" />
              </>
            )}
          </g>

          {/* Endpoints */}
          <circle cx={sx(a)} cy={sy(fa)} r="6" fill="#F9DC5C" />
          <circle cx={sx(b)} cy={sy(fb)} r="6" fill="#FC6255" />
          <text x={sx(a) - 6} y={Math.max(36, sy(fa) - 10)} textAnchor="end" fill="#F9DC5C" fontSize="11" fontFamily="JetBrains Mono, monospace" data-viz-label="point-a">
            a={a.toFixed(1)}
          </text>
          <text x={Math.min(596, sx(b) + 8)} y={Math.max(36, sy(fb) - 10)} fill="#FC6255" fontSize="11" fontFamily="JetBrains Mono, monospace" data-viz-label="point-b">
            b={b.toFixed(1)}
          </text>

          <text x={52} y={20} fill="#58C4DD" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', Georgia, serif" data-viz-label="curve">
            f(x) = {spec.label}
          </text>
          <text x={200} y={20} fill="#F9DC5C" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', Georgia, serif">
            secant
          </text>
          <text x={256} y={20} fill="#5CD0B3" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', Georgia, serif">
            Δx = b − a
          </text>
          <text x={338} y={20} fill="#FC6255" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', Georgia, serif">
            Δy = f(b) − f(a)
          </text>
        </svg>

        <div className="mt-2 grid gap-2 rounded-lg bg-[#0E1015] px-3 py-2 font-mono text-xs text-[#F7F8F8] sm:grid-cols-3">
          <div>
            <span className="text-[#8A8F98]">Δy = </span>
            <span className="text-[#FC6255]">
              {fb.toFixed(2)} − {fa.toFixed(2)} = {dy.toFixed(2)}
            </span>
          </div>
          <div>
            <span className="text-[#8A8F98]">Δx = </span>
            <span className="text-[#5CD0B3]">
              {b.toFixed(2)} − {a.toFixed(2)} = {dx.toFixed(2)}
            </span>
          </div>
          <div>
            <span className="text-[#8A8F98]">Avg rate = </span>
            {slope !== null ? (
              <span className="font-semibold text-[#68E39A]">{slope.toFixed(3)}</span>
            ) : (
              <span className="text-amber-300">0/0 (pick a ≠ b)</span>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(FUNCTIONS) as FnId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => switchFn(id)}
                className={`rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                  fnId === id
                    ? 'border-[#5E6AD2] bg-[#5E6AD2]/10 font-semibold text-[#5E6AD2]'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                }`}
              >
                {FUNCTIONS[id].label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setFnId('x2')
                setA(1)
                setB(3)
              }}
              className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-medium text-slate-700 hover:border-[#5E6AD2]"
            >
              Exam Q1: [1, 3]
            </button>
            <button
              type="button"
              onClick={() => {
                setFnId('x2')
                setA(-2)
                setB(2)
              }}
              className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-medium text-slate-700 hover:border-[#5E6AD2]"
            >
              Zero avg: [−2, 2]
            </button>
            <button
              type="button"
              onClick={() => {
                setA(b)
                setB(a)
              }}
              className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-medium text-slate-700 hover:border-[#5E6AD2]"
            >
              Swap a ↔ b
            </button>
            <label className="ml-1 flex items-center gap-1 text-slate-600">
              <input type="checkbox" checked={showChordGap} onChange={(e) => setShowChordGap(e.target.checked)} className="accent-[#5E6AD2]" />
              Gap
            </label>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>First input a</span>
              <span className="font-mono text-slate-500">{a.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={spec.xRange[0] + 0.2}
              max={spec.xRange[1] - 0.2}
              step={0.1}
              value={a}
              onChange={(e) => setA(Number(e.target.value))}
              className="mt-1 w-full accent-amber-500"
            />
          </label>
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>Second input b</span>
              <span className="font-mono text-slate-500">{b.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={spec.xRange[0] + 0.2}
              max={spec.xRange[1] - 0.2}
              step={0.1}
              value={b}
              onChange={(e) => setB(Number(e.target.value))}
              className="mt-1 w-full accent-rose-500"
            />
          </label>
        </div>
      </div>
    </div>
  )
}
