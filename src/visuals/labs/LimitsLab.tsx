/** Interactive Lab: Limits — Removable Holes, Two-Sided Approach & Jump Discontinuities (Pre-Calc Lec 1). */
import { useState } from 'react'
import type { LimitsLabParams } from '../labParams'

type PresetId = 'hole' | 'secant-quotient' | 'sinc' | 'jump'

interface LimitPreset {
  label: string
  formula: string
  c: number
  xRange: [number, number]
  yRange: [number, number]
  evalLeft: (x: number) => number
  evalRight: (x: number) => number
  leftLimit: number
  rightLimit: number
  atCNote: string
  hasLimit: boolean
  defaultOverride: number
}

const PRESETS: Record<PresetId, LimitPreset> = {
  hole: {
    label: '(x² − 1)/(x − 1) at c = 1',
    formula: 'g(x) = (x² − 1) / (x − 1)',
    c: 1,
    xRange: [-0.8, 3.0],
    yRange: [-0.4, 4.2],
    evalLeft: (x) => (x * x - 1) / (x - 1),
    evalRight: (x) => (x * x - 1) / (x - 1),
    leftLimit: 2,
    rightLimit: 2,
    atCNote: '0/0 (hole)',
    hasLimit: true,
    defaultOverride: 3.4,
  },
  'secant-quotient': {
    label: '[(2+h)² − 4]/h at h = 0',
    formula: 'q(h) = [(2 + h)² − 4] / h',
    c: 0,
    xRange: [-1.8, 1.8],
    yRange: [1.5, 6.2],
    evalLeft: (h) => ((2 + h) ** 2 - 4) / h,
    evalRight: (h) => ((2 + h) ** 2 - 4) / h,
    leftLimit: 4,
    rightLimit: 4,
    atCNote: '0/0 (Exam Q2)',
    hasLimit: true,
    defaultOverride: 2.4,
  },
  sinc: {
    label: 'sin(x)/x at c = 0',
    formula: 'g(x) = sin(x) / x',
    c: 0,
    xRange: [-3.2, 3.2],
    yRange: [-0.4, 1.5],
    evalLeft: (x) => Math.sin(x) / x,
    evalRight: (x) => Math.sin(x) / x,
    leftLimit: 1,
    rightLimit: 1,
    atCNote: '0/0 (hole)',
    hasLimit: true,
    defaultOverride: 0.35,
  },
  jump: {
    label: 'Jump step at c = 1',
    formula: 'piecewise jump at x = 1',
    c: 1,
    xRange: [-0.8, 3.0],
    yRange: [-0.2, 4.2],
    evalLeft: (x) => 0.65 * x + 0.55,
    evalRight: (x) => 0.45 * x + 2.35,
    leftLimit: 1.2,
    rightLimit: 2.8,
    atCNote: 'g(1) = 2.80',
    hasLimit: false,
    defaultOverride: 2.8,
  },
}

const isPreset = (v: string | undefined): v is PresetId =>
  v === 'hole' || v === 'secant-quotient' || v === 'sinc' || v === 'jump'
const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo)

const DELTA_PRESETS = [0.6, 0.2, 0.05, 0.01, 0.001] as const

export function LimitsLab({ initialParams }: { initialParams?: LimitsLabParams }) {
  const [preset, setPreset] = useState<PresetId>(isPreset(initialParams?.preset) ? initialParams.preset : 'hole')
  const [delta, setDelta] = useState(() => clamp(initialParams?.delta ?? 0.5, 0.001, 1.2))
  const [showBothSides, setShowBothSides] = useState(initialParams?.showBothSides ?? true)
  const [redefineAtC, setRedefineAtC] = useState(initialParams?.overrideValue !== undefined && initialParams.overrideValue !== null)

  const spec = PRESETS[preset]
  const overrideY =
    typeof initialParams?.overrideValue === 'number' && Number.isFinite(initialParams.overrideValue)
      ? initialParams.overrideValue
      : spec.defaultOverride

  const xLeft = spec.c - delta
  const xRight = spec.c + delta
  const yLeft = spec.evalLeft(xLeft)
  const yRight = spec.evalRight(xRight)

  const [xMin, xMax] = spec.xRange
  const [yMin, yMax] = spec.yRange
  const sx = (x: number) => 46 + ((x - xMin) / (xMax - xMin)) * 556
  const sy = (y: number) => 246 - ((y - yMin) / (yMax - yMin)) * 214

  const buildBranch = (from: number, to: number, fn: (x: number) => number) =>
    Array.from({ length: 64 }, (_, i) => {
      const xv = from + (i / 63) * (to - from)
      return `${sx(xv).toFixed(1)},${sy(fn(xv)).toFixed(1)}`
    }).join(' ')

  const leftCurve = buildBranch(xMin, spec.c - 0.03, spec.evalLeft)
  const rightCurve = buildBranch(spec.c + 0.03, xMax, spec.evalRight)

  const xStep = xMax - xMin > 5 ? 1 : 1
  const xTicks: number[] = []
  for (let gx = Math.ceil(xMin / xStep) * xStep; gx <= xMax; gx += xStep) xTicks.push(gx)
  const yStep = yMax - yMin > 3.5 ? 1 : 0.5
  const yTicks: number[] = []
  for (let gy = Math.ceil(yMin / yStep) * yStep; gy <= yMax + 1e-6; gy += yStep) yTicks.push(Number(gy.toFixed(2)))

  return (
    <div className="space-y-3" data-viz-stage="limits-approach">
      <div className="overflow-hidden rounded-xl border border-[#1C1D21] bg-[#08090A] p-3">
        <svg viewBox="0 0 640 276" className="h-auto w-full select-none" role="img" aria-label="Two-sided limit probes approaching a hole or jump discontinuity">
          <defs>
            <clipPath id="limits-plot-clip">
              <rect x="42" y="22" width="564" height="228" />
            </clipPath>
          </defs>

          {/* Grid */}
          {xTicks.map((gx) => (
            <g key={`gx-${gx}`}>
              <line x1={sx(gx)} y1={22} x2={sx(gx)} y2={250} stroke={gx === 0 ? '#62666D' : '#1C1D21'} strokeWidth={gx === 0 ? 1.4 : 1} />
              <text x={sx(gx)} y={264} textAnchor="middle" fill="#8A8F98" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {gx}
              </text>
            </g>
          ))}
          {yTicks.map((gy) => (
            <g key={`gy-${gy}`}>
              <line x1={42} y1={sy(gy)} x2={606} y2={sy(gy)} stroke={gy === 0 ? '#62666D' : '#1C1D21'} strokeWidth={gy === 0 ? 1.4 : 1} />
              <text x={35} y={sy(gy) + 3.5} textAnchor="end" fill="#8A8F98" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {gy}
              </text>
            </g>
          ))}

          {/* Target vertical line x = c */}
          <line x1={sx(spec.c)} y1={24} x2={sx(spec.c)} y2={248} stroke="#F9DC5C" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.55" />

          <g clipPath="url(#limits-plot-clip)">
            {/* Convergence band when two-sided limit exists */}
            {spec.hasLimit && (
              <rect
                x={42}
                y={Math.min(sy(yLeft), sy(yRight)) - 2}
                width={564}
                height={Math.max(4, Math.abs(sy(yRight) - sy(yLeft)) + 4)}
                fill="#828FFF"
                opacity="0.14"
              />
            )}

            {/* Curves */}
            <polyline fill="none" stroke={spec.hasLimit ? '#58C4DD' : '#5CD0B3'} strokeWidth="3" points={leftCurve} />
            <polyline fill="none" stroke={spec.hasLimit ? '#58C4DD' : '#FC6255'} strokeWidth="3" points={rightCurve} />

            {/* Target horizontal guide L */}
            {spec.hasLimit && (
              <line x1={42} y1={sy(spec.leftLimit)} x2={sx(spec.c)} y2={sy(spec.leftLimit)} stroke="#68E39A" strokeWidth="1.4" strokeDasharray="4 3" opacity="0.7" />
            )}

            {/* Jump gap marker */}
            {!spec.hasLimit && (
              <line
                x1={sx(spec.c)}
                y1={sy(spec.leftLimit) - 6}
                x2={sx(spec.c)}
                y2={sy(spec.rightLimit) + 6}
                stroke="#F9DC5C"
                strokeWidth="2.4"
                strokeDasharray="3 3"
              />
            )}

            {/* Removable hole or jump endpoints */}
            <circle cx={sx(spec.c)} cy={sy(spec.leftLimit)} r="6" fill="#08090A" stroke={spec.hasLimit ? '#F9DC5C' : '#5CD0B3'} strokeWidth="2.6" />
            {!spec.hasLimit && <circle cx={sx(spec.c)} cy={sy(spec.rightLimit)} r="5.5" fill="#FC6255" />}

            {/* Optional redefined isolated dot at c */}
            {spec.hasLimit && redefineAtC && (
              <>
                <circle cx={sx(spec.c)} cy={sy(overrideY)} r="6" fill="#828FFF" />
                <text x={sx(spec.c) + 10} y={sy(overrideY) + 4} fill="#828FFF" fontSize="11" fontFamily="JetBrains Mono, monospace">
                  redefined g({spec.c}) = {overrideY.toFixed(1)}
                </text>
              </>
            )}

            {/* Left & right moving probes */}
            <circle cx={sx(xLeft)} cy={sy(yLeft)} r="5.5" fill="#5CD0B3" />
            <line x1={sx(xLeft)} y1={sy(yLeft)} x2={sx(xLeft)} y2={248} stroke="#5CD0B3" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.65" />
            {showBothSides && (
              <>
                <circle cx={sx(xRight)} cy={sy(yRight)} r="5.5" fill="#FC6255" />
                <line x1={sx(xRight)} y1={sy(yRight)} x2={sx(xRight)} y2={248} stroke="#FC6255" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.65" />
              </>
            )}
          </g>

          <text x={52} y={20} fill="#58C4DD" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', Georgia, serif" data-viz-label="formula">
            {spec.formula}
          </text>
          <text x={290} y={20} fill="#5CD0B3" fontSize="11" fontFamily="JetBrains Mono, monospace">
            c − δ (left)
          </text>
          {showBothSides && (
            <text x={392} y={20} fill="#FC6255" fontSize="11" fontFamily="JetBrains Mono, monospace">
              c + δ (right)
            </text>
          )}
        </svg>

        <div className="mt-2 grid gap-2 rounded-lg bg-[#0E1015] px-3 py-2 font-mono text-xs text-[#F7F8F8] sm:grid-cols-3">
          <div>
            <span className="text-[#5CD0B3]">Left ({xLeft.toFixed(3)}): </span>
            <span>{yLeft.toFixed(4)}</span>
          </div>
          <div>
            <span className="text-[#FC6255]">Right ({xRight.toFixed(3)}): </span>
            <span>{showBothSides ? yRight.toFixed(4) : 'hidden'}</span>
          </div>
          <div>
            <span className="text-[#8A8F98]">Limit: </span>
            {spec.hasLimit ? (
              <span className="font-semibold text-[#68E39A]">
                L = {spec.leftLimit} ({redefineAtC ? `g(${spec.c})=${overrideY.toFixed(1)} ignored!` : spec.atCNote})
              </span>
            ) : (
              <span className="font-semibold text-[#FC6255]">DNE ({spec.leftLimit} ≠ {spec.rightLimit})</span>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(PRESETS) as PresetId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setPreset(id)
                  setRedefineAtC(false)
                }}
                className={`rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                  preset === id
                    ? 'border-[#5E6AD2] bg-[#5E6AD2]/10 font-semibold text-[#5E6AD2]'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                }`}
              >
                {PRESETS[id].label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={showBothSides} onChange={(e) => setShowBothSides(e.target.checked)} className="accent-[#5E6AD2]" />
              Both sides
            </label>
            {spec.hasLimit && (
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={redefineAtC} onChange={(e) => setRedefineAtC(e.target.checked)} className="accent-[#5E6AD2]" />
                Redefine g({spec.c})
              </label>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700">Distance from c (δ → 0)</span>
            <div className="flex flex-wrap items-center gap-1">
              {DELTA_PRESETS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDelta(d)}
                  className={`rounded border px-2 py-0.5 font-mono text-[11px] transition ${
                    Math.abs(delta - d) < 1e-4
                      ? 'border-[#5E6AD2] bg-[#5E6AD2] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  δ={d}
                </button>
              ))}
            </div>
          </div>
          <input
            type="range"
            min={0.001}
            max={1.1}
            step={0.001}
            value={delta}
            onChange={(e) => setDelta(Number(e.target.value))}
            className="w-full accent-[#5E6AD2]"
          />
        </div>
      </div>
    </div>
  )
}
