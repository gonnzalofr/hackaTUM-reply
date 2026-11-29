/** Interactive Lab: Average Rate of Change & Secant Line on [a, b] (Pre-Calc Lec 1 & Exam Q1). */
import { useMemo, useState } from 'react'
import { curvePath, customSecantSpec } from '../customFunction'
import type { SecantIntervalLabParams } from '../labParams'
import { AnimateButton, LabControls, LabGroup, LabSlider, LabToggle, LabToolbar, PresetButton } from './LabControls'
import { useLabSweep } from './useLabSweep'

type BuiltinFnId = 'x2' | 'cubic' | 'sin' | 'sqrt'
type FnId = BuiltinFnId | 'custom'

const FUNCTIONS: Record<
  BuiltinFnId,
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

const isFnId = (v: string | undefined): v is BuiltinFnId => v === 'x2' || v === 'cubic' || v === 'sin' || v === 'sqrt'
const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo)

export function SecantIntervalLab({ initialParams }: { initialParams?: SecantIntervalLabParams }) {
  // The student's own f(x): `fnId: "custom"` with `expr`, or just an `expr`. A rejected expression falls back to x².
  const expr = initialParams?.expr
  const initA = initialParams?.a
  const initB = initialParams?.b
  const custom = useMemo(() => (expr ? customSecantSpec(expr, initA, initB) : null), [expr, initA, initB])
  const customSpec = custom && !('error' in custom) ? custom : null
  const initFn: FnId = customSpec && (initialParams?.fnId === 'custom' || !initialParams?.fnId) ? 'custom' : isFnId(initialParams?.fnId) ? initialParams.fnId : 'x2'
  const [fnId, setFnId] = useState<FnId>(initFn)
  const spec = fnId === 'custom' && customSpec ? customSpec : FUNCTIONS[fnId === 'custom' ? 'x2' : fnId]
  const [a, setA] = useState(() => clamp(initialParams?.a ?? spec.defaultA, spec.xRange[0] + 0.2, spec.xRange[1] - 0.2))
  const [b, setB] = useState(() => clamp(initialParams?.b ?? spec.defaultB, spec.xRange[0] + 0.2, spec.xRange[1] - 0.2))
  const [showChordGap, setShowChordGap] = useState(initialParams?.showChordGap ?? true)
  const sweep = useLabSweep()

  function toggleAnimate() {
    if (sweep.animating) {
      sweep.stop()
      return
    }
    const maxB = spec.xRange[1] - 0.2
    const minB = spec.xRange[0] + 0.2
    const startB = Math.abs(b - a) < 0.35 ? clamp(a + 2.0, minB, maxB) : b
    const targetB = clamp(a + (startB >= a ? 0.12 : -0.12), minB, maxB)
    sweep.start(2800, (t) => setB(startB + (targetB - startB) * t))
  }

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

  const curveD = curvePath(spec.f, xMin, xMax, sx, sy, spec.yRange)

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
      // A pole or gap inside [a, b] (e.g. 1/x across 0): no shaded gap, the curve breaks there.
      if (!Number.isFinite(spec.f(xv))) return ''
      pts.push(`${sx(xv).toFixed(1)},${sy(spec.f(xv)).toFixed(1)}`)
    }
    pts.push(`${sx(hi).toFixed(1)},${sy(spec.f(hi)).toFixed(1)}`)
    pts.push(`${sx(lo).toFixed(1)},${sy(spec.f(lo)).toFixed(1)}`)
    return pts.join(' ')
  })()

  const niceStep = (span: number) => (span > 40 ? 10 : span > 16 ? 5 : span > 7 ? 2 : span > 3 ? 1 : 0.5)
  const yStep = niceStep(yMax - yMin)
  const yTicks: number[] = []
  for (let gy = Math.ceil(yMin / yStep) * yStep; gy <= yMax; gy += yStep) yTicks.push(Number(gy.toFixed(2)))
  const xStep = niceStep(xMax - xMin)
  const xTicks: number[] = []
  for (let gx = Math.ceil((xMin + 0.01) / xStep) * xStep; gx < xMax; gx += xStep) xTicks.push(Number(gx.toFixed(2)))

  function switchFn(next: FnId) {
    const nextSpec = next === 'custom' && customSpec ? customSpec : FUNCTIONS[next === 'custom' ? 'x2' : next]
    setFnId(next)
    setA(nextSpec.defaultA)
    setB(nextSpec.defaultB)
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
          {xTicks.map((gx) => (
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
            <path fill="none" stroke="#58C4DD" strokeWidth="3" d={curveD} />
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

      <LabControls>
        <LabToolbar>
          <LabGroup label="Function presets">
            {customSpec && (
              <PresetButton
                selected={fnId === 'custom'}
                onClick={() => {
                  sweep.stop()
                  switchFn('custom')
                }}
              >
                {customSpec.label}
              </PresetButton>
            )}
            {(Object.keys(FUNCTIONS) as BuiltinFnId[]).map((id) => (
              <PresetButton
                key={id}
                selected={fnId === id}
                onClick={() => {
                  sweep.stop()
                  switchFn(id)
                }}
              >
                {FUNCTIONS[id].label}
              </PresetButton>
            ))}
          </LabGroup>

          <LabGroup label="Animation and overlays">
            <AnimateButton
              animating={sweep.animating}
              onToggle={toggleAnimate}
              labId="secant-interval"
              label="Animate b → a"
            />
            <LabToggle pressed={showChordGap} onPressedChange={setShowChordGap}>
              Gap
            </LabToggle>
          </LabGroup>
        </LabToolbar>

        <LabGroup label="Interval shortcuts">
          <PresetButton
            mono={false}
            selected={fnId === 'x2' && a === 1 && b === 3}
            onClick={() => {
              sweep.stop()
              setFnId('x2')
              setA(1)
              setB(3)
            }}
          >
            Exam Q1: [1, 3]
          </PresetButton>
          <PresetButton
            mono={false}
            selected={fnId === 'x2' && a === -2 && b === 2}
            onClick={() => {
              sweep.stop()
              setFnId('x2')
              setA(-2)
              setB(2)
            }}
          >
            Zero avg: [−2, 2]
          </PresetButton>
          <PresetButton
            mono={false}
            onClick={() => {
              sweep.stop()
              setA(b)
              setB(a)
            }}
          >
            Swap a ↔ b
          </PresetButton>
        </LabGroup>

        <div className="grid gap-3 sm:grid-cols-2">
          <LabSlider
            label="First input a"
            value={a}
            display={a.toFixed(2)}
            min={spec.xRange[0] + 0.2}
            max={spec.xRange[1] - 0.2}
            step={0.1}
            accent="yellow"
            onChange={(v) => {
              sweep.stop()
              setA(v)
            }}
          />
          <LabSlider
            label="Second input b"
            value={b}
            display={b.toFixed(2)}
            min={spec.xRange[0] + 0.2}
            max={spec.xRange[1] - 0.2}
            step={0.1}
            accent="red"
            onChange={(v) => {
              sweep.stop()
              setB(v)
            }}
          />
        </div>
      </LabControls>
    </div>
  )
}
