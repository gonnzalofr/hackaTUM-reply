/** Interactive Lab: Functions & Graphs — Input Machine, Graph Reading & Slope Regimes (Pre-Calc Lec 1). */
import { useMemo, useState } from 'react'
import type { FunctionMachineLabParams } from '../labParams'
import { compileSafeExpr } from '../safeExpr'

type BuiltinFnId = 'quad' | 'x2' | 'cubic' | 'sin' | 'linear'
type FnId = BuiltinFnId | 'custom'

interface FnSpec {
  label: string
  f: (x: number) => number
  df: (x: number) => number
  yRange: [number, number]
}

const BUILTINS: Record<BuiltinFnId, FnSpec> = {
  quad: {
    label: '½x² − 1',
    f: (x) => 0.5 * x * x - 1,
    df: (x) => x,
    yRange: [-1.8, 4.2],
  },
  x2: {
    label: 'x²',
    f: (x) => x * x,
    df: (x) => 2 * x,
    yRange: [-1.0, 9.5],
  },
  cubic: {
    label: '¼x³ − 0.9x + 0.8',
    f: (x) => 0.25 * x ** 3 - 0.9 * x + 0.8,
    df: (x) => 0.75 * x * x - 0.9,
    yRange: [-2.2, 3.6],
  },
  sin: {
    label: '1.4·sin(x) + 0.5',
    f: (x) => 1.4 * Math.sin(x) + 0.5,
    df: (x) => 1.4 * Math.cos(x),
    yRange: [-1.6, 2.6],
  },
  linear: {
    label: '1.1x − 0.5',
    f: (x) => 1.1 * x - 0.5,
    df: () => 1.1,
    yRange: [-3.8, 3.4],
  },
}

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo)
const isBuiltin = (id: string | undefined): id is BuiltinFnId =>
  id === 'quad' || id === 'x2' || id === 'cubic' || id === 'sin' || id === 'linear'

export function FunctionMachineLab({ initialParams }: { initialParams?: FunctionMachineLabParams }) {
  const initialCustom = typeof initialParams?.expr === 'string' && initialParams.expr.trim().length > 0
  const [fnId, setFnId] = useState<FnId>(
    initialParams?.fnId === 'custom' || initialCustom
      ? 'custom'
      : isBuiltin(initialParams?.fnId)
        ? initialParams.fnId
        : 'quad',
  )
  const [customExpr, setCustomExpr] = useState(initialParams?.expr ?? '0.5*x^2 - 1')
  const [x, setX] = useState(() => clamp(initialParams?.x ?? 1.5, -2.8, 2.8))
  const [showSlopeRegime, setShowSlopeRegime] = useState(initialParams?.showSlopeRegime ?? true)
  const [showVerticalLine, setShowVerticalLine] = useState(initialParams?.showVerticalLine ?? true)

  const compiledCustom = useMemo(() => {
    try {
      const compiled = compileSafeExpr(customExpr, ['x'])
      return { ok: true as const, compiled }
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : 'Invalid expression' }
    }
  }, [customExpr])

  const active = useMemo<FnSpec>(() => {
    if (fnId === 'custom' && compiledCustom.ok) {
      const { eval1d } = compiledCustom.compiled
      const ys: number[] = []
      for (let i = 0; i <= 60; i++) {
        const xv = -2.8 + (i / 60) * 5.6
        const yv = eval1d(xv)
        if (Number.isFinite(yv) && Math.abs(yv) < 30) ys.push(yv)
      }
      const lo = ys.length ? Math.min(...ys, -1) : -3
      const hi = ys.length ? Math.max(...ys, 2) : 4
      const pad = Math.max(0.8, (hi - lo) * 0.16)
      return {
        label: customExpr.trim(),
        f: eval1d,
        df: (xv) => (eval1d(xv + 1e-4) - eval1d(xv - 1e-4)) / 2e-4,
        yRange: [lo - pad, hi + pad],
      }
    }
    return BUILTINS[fnId === 'custom' ? 'quad' : fnId]
  }, [fnId, compiledCustom, customExpr])

  const y = active.f(x)
  const slope = active.df(x)
  const yFinite = Number.isFinite(y)
  const slopeFinite = Number.isFinite(slope)

  const regime = !slopeFinite
    ? { label: 'Undefined', color: '#FC6255', badge: 'text-rose-300' }
    : Math.abs(slope) < 0.15
      ? { label: 'Momentarily flat (slope ≈ 0)', color: '#F9DC5C', badge: 'text-amber-300' }
      : slope > 0
        ? { label: 'Rising (slope > 0)', color: '#68E39A', badge: 'text-emerald-300' }
        : { label: 'Falling (slope < 0)', color: '#FC6255', badge: 'text-rose-300' }

  // Map x in [-3.1, 3.1], y in active.yRange -> SVG 640 x 276
  const xMin = -3.1
  const xMax = 3.1
  const [yMin, yMax] = active.yRange
  const sx = (xv: number) => 46 + ((xv - xMin) / (xMax - xMin)) * 556
  const sy = (yv: number) => 246 - ((yv - yMin) / (yMax - yMin)) * 214

  const segments: string[] = []
  let currentSeg: string[] = []
  const samples = 140
  for (let i = 0; i <= samples; i++) {
    const xv = xMin + (i / samples) * (xMax - xMin)
    const yv = active.f(xv)
    if (Number.isFinite(yv) && yv >= yMin - (yMax - yMin) * 0.6 && yv <= yMax + (yMax - yMin) * 0.6) {
      currentSeg.push(`${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)
    } else if (currentSeg.length > 1) {
      segments.push(currentSeg.join(' '))
      currentSeg = []
    } else {
      currentSeg = []
    }
  }
  if (currentSeg.length > 1) segments.push(currentSeg.join(' '))

  // Local tangent preview segment
  const tanLine =
    yFinite && slopeFinite
      ? (() => {
          const span = 0.85 / Math.hypot(1, (slope * 214) / ((yMax - yMin) * (556 / (xMax - xMin))))
          const dx = Math.min(0.95, Math.max(0.25, span))
          return {
            x1: sx(x - dx),
            y1: sy(y - slope * dx),
            x2: sx(x + dx),
            y2: sy(y + slope * dx),
          }
        })()
      : null

  const yTicks: number[] = []
  const yStep = yMax - yMin > 7 ? 2 : 1
  for (let gy = Math.ceil(yMin / yStep) * yStep; gy <= yMax; gy += yStep) {
    yTicks.push(gy)
  }

  return (
    <div className="space-y-3" data-viz-stage="function-machine">
      <div className="overflow-hidden rounded-xl border border-[#1C1D21] bg-[#08090A] p-3">
        {/* Compact input -> machine -> output pipeline */}
        <div className="mb-2.5 flex flex-wrap items-center justify-center gap-2 rounded-lg border border-[#1C1D21] bg-[#0E1015] px-3 py-2 font-mono text-xs">
          <span className="rounded bg-[#5CD0B3]/15 px-2 py-0.5 text-[#5CD0B3] ring-1 ring-[#5CD0B3]/30">
            input x = {x.toFixed(2)}
          </span>
          <span className="text-[#8A8F98]">→</span>
          <span className="rounded border border-[#828FFF]/50 bg-[#5E6AD2]/15 px-2.5 py-0.5 font-semibold text-[#F7F8F8]">
            f(x) = {active.label}
          </span>
          <span className="text-[#8A8F98]">→</span>
          <span className="rounded bg-[#F9DC5C]/15 px-2 py-0.5 text-[#F9DC5C] ring-1 ring-[#F9DC5C]/30">
            output f(x) = {yFinite ? y.toFixed(2) : 'undef'}
          </span>
        </div>

        <svg
          viewBox="0 0 640 276"
          className="h-auto w-full select-none"
          role="img"
          aria-label="Function machine mapping input x to point (x, f(x)) on the graph"
        >
          {/* Grid */}
          {[-3, -2, -1, 0, 1, 2, 3].map((gx) => (
            <g key={`gx-${gx}`}>
              <line
                x1={sx(gx)}
                y1={24}
                x2={sx(gx)}
                y2={250}
                stroke={gx === 0 ? '#62666D' : '#1C1D21'}
                strokeWidth={gx === 0 ? 1.4 : 1}
              />
              {gx !== 0 && (
                <text x={sx(gx)} y={264} textAnchor="middle" fill="#8A8F98" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  {gx}
                </text>
              )}
            </g>
          ))}
          {yTicks.map((gy) => (
            <g key={`gy-${gy}`}>
              <line
                x1={42}
                y1={sy(gy)}
                x2={606}
                y2={sy(gy)}
                stroke={gy === 0 ? '#62666D' : '#1C1D21'}
                strokeWidth={gy === 0 ? 1.4 : 1}
              />
              {gy !== 0 && (
                <text x={35} y={sy(gy) + 3.5} textAnchor="end" fill="#8A8F98" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  {gy}
                </text>
              )}
            </g>
          ))}

          {/* Curve segments */}
          {segments.map((pts, i) => (
            <polyline key={i} fill="none" stroke="#58C4DD" strokeWidth="3" points={pts} />
          ))}

          {/* Vertical line test + projection crosshairs */}
          {showVerticalLine && (
            <line
              x1={sx(x)}
              y1={26}
              x2={sx(x)}
              y2={248}
              stroke="#5CD0B3"
              strokeWidth="1.2"
              strokeDasharray="4 4"
              opacity="0.55"
            />
          )}
          {yFinite && (
            <>
              <line
                x1={sx(x)}
                y1={sy(0)}
                x2={sx(x)}
                y2={sy(y)}
                stroke="#5CD0B3"
                strokeWidth="1.8"
                strokeDasharray="4 3"
                opacity="0.85"
              />
              <line
                x1={sx(0)}
                y1={sy(y)}
                x2={sx(x)}
                y2={sy(y)}
                stroke="#F9DC5C"
                strokeWidth="1.8"
                strokeDasharray="4 3"
                opacity="0.85"
              />
              {showSlopeRegime && tanLine && (
                <line
                  x1={tanLine.x1}
                  y1={tanLine.y1}
                  x2={tanLine.x2}
                  y2={tanLine.y2}
                  stroke={regime.color}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              )}
              <circle cx={sx(x)} cy={sy(0)} r="4" fill="#5CD0B3" />
              <circle cx={sx(0)} cy={sy(y)} r="4" fill="#F9DC5C" />
              <circle cx={sx(x)} cy={sy(y)} r="10" fill="#F9DC5C" opacity="0.2" />
              <circle cx={sx(x)} cy={sy(y)} r="5.5" fill="#F9DC5C" />
              <text
                x={Math.min(545, Math.max(58, sx(x) + 10))}
                y={Math.max(36, Math.min(238, sy(y) - 10))}
                fill="#F7F8F8"
                fontSize="11"
                fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif"
                data-viz-label="point-coord"
              >
                ({x.toFixed(2)}, {y.toFixed(2)})
              </text>
            </>
          )}

          <text x={54} y={22} fill="#58C4DD" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', Georgia, serif" data-viz-label="curve">
            y = f(x)
          </text>
          <text x={596} y={sy(0) - 6} fill="#5CD0B3" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', Georgia, serif">
            x
          </text>
        </svg>

        <div className="mt-2 grid gap-2 rounded-lg bg-[#0E1015] px-3 py-2 font-mono text-xs text-[#F7F8F8] sm:grid-cols-3">
          <div>
            <span className="text-[#8A8F98]">Point: </span>
            <span className="text-[#F9DC5C]">
              ({x.toFixed(2)}, {yFinite ? y.toFixed(2) : 'undef'})
            </span>
          </div>
          <div>
            <span className="text-[#8A8F98]">Local slope: </span>
            <span className={regime.badge}>{slopeFinite ? slope.toFixed(2) : '—'}</span>
          </div>
          <div className={regime.badge}>{regime.label}</div>
        </div>
      </div>

      {/* Linear-style minimal controls */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(BUILTINS) as BuiltinFnId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setFnId(id)}
                className={`rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                  fnId === id
                    ? 'border-[#5E6AD2] bg-[#5E6AD2]/10 font-semibold text-[#5E6AD2]'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                }`}
              >
                {BUILTINS[id].label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setFnId('custom')}
              className={`rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                fnId === 'custom'
                  ? 'border-[#5E6AD2] bg-[#5E6AD2]/10 font-semibold text-[#5E6AD2]'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
              }`}
            >
              Custom f(x)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={showSlopeRegime}
                onChange={(e) => setShowSlopeRegime(e.target.checked)}
                className="accent-[#5E6AD2]"
              />
              Slope regime
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={showVerticalLine}
                onChange={(e) => setShowVerticalLine(e.target.checked)}
                className="accent-[#5E6AD2]"
              />
              Vertical-line test
            </label>
          </div>
        </div>

        {fnId === 'custom' && (
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Expression f(x)
              <input
                type="text"
                value={customExpr}
                onChange={(e) => setCustomExpr(e.target.value)}
                placeholder="e.g. 0.5*x^2 - 1 or sin(x) + 0.3*x"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#5E6AD2] focus:outline-none"
              />
            </label>
            {!compiledCustom.ok && <p className="text-[11px] text-rose-600">{compiledCustom.error}</p>}
          </div>
        )}

        <label className="block text-xs">
          <div className="flex justify-between font-medium text-slate-700">
            <span>Input x</span>
            <span className="font-mono text-slate-500">{x.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={-2.8}
            max={2.8}
            step={0.05}
            value={x}
            onChange={(e) => setX(Number(e.target.value))}
            className="mt-1 w-full accent-[#5E6AD2]"
          />
        </label>
      </div>
    </div>
  )
}
