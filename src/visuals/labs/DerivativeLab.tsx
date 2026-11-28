/** Interactive Lab: Secant to Tangent Limit & Local Linearity (Pre-Calc Lec 1 / 2WBB0 C2-C3). */
import { useState } from 'react'
import type { DerivativeLabParams } from '../labParams'

type BuiltinFnId = 'cubic' | 'x2' | 'quad' | 'sin' | 'exp'
type FnId = BuiltinFnId | 'custom'

const FUNCTIONS: Record<BuiltinFnId, { label: string; f: (x: number) => number; df: (x: number) => number }> = {
  cubic: {
    label: '0.22x³ − 0.85x + 1.3',
    f: (x) => 0.22 * x ** 3 - 0.85 * x + 1.3,
    df: (x) => 0.66 * x ** 2 - 0.85,
  },
  x2: {
    label: 'x²',
    f: (x) => x * x,
    df: (x) => 2 * x,
  },
  quad: {
    label: '0.45x² + 0.3',
    f: (x) => 0.45 * x * x + 0.3,
    df: (x) => 0.9 * x,
  },
  sin: {
    label: '1.3·sin(x) + 1.4',
    f: (x) => 1.3 * Math.sin(x) + 1.4,
    df: (x) => 1.3 * Math.cos(x),
  },
  exp: {
    label: '0.65·e^(0.55x)',
    f: (x) => 0.65 * Math.exp(0.55 * x),
    df: (x) => 0.65 * 0.55 * Math.exp(0.55 * x),
  },
}

function buildPolyDef(coeffs: number[]) {
  const [c0 = 0, c1 = 0, c2 = 0, c3 = 0] = coeffs
  return {
    label: `Custom poly [${coeffs.map((c) => c.toFixed(1)).join(', ')}]`,
    f: (x: number) => c0 + c1 * x + c2 * x * x + c3 * x ** 3,
    df: (x: number) => c1 + 2 * c2 * x + 3 * c3 * x * x,
  }
}

const isBuiltin = (v: string | undefined): v is BuiltinFnId =>
  v === 'cubic' || v === 'x2' || v === 'quad' || v === 'sin' || v === 'exp'
const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo)

export function DerivativeLab({ initialParams }: { initialParams?: DerivativeLabParams }) {
  const hasCustom = Boolean(initialParams?.customCoeffs && initialParams.customCoeffs.length > 0)
  const [fnId, setFnId] = useState<FnId>(
    initialParams?.fnId === 'custom'
      ? hasCustom
        ? 'custom'
        : 'cubic'
      : isBuiltin(initialParams?.fnId)
        ? initialParams.fnId
        : hasCustom
          ? 'custom'
          : 'cubic',
  )
  const [x0, setX0] = useState(() => clamp(initialParams?.x0 ?? 0.75, -2.2, 2.5))
  const [h, setH] = useState(() => clamp(initialParams?.h ?? 1.2, 0.002, 2.0))
  const [showDeriv, setShowDeriv] = useState(initialParams?.showDeriv ?? true)

  const customDef = hasCustom ? buildPolyDef(initialParams!.customCoeffs!) : null
  const { f, df } = fnId === 'custom' && customDef ? customDef : FUNCTIONS[fnId === 'custom' ? 'cubic' : fnId]
  const y0 = f(x0)
  const x1 = x0 + h
  const y1 = f(x1)
  const secSlope = Math.abs(h) > 1e-5 ? (y1 - y0) / h : df(x0)
  const trueSlope = df(x0)
  const err = Math.abs(secSlope - trueSlope)

  // Dynamic x/y framing so x^2 at x0 = 2, h = 1.8 never clips off the viewport
  const xMin = Math.min(-3, x0 - 1.4)
  const xMax = Math.max(3.4, x1 + 0.8)
  const sampleYs: number[] = [y0, y1, 0]
  if (showDeriv) sampleYs.push(trueSlope)
  for (let i = 0; i <= 40; i++) {
    const xv = xMin + (i / 40) * (xMax - xMin)
    const yv = f(xv)
    if (Number.isFinite(yv) && Math.abs(yv) < 50) sampleYs.push(yv)
  }
  const rawMin = Math.min(...sampleYs, -1.2)
  const rawMax = Math.max(...sampleYs, 3.6)
  const pad = Math.max(0.5, (rawMax - rawMin) * 0.1)
  const yMin = rawMin - pad
  const yMax = rawMax + pad

  const sx = (x: number) => 46 + ((x - xMin) / (xMax - xMin)) * 556
  const sy = (y: number) => 248 - ((y - yMin) / (yMax - yMin)) * 218

  const samples = 120
  const curvePts = Array.from({ length: samples + 1 }, (_, i) => {
    const x = xMin + (i / samples) * (xMax - xMin)
    return `${sx(x).toFixed(1)},${sy(f(x)).toFixed(1)}`
  }).join(' ')

  const derivPts = Array.from({ length: samples + 1 }, (_, i) => {
    const x = xMin + (i / samples) * (xMax - xMin)
    return `${sx(x).toFixed(1)},${sy(df(x)).toFixed(1)}`
  }).join(' ')

  const lineEndpoints = (slope: number) => {
    const xa = xMin
    const xb = xMax
    return {
      x1: sx(xa),
      y1: sy(y0 + slope * (xa - x0)),
      x2: sx(xb),
      y2: sy(y0 + slope * (xb - x0)),
    }
  }
  const secLine = lineEndpoints(secSlope)
  const tanLine = lineEndpoints(trueSlope)

  const xTicks: number[] = []
  for (let gx = Math.ceil(xMin); gx <= Math.floor(xMax); gx++) xTicks.push(gx)
  const yStep = yMax - yMin > 12 ? 4 : yMax - yMin > 6 ? 2 : 1
  const yTicks: number[] = []
  for (let gy = Math.ceil(yMin / yStep) * yStep; gy <= yMax; gy += yStep) yTicks.push(gy)

  return (
    <div className="space-y-3" data-viz-stage="derivative">
      <div className="overflow-hidden rounded-xl border border-[#1C1D21] bg-[#08090A] p-3">
        <svg viewBox="0 0 640 280" className="h-auto w-full select-none" role="img" aria-label="Secant line converging to tangent line">
          <defs>
            <clipPath id="deriv-plot-clip">
              <rect x="42" y="24" width="566" height="228" />
            </clipPath>
          </defs>

          {/* Grid lines */}
          {xTicks.map((gx) => (
            <g key={`gx-${gx}`}>
              <line x1={sx(gx)} y1={24} x2={sx(gx)} y2={252} stroke={gx === 0 ? '#62666D' : '#1C1D21'} strokeWidth={gx === 0 ? 1.4 : 1} />
              {gx !== 0 && (
                <text x={sx(gx)} y={266} textAnchor="middle" fill="#8A8F98" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  {gx}
                </text>
              )}
            </g>
          ))}
          {yTicks.map((gy) => (
            <g key={`gy-${gy}`}>
              <line x1={42} y1={sy(gy)} x2={608} y2={sy(gy)} stroke={gy === 0 ? '#62666D' : '#1C1D21'} strokeWidth={gy === 0 ? 1.4 : 1} />
              {gy !== 0 && (
                <text x={36} y={sy(gy) + 3.5} textAnchor="end" fill="#8A8F98" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  {gy}
                </text>
              )}
            </g>
          ))}

          <g clipPath="url(#deriv-plot-clip)">
            {/* Derivative curve f'(x) */}
            {showDeriv && (
              <polyline fill="none" stroke="#68E39A" strokeWidth="1.8" strokeDasharray="5 4" opacity="0.75" points={derivPts} />
            )}

            {/* Main function f(x) */}
            <polyline fill="none" stroke="#58C4DD" strokeWidth="3" points={curvePts} />

            {/* True tangent line */}
            <line x1={tanLine.x1} y1={tanLine.y1} x2={tanLine.x2} y2={tanLine.y2} stroke="#68E39A" strokeWidth="1.8" opacity="0.65" />

            {/* Δx / Δy triangle */}
            <line x1={sx(x0)} y1={sy(y0)} x2={sx(x1)} y2={sy(y0)} stroke="#5CD0B3" strokeWidth="2.5" />
            <line x1={sx(x1)} y1={sy(y0)} x2={sx(x1)} y2={sy(y1)} stroke="#FC6255" strokeWidth="2.5" />

            {/* Secant line */}
            <line x1={secLine.x1} y1={secLine.y1} x2={secLine.x2} y2={secLine.y2} stroke="#F9DC5C" strokeWidth="2.6" />

            {/* Points */}
            <circle cx={sx(x0)} cy={sy(y0)} r="5.5" fill="#F9DC5C" />
            <circle cx={sx(x1)} cy={sy(y1)} r="5" fill="#FC6255" />
            {showDeriv && <circle cx={sx(x0)} cy={sy(trueSlope)} r="4.5" fill="#68E39A" />}
          </g>

          <text x={52} y={20} fill="#58C4DD" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif" data-viz-label="curve">
            f(x)
          </text>
          <text x={94} y={20} fill="#F9DC5C" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif" data-viz-label="secant">
            secant
          </text>
          <text x={152} y={20} fill="#68E39A" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif" data-viz-label="tangent">
            tangent &amp; f&apos;(x)
          </text>
        </svg>

        <div className="mt-2 grid gap-2 rounded-lg bg-[#0E1015] px-3 py-2 font-mono text-xs text-[#F7F8F8] sm:grid-cols-3">
          <div>
            <span className="text-[#8A8F98]">Secant Δy/Δx = </span>
            <span className="text-[#F9DC5C]">{secSlope.toFixed(3)}</span>
          </div>
          <div>
            <span className="text-[#8A8F98]">True f&apos;(x₀) = </span>
            <span className="text-[#68E39A]">{trueSlope.toFixed(3)}</span>
          </div>
          <div>
            <span className="text-[#8A8F98]">|error| = </span>
            <span className={err < 0.03 ? 'text-[#68E39A]' : 'text-[#FC6255]'}>{err.toFixed(4)}</span>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {customDef && (
              <button
                type="button"
                onClick={() => setFnId('custom')}
                className={`rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                  fnId === 'custom'
                    ? 'border-[#5E6AD2] bg-[#5E6AD2]/10 font-semibold text-[#5E6AD2]'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                }`}
              >
                {customDef.label}
              </button>
            )}
            {(Object.keys(FUNCTIONS) as BuiltinFnId[]).map((id) => (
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
                {FUNCTIONS[id].label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" checked={showDeriv} onChange={(e) => setShowDeriv(e.target.checked)} className="accent-[#5E6AD2]" />
            Show f&apos;(x)
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>Point x₀</span>
              <span className="font-mono text-slate-500">{x0.toFixed(2)}</span>
            </div>
            <input type="range" min={-2.2} max={2.5} step={0.05} value={x0} onChange={(e) => setX0(Number(e.target.value))} className="mt-1 w-full accent-[#5E6AD2]" />
          </label>
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>Step size h → 0</span>
              <span className="font-mono text-slate-500">{h.toFixed(3)}</span>
            </div>
            <input type="range" min={0.002} max={2.0} step={0.002} value={h} onChange={(e) => setH(Number(e.target.value))} className="mt-1 w-full accent-amber-500" />
          </label>
        </div>
      </div>
    </div>
  )
}
